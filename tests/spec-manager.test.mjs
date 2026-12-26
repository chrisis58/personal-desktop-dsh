import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply as board } from '../plugins/task-board/index.js'
import { apply as manager } from '../plugins/task-board/manager.js'
import { policy, workerPolicy } from '../plugins/task-board/spec-swarm/integration.js'

const change = { change_id: 'add-import' }
const toolNames = ['spec_bind', 'spec_context']
const collaboration = ['spec-checkpoint', 'spec-dispatch', 'spec-review', 'spec-team-planning']
const official = ['openspec-apply-change', 'openspec-archive-change', 'openspec-explore', 'openspec-propose',
  'openspec-sync-specs', 'openspec-update-change', 'openspec-verify-change']
const bundle = new URL('../plugins/task-board/', import.meta.url)

test('Manager ships only collaboration skills and routes OpenSpec work to project skills', async () => {
  const manifest = JSON.parse(await readFile(new URL('package.json', bundle), 'utf8'))
  assert.ok(manifest.files.includes('skills'))
  assert.ok(manifest.files.includes('spec-swarm'))
  const local = createRequire(new URL('package.json', bundle))
  assert.equal(local('@local/task-board/spec-swarm').name, 'spec-swarm')
  assert.equal(manifest.exports['./planner'], undefined)
  assert.equal(manifest.files.includes('spawn.js'), false)
  assert.deepEqual((await readdir(new URL('skills/', bundle))).sort(), collaboration)
  const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
  assert.doesNotMatch(patch, /spec-planner|spec_assign|spec_spawn|spec_contact|session_send_message/)
  const persona = patch.split('prefix: |-')[1].split('- id: agent-instructions')[0]
  for (const name of [...official, ...collaboration]) assert.ok(persona.includes(name), name)
  assert.match(persona, /openspec-explore \(read-only\).*openspec-propose \(after approval\)/)
  assert.match(persona, /If unbound, use spec_bind/)
  assert.match(persona, /spec_context\(include_models=false\)/)
  assert.match(persona, /Delegate only with user approval/)
  for (const name of collaboration) {
    const skill = await readFile(new URL('skills/' + name + '/SKILL.md', bundle), 'utf8')
    const lines = skill.split(/\r?\n/)
    assert.equal(lines[0], '---')
    assert.equal(lines[1], 'name: ' + name)
    assert.match(lines[2], /^description: .+/)
    assert.equal(lines[3], '---')
    assert.ok(skill.includes('spec_context'))
  }
})

test('explicit archive requests authorize the Manager alone across preset, Swarm and checkpoint', async () => {
  const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
  const checkpoint = await readFile(new URL('skills/spec-checkpoint/SKILL.md', bundle), 'utf8')
  assert.match(patch, /Archive only on an explicit user request for this Change/)
  assert.match(patch, /perform the archive yourself and verify the archive path/)
  assert.match(workerPolicy, /Only @coordinator may archive, on explicit user request/)
  assert.match(workerPolicy, /Workers never archive/)
  assert.match(checkpoint, /Completion alone does not authorize archiving/)
  assert.match(checkpoint, /Manager runs openspec-archive-change/)
  assert.doesNotMatch([patch, policy, workerPolicy, checkpoint].join('\n'), /Leave acceptance and archiving to the user|User owns final acceptance and archive/)
})

test('installed DSH resolves the Manager skill directory alongside project OpenSpec skills',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const { Context } = require('@deepseek-ai/cordis')
    const { interpolate } = require('@deepseek-ai/cordis-plugin-loader')
    const { Config, FileSystemSkillProvider } = require('@deepseek-ai/dsh-skill-filesystem')
    const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
    const [{ insert }] = require('yaml').parse(patch, {
      customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: __jsExpr => ({ __jsExpr }) }],
    })
    const preset = insert.find(row => row.id === 'preset-spec-manager')
    const row = preset.config.plugins.find(row => row.id === 'skill-filesystem')
    const config = Config(interpolate({ baseUrl: new URL('package.json', bundle).href }, row.config))
    const cwd = await mkdtemp(join(tmpdir(), 'manager skills-'))
    t.after(() => rm(cwd, { recursive: true, force: true }))
    for (const name of official) {
      const dir = join(cwd, '.agents', 'skills', name)
      await mkdir(dir, { recursive: true })
      await writeFile(join(dir, 'SKILL.md'), ['---', 'name: ' + name, 'description: Project skill',
        '---', 'Project instructions'].join('\n'))
    }
    const provider = new FileSystemSkillProvider(new Context(), {
      signal: new AbortController().signal, invalidate() {},
    }, { ...config, watch: false, dshHome: cwd, agentsHome: cwd, bundledSkillDir: cwd })
    try {
      const candidates = await provider.list({ cwd })
      assert.deepEqual(candidates.map(item => item.name).sort(), [...official, ...collaboration])
      for (const candidate of candidates) {
        const skill = await provider.get(candidate, { cwd })
        assert.equal(skill.name, candidate.name)
        assert.match(skill.content, official.includes(skill.name) ? /Project instructions/ : /spec_context/)
      }
    } finally { await provider.dispose() }
  })

