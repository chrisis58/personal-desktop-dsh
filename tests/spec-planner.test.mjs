import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply as board } from '../plugins/task-board/index.js'
import { apply as planner } from '../plugins/task-board/planner.js'
import { createLibrary, hostModules } from '../plugins/role-library/index.js'
import { roleTemplates } from '../plugins/task-board/roles.js'

function attachLibrary(ctx, table = new Map()) {
  table.put = (id, value) => table.set(id, value)
  const lib = createLibrary(ctx, table, { scopeParentOf: () => undefined })
  ctx.roleLibrary = lib.api
  ctx.inject = (keys, cb) => cb(ctx)
  return lib
}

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

async function fixture(t, description = 'private note', register = true) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'spec-planner-')))
  const table = new Map()
  table.put = (id, value) => table.set(id, value)
  const headers = [{ id: 'planner' }, { id: 'existing' }, { id: 'child', origin: 'subagent' }, { id: 'archived' }]
  const workspace = { id: 'w', path: dir, getSessionHeaders: () => headers }
  const created = [], renamed = [], dispose = [], tools = new Map()
  const events = {}, agents = new Map()
  agents.list = () => [...agents.values()]
  const defaults = Object.freeze({ provider: 'base', model: 'default', reasoningEffort: 'low' })
  const changes = []
  const services = {
    permissionPresets: {
      defaultPreset: 'workspace-write',
      current: session => session.permission,
      set(session, value) { session.permission = value },
    },
    agentDefaultModel: { currentSelection: () => defaults, saveSelection: assert.fail },
    modelController: { catalog: async () => ({
      default: defaults,
      groups: [{ id: 'alpha', name: 'Alpha', models: [
        { id: 'one', name: 'One', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } },
        { id: 'two', name: 'Two' },
      ] }], failures: [{ id: 'offline', message: 'private provider error' }],
    }) },
    llm: {
      isModelInCatalog: async (provider, model) => provider === 'alpha' && ['one', 'two'].includes(model)
        || provider === 'base' && model === 'default',
      async resolveCallConfig({ model, reasoningEffort }) {
        if (reasoningEffort && (model === 'two' || !['high', 'low'].includes(reasoningEffort))) throw new Error('unsupported')
      },
    },
  }
  function start(id, preset = 'standard', status = 'offline') {
    let choice = defaults
    const model = { current: () => choice, select(value) { choice = value; changes.push({ id, value }) } }
    const session = { id, permission: services.permissionPresets.defaultPreset }
    const skills = {
      registerProvider(factory) {
        assert.equal(agent.provider, undefined)
        const control = new AbortController()
        agent.provider = factory({ signal: control.signal, invalidate() { agent.changed = true } })
        return () => { control.abort(); delete agent.provider }
      },
    }
    const agent = { id, session, model, status, ctx: { preset, get: name => name === 'skills' ? skills : undefined } }
    agents.set(id, agent)
    events['agent/created']?.({ agent })
    return agent
  }
  start('planner', 'spec-planner')
  start('existing', 'standard', 'running')
  let provider, handler, roleContext
  const ctx = {
    get(name) { return services[name] },
    on(event, fn) { events[event] = fn },
    agentPresets: { composedPreset: scope => scope.preset },
    provide(name, service) { this[name] = service },
    effect(fn) { dispose.push(fn()) },
    sessionController: {
      selectModel: assert.fail,
      async create(options) {
        created.push(options)
        const id = 'session-' + created.length
        headers.push({ id })
        start(id, options.agentPreset)
        return { sessionId: id }
      },
      async rename(options) { renamed.push(options) },
    },
    agents,
    skills: { registerProvider(factory) { assert.equal(typeof factory, 'function') } },
    tools: { register(tool) { tools.set(tool.name, tool) } },
    systemPrompt: { context(source) {
      if (source.name.includes('role-library')) roleContext = source
      else provider = source
    } },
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
  const settings = new Map()
  const library = attachLibrary(ctx, settings)
  await board(ctx)
  assert.equal(tools.size, 0)
  planner(ctx)
  assert.deepEqual([...tools.keys()].sort(), toolNames)
  const api = async input => (await handler(new Request('http://localhost/api/local-task-board/tasks', {
    method: input ? 'POST' : 'GET', headers: { 'x-task-board': '1' }, body: input && JSON.stringify(input),
  }))).json()
  if (register) await api({ action: 'registerRoles' })
  const { tasks: [original] } = await api({ action: 'scaffold', task: {
    title: 'Import', changeId: change.change_id, workspaceId: 'w', goal: 'CSV', description,
  } })
  return { ctx, created, renamed, api, table, original, start, events, dir, headers, library, settings, changes, defaults, services,
    roleContext: id => roleContext.text({ session: { id } }),
    context: id => provider.text({ session: { id } }),
    call: (name, args = {}, id = 'planner', signal = new AbortController().signal) =>
      tools.get('spec_' + name).execute({ ...change, ...args }, { agent: { id }, signal }) }
}

