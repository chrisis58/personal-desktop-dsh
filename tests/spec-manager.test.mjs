import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply as board } from '../plugins/task-board/index.js'
import { apply as manager } from '../plugins/task-board/manager.js'
import { workerPolicy } from '../plugins/task-board/spec-swarm/integration.js'

const change = { change_id: 'add-import' }
const toolNames = ['spec_bind', 'spec_context']
const collaboration = ['spec-checkpoint', 'spec-swarm']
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

test('Manager keeps binding and execution preferences in the persona and dispatch details in the skill', async () => {
  const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
  const persona = patch.split('prefix: |-')[1].split('- id: agent-instructions')[0]
  assert.match(persona, /Explore read-only.*Propose after approval/)
  assert.match(persona, /bind this session.*spec_bind.*change_id.*Verify the binding/)
  assert.match(persona, /Honor explicit solo or team requests/)
  assert.match(persona, /parallel work or independent review.*load spec-swarm.*autonomously/)
  assert.doesNotMatch(persona, /spec_context|spec_swarm|@coordinator|spec-(?:team-planning|dispatch|review)/)
})

test('explicit archive requests authorize the Manager alone across preset, Swarm and checkpoint', async () => {
  const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
  const checkpoint = await readFile(new URL('skills/spec-checkpoint/SKILL.md', bundle), 'utf8')
  assert.match(patch, /Archive only on explicit request/)
  assert.match(patch, /archive the Change yourself and verify its path/)
  assert.match(workerPolicy, /Only @coordinator may archive, on explicit user request/)
  assert.match(workerPolicy, /Workers never archive/)
  assert.match(checkpoint, /explicit archive request.*Manager runs .openspec-archive-change/)
  assert.doesNotMatch([patch, workerPolicy, checkpoint].join('\n'), /Leave acceptance and archiving to the user|User owns final acceptance and archive/)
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
    const ctx = new Context()
    const { SkillRegistry } = require('@deepseek-ai/dsh-skill')
    const registry = new SkillRegistry(ctx)
    const dispose = registry.registerProvider(control => new FileSystemSkillProvider(ctx, control,
      { ...config, watch: false, dshHome: cwd, agentsHome: cwd, bundledSkillDir: cwd }))
    let tool
    ctx.provide('tools', { register(definition) { tool = definition } })
    ctx.provide('workingDirectory', { host: () => undefined, ensure: async () => cwd })
    require('@deepseek-ai/dsh-tool-skill').apply(ctx)
    const agent = { session: { id: 'manager' } }
    const exec = { agent, signal: new AbortController().signal }
    try {
      const candidates = await registry.list({ cwd, scope: agent })
      assert.deepEqual(candidates.map(item => item.name).sort(), [...official, ...collaboration])
      const swarm = candidates.find(item => item.name === 'spec-swarm')
      assert.equal(swarm.content, undefined)
      assert.doesNotMatch(swarm.description, /spec_swarm_post|action=/)
      for (const candidate of candidates) {
        const skill = await tool.execute({ name: candidate.name }, exec)
        assert.equal(skill.name, candidate.name)
        assert.match(skill.content, official.includes(skill.name) ? /Project instructions/ : /spec_context/)
        if (candidate === swarm) assert.match(skill.content, /spec_swarm_post/)
      }
    } finally { dispose() }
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

test('a preset discussion stays off the board, binds itself after proposal and sees the last edit without a pre-step', async t => {
  const { call, send, dir, table, context } = await fixture(t)
  const panel = { action: 'sessionMeta', watch: [{ workspaceId: 'w', sessionId: 'manager' }] }
  assert.deepEqual(await send(panel), { links: [], unbound: panel.watch })
  assert.equal(table.size, 0)
  const folder = join(dir, 'openspec', 'changes', 'discussed-change')
  await mkdir(folder)
  await writeFile(join(folder, 'proposal.md'), '# Proposal\n\n## Why\n\nDiscussed first')
  await writeFile(join(folder, 'tasks.md'), '- [x] Done\n- [ ] Last item')
  assert.deepEqual((await send(panel)).unbound, panel.watch, 'never guess which new directory belongs to a discussion')
  assert.equal(table.size, 0)
  const result = await call('bind', { change_id: 'discussed-change' })
  assert.equal(result.manager_id, 'manager')
  assert.equal(result.change_id, 'discussed-change')
  const attached = await send(panel)
  assert.equal(attached.unbound.length, 0)
  assert.equal(attached.links[0].title, 'discussed-change')
  await call('bind', change, 'next')
  const before = [...table.entries()]
  await writeFile(join(folder, 'tasks.md'), '- [x] Done\n- [x] Last item')
  assert.equal((await send({ action: 'sessionMeta' })).links.find(l => l.sessionId === 'manager').progress.done, 1)
  const { links } = await send(panel)
  assert.equal(links.length, 2)
  assert.deepEqual(links.find(l => l.sessionId === 'manager').progress, { done: 2, total: 2 })
  assert.equal((await send({ action: 'sessionMeta' })).links.find(l => l.sessionId === 'manager').progress.done, 2)
  assert.match(context('manager'), /"done":1/, 'passive reads never change the running Manager context')
  assert.match(context('next'), /add-import/)
  assert.deepEqual([...table.entries()], before)
  await rename(join(folder, 'tasks.md'), join(folder, 'backup'))
  await mkdir(join(folder, 'tasks.md'))
  const stale = (await send(panel)).links.find(l => l.sessionId === 'manager')
  assert.equal(stale.stale, true)
  assert.equal(stale.progress.done, 2)
  await rm(join(folder, 'tasks.md'), { recursive: true })
  await rename(join(folder, 'backup'), join(folder, 'tasks.md'))
  assert.equal((await send(panel)).links.find(l => l.sessionId === 'manager').stale, undefined)
  await rename(folder, join(dir, 'openspec', 'changes', 'archive', '2026-01-01-discussed-change'))
  await mkdir(folder)
  await writeFile(join(folder, 'tasks.md'), '- [ ] Reused slug')
  const after = await send(panel)
  const archived = after.links.find(l => l.sessionId === 'manager')
  assert.equal(archived.changeId, 'discussed-change')
  assert.equal(archived.archiveName, '2026-01-01-discussed-change')
  assert.deepEqual(archived.progress, { done: 2, total: 2 })
  assert.equal(after.links.find(l => l.sessionId === 'next').archiveName, undefined)
  assert.deepEqual(after.unbound, [])
  assert.deepEqual((await send({ action: 'sessionMeta' })).links, after.links)
  await send()
  assert.equal(context('manager'), '')
  assert.deepEqual((await send(panel)).links, after.links)
  assert.deepEqual([...table.entries()], before)
})

test('panel recovery only binds an eligible idle preset session, retaining prompts and protecting other work', async t => {
  const { ctx, send, table, create, call, context, dir } = await fixture(t)
  const session = { workspaceId: 'w', sessionId: 'manager' }
  const panel = { action: 'sessionMeta', watch: [session] }
  const picker = { action: 'managerChoices', ...session }
  const agent = { status: 'idle', ctx: {}, inbox: { nextTurn: [], nextStep: [] } }
  ctx.agents = { get: id => id === 'manager' ? agent : undefined }
  ctx.agentPresets = { composedPreset: () => 'standard' }
  assert.deepEqual((await send(panel)).unbound, [])
  ctx.agentPresets.composedPreset = () => 'spec-manager'
  for (const sessionId of ['old', 'child', 'unknown']) {
    assert.deepEqual((await send({ ...panel, watch: [{ ...session, sessionId }] })).unbound, [])
    assert.equal((await send({ ...picker, sessionId })).status, 409)
  }
  ctx.workspaceRegistry.archivedSessionIds.push('manager')
  assert.deepEqual((await send(panel)).unbound, [])
  ctx.workspaceRegistry.archivedSessionIds.length = 0
  assert.equal((await send({ ...picker, workspaceId: 'another' })).status, 409)
  await create('assigned')
  await call('bind', { change_id: 'assigned' }, 'next')
  const { choices } = await send(picker)
  assert.deepEqual(choices.map(task => task.changeId), ['add-import'])
  const bind = choice => send({ action: 'manage', fromPanel: true, task: { ...choice, managerId: 'manager' } })
  agent.status = 'running'
  assert.equal((await bind(choices[0])).error, 'bindBusy')
  agent.status = 'idle'
  agent.inbox.nextTurn.push('queued')
  assert.equal((await bind(choices[0])).error, 'bindBusy')
  agent.inbox.nextTurn = []
  assert.equal(table.size, 1)
  await send({ action: 'save', task: { ...choices[0], description: 'private', sharedPrompt: 'shared' } })
  const running = context('next')
  await writeFile(join(dir, 'openspec', 'changes', 'assigned', 'tasks.md'), '- [x] External update')
  ctx.workspaceRegistry.list = () => assert.fail('panel recovery must not scan other projects')
  assert.equal((await bind(choices[0])).status, 409)
  const latest = (await send(picker)).choices[0]
  assert.doesNotMatch(JSON.stringify(latest), /private|shared/)
  const linked = await bind(latest)
  assert.deepEqual(linked, { status: 200, id: latest.id })
  assert.equal((await send({ action: 'manage', fromPanel: true, task: { ...latest, managerId: null } })).status, 400)
  assert.match(context('manager'), /shared/)
  assert.doesNotMatch(context('manager'), /private/)
  assert.match(running, /assigned/)
  assert.equal(context('next'), running)
  assert.equal((await send(picker)).status, 409)
  assert.equal((await bind(latest)).status, 409)
})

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
  const { links } = await send({ action: 'sessionMeta' })
  assert.deepEqual(links.map(link => link.sessionId), ['next'])
  assert.equal(links[0].archiveName, archived.changeId)
  assert.doesNotMatch(JSON.stringify(links), /shared_prompt|sharedPrompt|history|literal/)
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