async function fixture(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'spec-manager-')))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const table = new Map()
  table.put = (key, val) => table.set(key, val)
  const headers = ['manager', 'next', 'third'].map(id => ({ id, agentPreset: 'spec-manager' }))
  headers.push({ id: 'child', origin: 'subagent', agentPreset: 'spec-manager' }, { id: 'old', agentPreset: 'standard' })
  const workspace = { id: 'w', path: dir, getSessionHeaders: () => headers }
  const dispose = [], tools = new Map()
  let prompt, route, library
  const ctx = {
    workspaceRegistry: { get: id => id === 'w' ? workspace : undefined, list: () => [workspace], archivedSessionIds: [] },
    storageDomain: { async open() { return { table: () => table, close() {} } } },
    get: key => ctx[key], provide(key, value) { ctx[key] = value },
    effect(fn) { dispose.push(fn()) }, on() {},
    inject(keys, cb) { library = cb },
    systemPrompt: { context(source) { prompt = source.text } },
    connection: { fetch: { register(source) { route = source.fetch; return () => {} } } },
    tools: { register(tool) { tools.set(tool.name, tool) } },
    skills: { registerProvider(provider) { assert.ok(provider) } },
    modelController: { catalog: async () => ({ default: { provider: 'p', model: 'm' }, failures: [],
      groups: [{ id: 'p', models: [{ id: 'm', name: 'Model', reasoning: { efforts: [{ id: 'low' }] } }] }] }) },
  }
  await board(ctx)
  t.after(async () => { for (const fn of dispose.reverse()) await fn() })
  manager(ctx)
  const send = async input => (await route(new Request('http://localhost/api/local-task-board/tasks', {
    method: input ? 'POST' : 'GET', headers: { 'x-task-board': '1' }, body: input && JSON.stringify(input),
  }))).json()
  const create = changeId => send({ action: 'scaffold', task: { workspaceId: 'w', title: 'Import', changeId, goal: 'Test' } })
  await create(change.change_id)
  const call = (name, args = {}, id = 'manager') => tools.get('spec_' + name).execute(args,
    { agent: { id }, signal: new AbortController().signal })
  return { ctx, call, send, table, dir, headers, create, tools, library, context: id => prompt({ session: { id } }) }
}

test('self-only bind, handover and archive keep history isolated across model steps', async t => {
  const { ctx, call, send, table, dir, create, tools, context } = await fixture(t)
  assert.deepEqual([...tools.keys()].sort(), toolNames)
  assert.equal(table.size, 0)
  await assert.rejects(call('bind', { ...change, session_id: 'old' }))
  for (const id of ['old', 'child']) await assert.rejects(call('bind', change, id))
  await assert.rejects(call('context', { ...change, shared_prompt: 'bad' }))
  assert.equal((await call('bind', change)).manager_id, 'manager')
  await call('bind', change)
  await assert.rejects(call('bind', change, 'next'))
  const data = await call('context', { shared_prompt: 'review {{literal}}' })
  assert.deepEqual(data.available_models[0].reasoning_efforts, ['low'])
  assert.match(context('manager'), /review {{literal}}/)
  assert.equal(context('old'), '')
  await create('another')
  await assert.rejects(call('bind', { change_id: 'another' }))
  const task = (await send()).tasks.find(task => task.managerId)
  ctx.specSwarm = { summary: () => ({ members: [{ name: 'dev' }] }) }
  assert.equal((await send()).managers[0].swarm.members[0].name, 'dev')
  const finish = { action: 'manage', task: { ...task, managerId: null } }
  assert.equal((await send(finish)).error, 'stopTeam')
  delete ctx.specSwarm
  assert.equal((await send(finish)).status, 200)
  assert.equal(context('manager'), '')
  await assert.rejects(call('bind', change))
  await call('bind', change, 'next')
  assert.equal((await call('context', {}, 'next')).shared_prompt, data.shared_prompt)
  assert.deepEqual((await send()).tasks.find(t => t.managerId).history, [{ sessionId: 'manager', role: 'Manager' }])
  ctx.workspaceRegistry.archivedSessionIds.push('next')
  assert.equal(context('next'), '')
  ctx.workspaceRegistry.archivedSessionIds.pop()
  const root = join(dir, 'openspec', 'changes')
  await rename(join(root, change.change_id), join(root, 'archive', '2026-06-01-add-import'))
  const archived = (await send()).tasks.find(item => item.kind === 'archive')
  assert.equal(archived.managerId, 'next')
  assert.equal(context('next'), '')
  assert.equal(ctx.specBoard.swarmContext('next'), undefined)
})