test('Swarm sees a bound Planner change and contributes live status without persisting child sessions', async t => {
  const { services, call, api, ctx, headers, table } = await fixture(t, '')
  const team = { title: 'Demo', members: [{ name: 'dev', role: 'Developer', state: 'working', changeId: change.change_id }] }
  const queries = []
  services.localSwarm = { summary(id) { queries.push(id); return id === 'planner' ? team : undefined } }
  headers.push({ id: 'discussion', agentPreset: 'spec-planner' }, { id: 'sub', origin: 'subagent', agentPreset: 'spec-planner' })
  assert.equal(ctx.specBoard.swarmContext('planner'), undefined)
  assert.deepEqual((await api()).planners, [])
  assert.deepEqual(queries, [])
  assert.equal(table.size, 0)
  await call('assign', { role: 'Planner' })
  await call('context', { shared_prompt: 'Test CLI' })
  assert.deepEqual((await call('context')).swarm, team)
  const link = ctx.specBoard.swarmContext('planner')
  assert.equal(link.shared_prompt, 'Test CLI')
  assert.equal(link.path, 'openspec/changes/add-import/')
  const result = await api()
  assert.deepEqual(result.planners, [{ id: 'planner', workspaceId: 'w', swarm: team }])
  assert.ok(queries.every(id => id === 'planner'))
  assert.deepEqual(result.tasks[0].sessionIds, ['planner'])
  await call('assign', { role: 'Developer' })
  assert.equal(ctx.specBoard.swarmContext('planner'), undefined)
})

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

test('registering suggested roles activates existing links and subsequent skill edits belong to Role Library', async t => {
  const { call, ctx, api, library, roleContext, table } = await fixture(t, '', false)
  const agent = ctx.agents.get('existing')
  await call('assign', { session_id: agent.id, role: 'developer' })
  const before = structuredClone([...table])
  assert.equal(agent.provider, undefined)
  assert.deepEqual((await call('context')).available_roles, [])
  const registered = await api({ action: 'registerRoles' })
  assert.ok(registered.roleLibrary.registered)
  assert.ok((await call('context')).available_roles.includes('Developer'))
  assert.ok(agent.provider)
  const settings = await library.request({})
  await library.request({ action: 'saveRole', edit: true, revision: settings.revision,
    role: { name: 'Developer', role_prompt: 'Only API changes', skills: [] } })
  assert.equal(agent.provider, undefined)
  assert.match(roleContext(agent.id), /Only API changes/)
  await api({ action: 'registerRoles' })
  assert.equal(agent.provider, undefined)
  assert.deepEqual([...table], before)
})

test('Spec Planner keeps its preset while ordinary Planner members receive role prompts and skills', async t => {
  const { ctx, call, roleContext, context } = await fixture(t)
  assert.equal(roleContext('planner'), '')
  await call('assign', { role: 'Planner' })
  assert.match(context('planner'), /"role":"Planner"/)
  assert.equal(roleContext('planner'), '')
  assert.equal(ctx.agents.get('planner').provider, undefined)
  await call('assign', { role: 'Planner', session_id: 'existing' })
  assert.ok(ctx.agents.get('existing').provider)
  const [entry] = JSON.parse(roleContext('existing').split('\n').at(-1))
  assert.equal(entry.role_prompt, roleTemplates.find(role => role.name === 'Planner').role_prompt)
  assert.equal(Object.hasOwn(entry, 'focus'), false)
})

