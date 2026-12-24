import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply as board } from '../plugins/task-board/index.js'
import { apply as planner } from '../plugins/task-board/planner.js'

const change = { change_id: 'add-import' }
const toolNames = ['spec_assign', 'spec_contact', 'spec_context', 'spec_spawn']
const collaboration = ['spec-checkpoint', 'spec-dispatch', 'spec-review', 'spec-team-planning']
const official = ['openspec-apply-change', 'openspec-archive-change', 'openspec-explore', 'openspec-propose']
const bundle = new URL('../plugins/task-board/', import.meta.url)

test('Planner ships only collaboration skills and routes OpenSpec work to project skills', async () => {
  const manifest = JSON.parse(await readFile(new URL('package.json', bundle), 'utf8'))
  assert.ok(manifest.files.includes('skills'))
  assert.deepEqual((await readdir(new URL('skills/', bundle))).sort(), collaboration)
  const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
  const persona = patch.split('prefix: |-')[1].split('- id: agent-instructions')[0]
  for (const name of [...official, ...collaboration]) assert.ok(persona.includes(name), name)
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

test('installed DSH resolves the Planner skill directory alongside project OpenSpec skills',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const { Context } = require('@deepseek-ai/cordis')
    const { interpolate } = require('@deepseek-ai/cordis-plugin-loader')
    const { Config, FileSystemSkillProvider } = require('@deepseek-ai/dsh-skill-filesystem')
    const patch = await readFile(new URL('cordis.patch.yml', bundle), 'utf8')
    const [{ insert }] = require('yaml').parse(patch, {
      customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: __jsExpr => ({ __jsExpr }) }],
    })
    const preset = insert.find(row => row.id === 'preset-spec-planner')
    const row = preset.config.plugins.find(row => row.id === 'skill-filesystem')
    const config = Config(interpolate({ baseUrl: new URL('package.json', bundle).href }, row.config))
    const cwd = await mkdtemp(join(tmpdir(), 'planner skills-'))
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

async function fixture(t, description = 'private note') {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'spec-planner-')))
  const table = new Map()
  table.put = (id, value) => table.set(id, value)
  const headers = [{ id: 'planner' }, { id: 'existing' }, { id: 'child', origin: 'subagent' }, { id: 'archived' }]
  const workspace = { id: 'w', path: dir, getSessionHeaders: () => headers }
  const created = [], renamed = [], dispose = [], tools = new Map()
  let provider, handler
  const ctx = {
    provide(name, service) { this[name] = service },
    effect(fn) { dispose.push(fn()) },
    sessionController: {
      async create(options) {
        created.push(options)
        const id = 'session-' + created.length
        headers.push({ id })
        return { sessionId: id }
      },
      async rename(options) { renamed.push(options) },
    },
    agents: new Map([['existing', { status: 'running' }]]),
    skills: { registerProvider(factory) { assert.equal(typeof factory, 'function') } },
    tools: { register(tool) { tools.set(tool.name, tool) } },
    systemPrompt: { context(source) { provider = source } },
    workspaceRegistry: { list: () => [workspace], get: id => id === 'w' ? workspace : undefined,
      archivedSessionIds: ['archived'] },
    storageDomain: { async open(spec) {
      assert.equal(spec.name, 'local_task_board')
      return { table: () => table, close() {} }
    } },
    connection: { fetch: { register(route) { handler = route.fetch; return () => {} } } },
  }
  t.after(async () => {
    for (const fn of dispose.reverse()) await fn()
    await rm(dir, { recursive: true, force: true })
  })
  await board(ctx)
  assert.equal(tools.size, 0)
  planner(ctx)
  assert.deepEqual([...tools.keys()].sort(), toolNames)
  const api = async input => (await handler(new Request('http://localhost/api/local-task-board/tasks', {
    method: input ? 'POST' : 'GET', headers: { 'x-task-board': '1' }, body: input && JSON.stringify(input),
  }))).json()
  const { tasks: [original] } = await api({ action: 'scaffold', task: {
    title: 'Import', changeId: change.change_id, workspaceId: 'w', goal: 'CSV', description,
  } })
  return { ctx, created, renamed, api, table, original, context: id => provider.text({ session: { id } }),
    call: (name, args = {}, id = 'planner', signal = new AbortController().signal) =>
      tools.get('spec_' + name).execute({ ...change, ...args }, { agent: { id }, signal }) }
}

test('a fresh change stays read-only until its Planner binds and becomes visible on the board', async t => {
  const { table, original, call, api, context } = await fixture(t, '')
  assert.equal(original.revision, null)
  await call('context')
  assert.equal(table.size, 0)
  await call('assign', { role: 'Planner' })
  assert.equal(table.size, 1)
  assert.deepEqual((await api()).tasks[0].sessionIds, ['planner'])
  assert.match(context('planner'), /openspec\/changes\/add-import/)
})