test('Role Library gets the OpenSpec skill source and only Worker role suggestions', async t => {
  const { ctx, library, send, call } = await fixture(t)
  let roles = []
  ctx.roleLibrary = { registerSkillSet(id, label, provider) {
    assert.equal(id, 'spec-board')
    assert.equal(provider, ctx.specBoard.skillProvider)
    return () => {}
  }, hasRegistration: () => !!roles.length, listRoles: () => roles,
    registerRoles: (_, entries) => { roles = entries } }
  library(ctx)
  await send({ action: 'registerRoles' })
  await call('bind', change)
  const { available_roles } = await call('context')
  assert.deepEqual(available_roles, ['Developer', 'Reviewer', 'Tester', 'Designer', 'Architect'])
  assert.ok(roles[1].skills.some(s => s.name === 'openspec-verify-change'))
})

test('installed DSH validates preset rows and limits binding tools to the Manager scope',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const dsh = name => require('@deepseek-ai/' + name)
    const yaml = require('yaml')
    const patch = await readFile(new URL('../plugins/task-board/cordis.patch.yml', import.meta.url), 'utf8')
    const [host, preset, swarm] = yaml.parse(patch, { logLevel: 'silent' })[0].insert
    assert.equal(swarm.name, '@local/task-board/spec-swarm')
    assert.equal(host.name, '@local/task-board')
    const config = dsh('dsh-agent-preset').default.Config(preset.config)
    assert.equal(config.id, 'spec-manager')
    assert.equal(dsh('dsh-agent-preset-registry').entryListProblem(config.plugins), undefined)
    for (const row of config.plugins.flatMap(row => row.group ? row.config : [row])) {
      if (row.name === '@local/task-board/manager') continue
      const plugin = require(row.name)
      const schema = plugin.Config ?? plugin.default?.Config
      if (schema) schema(row.config ?? {})
    }
    assert.ok(config.plugins.some(row => row.name === '@local/task-board/manager'))
    const { Context } = dsh('cordis')
    const { createScope, scopeOf } = dsh('dsh-scope')
    const { ToolsService } = dsh('dsh-tools')
    const ctx = new Context()
    new (dsh('dsh-skill').SkillRegistry)(ctx)
    ctx.provide('systemPrompt', { tools() {} })
    new ToolsService(ctx)
    dsh('dsh-tool-registry-native').apply(ctx)
    const { ctx: hostServices, context } = await fixture(t)
    const local = createRequire(new URL('../plugins/task-board/package.json', import.meta.url))
    const module = local('@local/task-board/manager')
    for (const key of module.inject) if (!['tools', 'skills'].includes(key)) ctx.provide(key, hostServices[key])
    const scope = createScope(ctx, {})
    try {
      const fiber = scope.ctx.plugin(module)
      await fiber.await()
      const definitions = ctx.tools.getAll(scopeOf(scope.ctx))
      assert.deepEqual(definitions.map(tool => tool.name).sort(), toolNames)
      assert.equal(ctx.tools.getAll().length, 0)
      const tool = definitions.find(item => item.name === 'spec_bind')
      const result = await tool.execute(change,
        { signal: new AbortController().signal, agent: { id: 'manager' } })
      assert.equal(result.manager_id, 'manager')
      assert.match(context('manager'), /add-import/)
      for (const tool of definitions) {
        assert.equal(tool.output.render({}, change)[0].text, JSON.stringify(change))
      }
    } finally { await scope.dispose() }
  })