test('Workers follow spawn, existing assignments, role changes, UI unlink and external archiving', async t => {
  const { ctx, api, start, call, events, context, dir, headers, roleContext } = await fixture(t)
  const existing = ctx.agents.get('existing')
  assert.equal(existing.provider, undefined)
  await call('assign', { role: 'Planner' })
  assert.equal(ctx.agents.get('planner').provider, undefined)
  const { session_id } = await call('spawn', { role: 'Developer' })
  const developer = ctx.agents.get(session_id)
  assert.ok(developer.provider)
  assert.match(roleContext(session_id), /实现需求/)
  await call('assign', { role: 'Reviewer', session_id: existing.id, instructions: 'Check CSV' })
  assert.ok(existing.provider)
  assert.match(roleContext(existing.id), /独立审查/)
  assert.match(context(existing.id), /Check CSV/)
  const second = await api({ action: 'scaffold', task: {
    title: 'Export', changeId: 'add-export', workspaceId: 'w', goal: 'CSV', sessionIds: [existing.id],
    members: [{ sessionId: existing.id, role: 'Developer' }],
  } })
  assert.ok(existing.changed)
  const entries = JSON.parse(roleContext(existing.id).split('\n').at(-1))
  assert.equal(entries.length, 2)
  assert.match(entries.find(e => e.context === 'add-import').role_prompt, /独立审查/)
  assert.match(entries.find(e => e.context === 'add-export').role_prompt, /实现需求/)
  const task = second.tasks.find(item => item.changeId === 'add-export')
  await api({ action: 'save', task: { ...task, members: [], sessionIds: [] } })
  assert.ok(existing.provider)
  assert.doesNotMatch(roleContext(existing.id), /实现需求/)
  await call('assign', { role: 'Tester', session_id: existing.id })
  assert.match(roleContext(existing.id), /测试覆盖/)
  ctx.workspaceRegistry.archivedSessionIds.push(existing.id)
  await api()
  assert.equal(existing.provider, undefined)
  ctx.workspaceRegistry.archivedSessionIds.pop()
  const replacement = start(existing.id)
  events['agent/disposed']({ agent: existing })
  assert.ok(replacement.provider)
  headers.find(h => h.id === replacement.id).origin = 'subagent'
  await api()
  assert.equal(replacement.provider, undefined)
  const folder = join(dir, 'openspec', 'changes')
  await mkdir(join(folder, 'archive'), { recursive: true })
  await rename(join(folder, 'add-import'), join(folder, 'archive', '2026-12-01-add-import'))
  const result = await events['agent/pre-step']({ agent: developer, messages: [{}] }, () => 'continued')
  assert.equal(result, 'continued')
  assert.equal(developer.provider, undefined)
  assert.equal(context(developer.id), '')
})

test('a Host restart restores linked Workers and drops scopes on agent disposal and plugin unload', async t => {
  const { ctx, call, settings } = await fixture(t)
  await call('assign', { role: 'Developer', session_id: 'existing' })
  const live = ctx.agents.get('existing')
  const attached = new Set()
  const skills = {
    registerProvider(fn) {
      attached.add(fn)
      return () => attached.delete(fn)
    },
  }
  const agent = { id: live.id, ctx: { preset: 'standard', get: name => name === 'skills' ? skills : undefined } }
  const events = {}, disposers = []
  const restarted = { ...ctx, agents: { list: () => [agent], get: () => agent },
    effect(fn) { disposers.push(fn()) }, on(name, fn) { events[name] = fn } }
  attachLibrary(restarted, settings)
  await board(restarted)
  assert.equal(attached.size, 1)
  events['agent/disposed']({ agent })
  assert.equal(attached.size, 0)
  events['agent/created']({ agent })
  assert.equal(attached.size, 1)
  for (const dispose of disposers.reverse()) await dispose()
  assert.equal(attached.size, 0)
})