test('Planner and the UI share one change, directional contacts and live context without sending messages', async t => {
  const { call, api, context, created, renamed, original } = await fixture(t)
  const initial = await call('context')
  assert.equal(initial.caller_session_id, 'planner')
  assert.deepEqual(initial.members, [])
  assert.doesNotMatch(JSON.stringify(initial), /private note/)
  await call('assign', { role: 'Planner' })
  const [dev, reviewer] = await Promise.all([
    call('spawn', { role: 'Developer', instructions: 'Run tests' }),
    call('spawn', { role: 'Reviewer', title: 'Review CSV', preset: 'chat' }),
  ])
  assert.notEqual(dev.session_id, reviewer.session_id)
  assert.deepEqual(created, [{ workspaceId: 'w', agentPreset: 'standard' }, { workspaceId: 'w', agentPreset: 'chat' }])
  assert.deepEqual(renamed[1], { sessionId: reviewer.session_id, title: 'Review CSV' })
  await call('contact', { session_id: dev.session_id, contacts: [reviewer.session_id] })
  await call('assign', { session_id: dev.session_id, role: 'Backend' })
  await call('assign', { session_id: 'existing', role: 'Tester' })
  const team = await call('context', { shared_prompt: 'Follow the proposal' })
  assert.equal(team.members.length, 4)
  assert.equal(team.members.at(-1).status, 'running')
  assert.deepEqual(team, await call('context'))
  assert.match(context(dev.session_id), /Spec Board/)
  assert.match(context(dev.session_id), /Run tests/)
  assert.match(context(dev.session_id), /Backend/)
  assert.match(context(dev.session_id), /"session_id":"session-2"/)
  assert.match(context(reviewer.session_id), /Follow the proposal/)
  assert.doesNotMatch(context(reviewer.session_id), /session-1|Run tests|private note/)
  const { tasks: [card] } = await api()
  assert.equal(card.description, original.description)
  assert.equal(card.members.length, 4)
  assert.equal((await api({ action: 'save', task: original })).status, 409)
  await call('contact', { session_id: dev.session_id, contacts: [] })
  await call('context', { shared_prompt: '' })
  assert.doesNotMatch(context(dev.session_id), /session-2|Follow the proposal/)
})

test('Planner rejects bad targets and cancelled calls before creation and reports partial creation', async t => {
  const { call, ctx, created, table } = await fixture(t)
  for (const id of ['child', 'archived', 'unknown']) {
    await assert.rejects(call('assign', { session_id: id, role: 'Developer' }))
    await assert.rejects(call('context', {}, id))
  }
  await assert.rejects(call('spawn', { change_id: 'no-such-change', role: 'Developer' }))
  await assert.rejects(call('spawn', { role: ' ' }))
  await assert.rejects(call('spawn', { role: 'Developer', instructions: 'x'.repeat(2001) }))
  await assert.rejects(call('spawn', { role: 'Developer' }, 'planner', AbortSignal.abort()))
  await assert.rejects(call('contact', { contacts: ['existing'] }))
  assert.equal(created.length, 0)
  await call('assign', { role: 'Planner' })
  await assert.rejects(call('contact', { contacts: ['planner'] }))
  await assert.rejects(call('contact', { contacts: ['existing'] }))
  const put = table.put
  table.put = () => { throw new Error('storage unavailable') }
  await assert.rejects(call('spawn', { role: 'Developer' }), /session-1.*spec_assign/)
  table.put = put
  await call('assign', { session_id: 'session-1', role: 'Developer' })
  ctx.sessionController.rename = async () => { throw new Error('no title') }
  const review = await call('spawn', { role: 'Reviewer' })
  assert.match(review.warning, /linked/)
  assert.equal((await call('context')).members.length, 3)
  assert.equal(created.length, 2)
})

test('installed DSH validates preset rows and limits the four tools to the Planner scope',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const dsh = name => require('@deepseek-ai/' + name)
    const yaml = require('yaml')
    const patch = await readFile(new URL('../plugins/task-board/cordis.patch.yml', import.meta.url), 'utf8')
    const [host, preset] = yaml.parse(patch, { logLevel: 'silent' })[0].insert
    assert.equal(host.name, '@local/task-board')
    const config = dsh('dsh-agent-preset').default.Config(preset.config)
    assert.equal(config.id, 'spec-planner')
    assert.equal(dsh('dsh-agent-preset-registry').entryListProblem(config.plugins), undefined)
    for (const row of config.plugins.flatMap(row => row.group ? row.config : [row])) {
      if (row.name === '@local/task-board/planner') continue
      const plugin = require(row.name)
      const schema = plugin.Config ?? plugin.default?.Config
      if (schema) schema(row.config ?? {})
    }
    assert.ok(config.plugins.some(row => row.name === '@local/task-board/planner'))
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
    const module = local('@local/task-board/planner')
    for (const key of module.inject) if (!['tools', 'skills'].includes(key)) ctx.provide(key, hostServices[key])
    const scope = createScope(ctx, {})
    try {
      const fiber = scope.ctx.plugin(module)
      await fiber.await()
      const definitions = ctx.tools.getAll(scopeOf(scope.ctx))
      assert.deepEqual(definitions.map(tool => tool.name).sort(), toolNames)
      assert.equal(ctx.tools.getAll().length, 0)
      const tool = definitions.find(item => item.name === 'spec_assign')
      const result = await tool.execute({ ...change, role: 'Planner' },
        { signal: new AbortController().signal, agent: { id: 'planner' } })
      assert.equal(result.session_id, 'planner')
      assert.match(context('planner'), /"role":"Planner"/)
      for (const tool of definitions) {
        assert.equal(tool.output.render({}, change)[0].text, JSON.stringify(change))
      }
    } finally { await scope.dispose() }
  })