test('installed DSH isolates Worker skills, prioritizes local skills and refreshes role changes',
  { skip: !process.env.DSH_INSTALL_DIR }, async () => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const { Context } = require('@deepseek-ai/cordis')
    const { SkillRegistry } = require('@deepseek-ai/dsh-skill')
    const { createScope, bindScopeParent } = require('@deepseek-ai/dsh-scope')
    const ctx = new Context()
    // In Desktop the registry and the agent loop are sibling plugins.
    // Providing skills on the root would hide undeclared service access in the loop.
    const registry = ctx.plugin(SkillRegistry)
    await registry.await()
    const loop = ctx.plugin(() => {})
    await loop.await()
    const parent = {}, scopes = []
    const agents = ['dev', 'review', 'other'].map(id => {
      const agent = { id }
      bindScopeParent(agent, parent)
      const scope = createScope(loop.ctx, agent)
      scopes.push(scope)
      agent.ctx = scope.ctx
      return agent
    })
    const [dev, review, other] = agents
    const roles = { dev: ['Developer'], review: ['Reviewer'] }
    const explore = 'openspec-explore', verify = 'openspec-verify-change', apply = 'openspec-apply-change'
    const entries = [explore, verify, apply, 'openspec', 'openspec-archive-change', 'openspec-sync-specs']
      .map(name => ({ name, description: name, source: 'bundled', provider: 'spec-board-openspec', rank: 600,
        locator: name, invocation: { modelInvocable: true, userInvocable: true } }))
    let dispose
    const cleanup = []
    const host = { agents: { list: () => agents }, workspaceRegistry: { archivedSessionIds: [] },
      skills: ctx.skills, systemPrompt: { context() {} }, on() {}, effect(fn) { cleanup.push(fn()) } }
    const table = new Map()
    table.put = (id, value) => table.set(id, value)
    const { api } = createLibrary(host, table, hostModules())
    await api.registerRoles('spec-board', roleTemplates)
    const release = api.registerSkillSet('spec-board', 'OpenSpec', () => ({
      name: 'spec-board-openspec', list: async () => entries,
      get: async entry => ({ ...entry, content: 'CLI' }) }))
    const link = api.assign('spec-board', id => (roles[id] ?? []).map(role => ({ role })))
    const sync = link.refresh
    dispose = link.dispose
    const list = async scope => (await ctx.skills.list({ scope })).map(item => item.name).sort()
    try {
      sync()
      assert.deepEqual(await list(dev), [apply, explore, verify])
      assert.deepEqual(await list(review), [explore, verify])
      assert.equal(await ctx.skills.get(apply, { scope: review }), undefined)
      for (const scope of [other, parent, undefined]) assert.deepEqual(await list(scope), [])
      const project = { ...entries[0], provider: 'project', rank: 100, source: 'project-dsh' }
      review.ctx.get('skills').registerProvider(() => ({ name: 'project', list: async () => [project],
        get: async entry => ({ ...entry, content: 'Project' }) }))
      assert.equal((await ctx.skills.get(explore, { scope: review })).content, 'Project')
      assert.equal((await ctx.skills.get(verify, { scope: review })).content, 'CLI')
      roles.dev = ['Reviewer', 'developer']
      sync()
      assert.deepEqual(await list(dev), [apply, explore, verify])
      roles.dev = ['Tester']
      sync()
      assert.deepEqual(await list(dev), [explore, verify])
      roles.review = []
      sync()
      assert.deepEqual(await list(review), [explore])
      dispose()
      assert.deepEqual(await list(dev), [])
    } finally {
      dispose()
      release()
      for (const fn of cleanup.reverse()) await fn()
      for (const scope of scopes) await scope.dispose()
      await loop.dispose()
      await registry.dispose()
    }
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

test('spawn snapshots only the caller preset and never resyncs existing sessions', async t => {
  const { ctx, call, services, start } = await fixture(t)
  const parent = ctx.agents.get('planner').session
  parent.permission = 'danger-full-access'
  parent.once = 'do not inherit'
  const first = await call('spawn', { role: 'Developer' })
  assert.equal(first.permission, 'danger-full-access')
  const child = ctx.agents.get(first.session_id).session
  assert.equal(child.permission, parent.permission)
  assert.equal(child.once, undefined)
  assert.equal(services.permissionPresets.defaultPreset, 'workspace-write')
  assert.equal(start('outside').session.permission, 'workspace-write')
  await call('assign', { role: 'Developer', session_id: 'existing' })
  assert.equal(ctx.agents.get('existing').session.permission, 'workspace-write')
  parent.permission = 'workspace-write'
  services.permissionPresets.defaultPreset = 'danger-full-access'
  const second = await call('spawn', { role: 'Reviewer' })
  assert.equal(second.permission, 'workspace-write')
  await call('assign', { role: 'Tester', session_id: first.session_id })
  assert.equal(child.permission, 'danger-full-access')
  const team = await call('context')
  assert.equal(team.caller_permission, 'workspace-write')
  assert.equal(team.members.find(m => m.session_id === first.session_id).permission, 'danger-full-access')
  ctx.agents.delete(first.session_id)
  assert.equal((await call('context')).members.find(m => m.session_id === first.session_id).permission, null)
  assert.equal(services.permissionPresets.defaultPreset, 'danger-full-access')
})

test('spawn rejects permission arguments, unreadable callers, denied Auto and unverifiable assignments', async t => {
  const { ctx, call, created, services, changes } = await fixture(t)
  const args = { role: 'Developer', provider: 'alpha', model: 'one' }
  const parent = ctx.agents.get('planner').session
  await assert.rejects(call('spawn', { ...args, permission: 'danger-full-access' }), /Unknown argument/)
  parent.permission = 'custom'
  await assert.rejects(call('spawn', args), /custom sandbox/)
  const presets = services.permissionPresets
  services.permissionPresets = undefined
  await assert.rejects(call('spawn', args), /Cannot read Planner permissions/)
  assert.equal(created.length, 0)
  services.permissionPresets = presets
  parent.permission = 'auto'
  presets.set = () => { throw new Error('admission rejected') }
  await assert.rejects(call('spawn', args), /session-1.*permissions.*spec_assign/)
  presets.set = () => {}
  await assert.rejects(call('spawn', args), /session-2.*permissions/)
  assert.deepEqual(changes, [])
  assert.deepEqual((await call('context')).members, [])
})

test('installed DSH permission projection checks Auto admission and restores inherited custom policies',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const { ctx, call, services } = await fixture(t)
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const { Context, Service } = require('@deepseek-ai/cordis')
    const { PermissionPresetService } = require('@deepseek-ai/dsh-permission-presets')
    const host = new Context()
    let definition
    const stateOf = session => session.log.reduce((state, event) => definition.apply(state, event), definition.init())
    const prepare = session => {
      session.log = []
      session.append = (type, data) => session.log.push({ type, data })
    }
    for (const agent of ctx.agents.list()) prepare(agent.session)
    host.provide('sessionProjections', { async register(unit) { definition = unit; return { stateOf } } })
    host.provide('shell', { sandboxMode: 'workspace-write' })
    host.provide('agents', ctx.agents)
    host.provide('approval', { config: { policy: 'ask' }, overrideOf: session => stateOf(session).approval })
    const presets = new PermissionPresetService(host, {
      presets: {
        'workspace-write': { sandbox: 'workspace-write', approval: 'ask' },
        'danger-full-access': { sandbox: 'danger-full-access', approval: 'never' },
      },
      defaultPreset: { get: () => 'workspace-write' },
    })
    await presets[Service.init]()
    services.permissionPresets = presets
    services.sandboxPolicy = { overrideOf: session => stateOf(session).sandbox }
    services.approval = host.approval
    const create = ctx.sessionController.create
    ctx.sessionController.create = async options => {
      const result = await create(options)
      const agent = ctx.agents.get(result.sessionId)
      prepare(agent.session)
      host.emit('agent/created', { agent })
      return result
    }
    let admissions = 0
    const off = presets.registerAuto(() => { admissions++ })
    t.after(() => off())
    const parent = ctx.agents.get('planner').session
    presets.set(parent, 'auto')
    const first = await call('spawn', { role: 'Developer' })
    const worker = ctx.agents.get(first.session_id).session
    assert.equal(first.permission, 'auto')
    assert.equal(admissions, 2)
    assert.equal(stateOf(worker).sandbox, 'danger-full-access')
    assert.equal(stateOf(worker).approval, 'ask')
    presets.set(parent, 'workspace-write')
    parent.append('sandbox/mode', { mode: 'read-only' })
    parent.append('approval/policy', { policy: 'never' })
    assert.equal(presets.current(parent), 'custom')
    const second = await call('spawn', { role: 'Reviewer' })
    const custom = ctx.agents.get(second.session_id).session
    assert.equal(second.permission, 'custom')
    assert.equal(stateOf(custom).sandbox, 'read-only')
    assert.equal(stateOf(custom).approval, 'never')
    assert.equal(presets.current(worker), 'auto')
    assert.equal(presets.defaultPreset, 'workspace-write')
  })

test('spawn uses role defaults and explicit overrides only on fresh sessions', async t => {
  const { call, ctx, library, settings, defaults, changes, roleContext } = await fixture(t)
  const saved = library.api.listRoles().find(role => role.name === 'Developer')
  const route = { provider: 'alpha', model: 'one' }
  const chosen = { ...route, reasoning_effort: 'high' }
  const edit = default_model => library.request({ action: 'saveRole', edit: true,
    role: { ...saved, default_model }, revision: settings.get('global').revision })
  await edit(chosen)
  assert.deepEqual(settings.get('global').roles.find(role => role.name === 'Developer').default_model, chosen)
  const role = 'developer'
  const first = await call('spawn', { role })
  assert.deepEqual(first.current_model, chosen)
  const second = await call('spawn', { role, reasoning_effort: 'low' })
  assert.deepEqual(second.current_model, { ...route, reasoning_effort: 'low' })
  const third = await call('spawn', { role, provider: 'alpha', model: 'two' })
  assert.deepEqual(third.current_model, { provider: 'alpha', model: 'two' })
  const fourth = await call('spawn', { role: 'Reviewer', reasoning_effort: 'high' })
  assert.deepEqual(fourth.current_model, { provider: 'base', model: 'default', reasoning_effort: 'high' })
  const fifth = await call('spawn', { role: 'Reviewer' })
  assert.deepEqual(fifth.current_model, { provider: 'base', model: 'default', reasoning_effort: 'low' })
  const planner = await call('spawn', { role, preset: 'spec-planner' })
  assert.deepEqual(planner.current_model, fifth.current_model)
  assert.deepEqual(changes.map(c => c.id), [first, second, third, fourth].map(c => c.session_id))
  assert.deepEqual(changes[0].value, { ...route, reasoningEffort: 'high' })
  const team = await call('context')
  assert.deepEqual(team.role_models, [{ role: 'Developer', ...chosen }])
  assert.deepEqual(team.members.find(m => m.session_id === first.session_id).current_model, chosen)
  assert.deepEqual(team.available_models[0].reasoning_efforts, ['low', 'high'])
  assert.deepEqual(team.unavailable_providers, ['offline'])
  assert.doesNotMatch(JSON.stringify(team), /private provider error|role_prompt/)
  assert.doesNotMatch(roleContext(first.session_id), /reasoning_effort|default_model/)
  assert.equal((await call('context', { include_models: false })).available_models, undefined)
  await call('assign', { session_id: 'existing', role })
  await call('assign', { session_id: first.session_id, role: 'Reviewer' })
  await library.request({ action: 'assign', id: 'existing', role: 'Developer', revision: settings.get('global').revision })
  await edit({ provider: 'alpha', model: 'two' })
  assert.deepEqual(ctx.agents.get(first.session_id).model.current(), { ...route, reasoningEffort: 'high' })
  await edit(undefined)
  assert.equal(changes.length, 4)
  for (const id of ['planner', 'existing', fifth.session_id]) assert.equal(ctx.agents.get(id).model.current(), defaults)
  assert.deepEqual((await call('context')).role_models, [])
  const explicit = await call('spawn', { role: 'Reviewer', ...route, reasoning_effort: 'high' })
  assert.deepEqual(explicit.current_model, chosen)
})

test('model failures do not silently fall back, reconfigure existing sessions or leak credentials', async t => {
  const { call, ctx, created, changes, library, settings, services } = await fixture(t)
  const role = 'Developer'
  const route = { provider: 'alpha', model: 'one' }
  const save = default_model => library.request({ action: 'saveRole', edit: true, revision: settings.get('global').revision,
    role: { name: role, role_prompt: 'dev', skills: [], default_model } })
  await assert.rejects(save({ ...route, reasoning_effort: 'invalid' }), /modelUnavailable/)
  for (const args of [{ provider: 'alpha' }, { model: 'one' }, { ...route, reasoning_effort: 'invalid' },
    { provider: 'missing', model: 'one' }, { ...route, model: 'two', reasoning_effort: 'low' }]) {
    await assert.rejects(call('spawn', { role, ...args }), /provider and model|unsupported reasoning_effort/)
  }
  await assert.rejects(call('assign', { role, ...route }), /Unknown argument/)
  await assert.rejects(call('context', { include_models: 'yes' }), /boolean/)
  assert.equal(created.length, 0)
  ctx.sessionController.create = async () => ({ sessionId: 'existing' })
  await assert.rejects(call('spawn', { role, ...route }), /Expected a new session/)
  ctx.sessionController.create = async () => ({ sessionId: 'detached' })
  await assert.rejects(call('spawn', { role, ...route }), /detached.*spec_assign/)
  assert.deepEqual(changes, [])
  assert.deepEqual((await call('context')).members, [])
  await save(route)
  services.modelController.catalog = async () => { throw new Error('private provider error') }
  services.llm.isModelInCatalog = async () => false
  await assert.rejects(call('spawn', { role }), /No session created/)
  const team = await call('context')
  assert.equal(team.model_catalog_unavailable, true)
  assert.deepEqual(team.role_models, [{ role, ...route }])
  assert.deepEqual(await library.request({ action: 'models' }), { models: [], partial: true })
  await save(route)
  await save(undefined)
})

test('installed DSH catalog, effort validation and per-agent persistence work without writing the global default',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const { ctx, call, library, settings, defaults, start, services } = await fixture(t)
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const dsh = name => require('@deepseek-ai/' + name)
    const host = new (dsh('cordis').Context)()
    const { LlmRuntime, LlmAdapter } = dsh('dsh-llm')
    const { AgentModel } = dsh('dsh-agent')
    const llm = new LlmRuntime(host)
    class OfflineAdapter extends LlmAdapter {
      listModels(provider) { return [{ provider, id: 'code', name: 'Coder' }] }
      resolveModel(provider, id) {
        return { provider, id, name: 'Coder', reasoning: { efforts: [{ id: 'deep', name: 'Deep' }], defaultEffort: 'deep' } }
      }
    }
    const unregister = llm.registerAdapter(['local'], new OfflineAdapter())
    t.after(() => unregister())
    host.provide('agentDefaultModel', { currentSelection: () => defaults, saveSelection: assert.fail })
    host.provide('permissionPresets', services.permissionPresets)
    new (dsh('dsh-api-settings-controller').ModelController)(host)
    ctx.get = name => host.get(name)
    const state = { pending: null, lastUsed: null }
    const session = { append(type, value) { assert.equal(type, 'model/selection'); state.pending = value } }
    const create = ctx.sessionController.create
    ctx.sessionController.create = async options => {
      const result = await create(options)
      ctx.agents.get(result.sessionId).model = new AgentModel(() => state, session, defaults)
      return result
    }
    const route = { provider: 'local', model: 'code' }
    const menu = await library.request({ action: 'models' })
    assert.deepEqual(menu.models[0].efforts, [{ id: 'deep', name: 'Deep' }])
    const [entry] = (await call('context')).available_models
    assert.deepEqual(entry, { ...route, name: 'Coder', reasoning_efforts: ['deep'], default_effort: 'deep' })
    await library.request({ action: 'saveRole', edit: true, revision: settings.get('global').revision,
      role: { name: 'Reviewer', role_prompt: '', skills: [], default_model: { ...route, reasoning_effort: 'deep' } } })
    await assert.rejects(call('spawn', { role: 'Reviewer', reasoning_effort: 'bad' }), /unsupported/)
    const spawned = await call('spawn', { role: 'Reviewer' })
    assert.deepEqual(spawned.current_model, { ...route, reasoning_effort: 'deep' })
    assert.deepEqual(new AgentModel(() => state, session, defaults).current(), { ...route, reasoningEffort: 'deep' })
    assert.equal(host.agentDefaultModel.currentSelection(), defaults)
    assert.equal(start('later').model.current(), defaults)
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
