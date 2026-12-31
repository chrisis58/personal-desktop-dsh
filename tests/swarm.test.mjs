import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { apply } from '../plugins/task-board/spec-swarm/index.js'
import { createSwarmProjection, SWARM_EVENTS } from '../plugins/task-board/spec-swarm/projections.js'
import { validateWorkerName } from '../plugins/task-board/spec-swarm/swarm-worktree.js'

const load = process.env.DSH_INSTALL_DIR && createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
// Exercise the same plugin with real DSH registries on desktops and minimal
// contracts on CI. No access to a user profile, model, workspace or live agent.
const schema = new Proxy(() => schema, { get: () => schema })
const z = load ? load('zod').z : schema
async function setup(t, optional = true) {
  const sessions = new Map(), presets = new Map(), handlers = {}, contexts = {}, services = {}, cleanups = []
  const events = [], started = [], sent = [], stopped = [], assigned = []
  const change = { change_id: 'demo', path: 'openspec/changes/demo/', shared_prompt: 'first', progress: { done: 1, total: 3 } }
  let resolve, projection, native
  if (load) {
    const { Context } = load('@deepseek-ai/cordis')
    native = new Context()
    native.provide('systemPrompt', { tools() {} })
    new (load('@deepseek-ai/dsh-tools').ToolsService)(native)
    load('@deepseek-ai/dsh-tool-registry-native').apply(native)
    new (load('@deepseek-ai/dsh-commands').CommandRuntime)(native)
  }
  function add(id, preset = 'standard', parent) {
    const registries = [], commands = []
    const session = { id, header: { parentSession: parent?.id, agentPreset: preset, origin: parent ? 'subagent' : 'user' },
      append(type, data) {
        events.push({ id, type, data })
        session.state = projection.apply(session.state ?? projection.init(session.header), { type, data })
        if (load) projection.stateSchema.parse(session.state)
      } }
    const agent = { id, session, parent, status: 'idle', model: { current: () => ({ provider: 'p', model: 'main' }), select: assert.fail } }
    if (native) {
      const scope = load('@deepseek-ai/dsh-scope').createScope(native, agent)
      agent.ctx = scope.ctx
      t.after(() => scope.dispose())
    } else {
      agent.ctx = { get: key => ({
        commands: { register(c) { commands.push(c); return () => commands.pop() } },
        tools: { include(r) { registries.push(r); return () => registries.pop() } },
      })[key] }
    }
    agent.tools = () => native ? native.tools.getAll(agent) : registries.flatMap(r => r.getAll(agent))
    agent.command = () => native ? native.commands.view(agent).get('spec-swarm')?.definition : commands[0]
    agent.run = rawInput => agent.command().handler({ agent, rawInput })
    agent.call = (args, name = 'spec_swarm', signal = new AbortController().signal) =>
      agent.tools().find(t => t.name === name).execute(args, { agent, signal })
    agent.choose = agentPreset => {
      // DSH rebinds the same live Agent before appending the selection.
      presets.set(agent.ctx, agentPreset)
      const event = { type: 'agent-preset/selected', data: { agentPreset } }
      session.append(event.type, event.data)
      handlers['session/event'](session, event)
      handlers['agent-preset/selected']?.(agent.id, agentPreset)
    }
    sessions.set(id, agent)
    handlers['agent/created']?.({ agent })
    return agent
  }
  const root = add('manager', 'spec-manager'), other = add('ordinary'), agy = add('agy', 'antigravity')
  const existing = add('existing', 'standard', root)
  const ctx = {
    loader: { async import(id) {
      if (id === 'zod') return { z }
      if (id === '@deepseek-ai/dsh-tools') return { defineTool: spec => spec }
      throw new Error(id)
    } },
    sessionProjections: { register(spec) {
      projection = spec
      return { stateOf: session => session.state ?? spec.init(session.header) }
    } },
    agents: { list: () => [...sessions.values()], get: id => sessions.get(id) },
    agentPresets: { composedPreset: scope => presets.get(scope) ?? [...sessions.values()].find(a => a.ctx === scope)?.session.header.agentPreset },
    systemPrompt: {
      context(c) { contexts.runtime = c; contexts.change = c.text },
      section(s) { contexts.section = s; contexts.policy = s.text },
    },
    provide(name, service) { services[name] = service },
    get: name => services[name],
    effect(f) { cleanups.push(f()) },
    inject(keys, fn) { if (optional) fn(ctx) },
    on(key, fn) { handlers[key] = fn },
    roleLibrary: {
      listRoles: () => [{ name: 'Reviewer', default_model: { provider: 'p', model: 'review', reasoning_effort: 'high' } }],
      assign(source, fn) {
        assert.equal(source, 'spec-swarm')
        resolve = fn
        return { refresh() {}, dispose() { resolve = undefined } }
      },
    },
    llm: { async resolveCallConfig() {} },
    subagents: {
      maxActiveSubagents: 3, resolveMaxDepth: () => 1,
      rootOf(agent) {
        while (agent.parent) agent = agent.parent
        return agent
      },
      async startActivation(spec) {
        started.push(spec)
        assigned.push(resolve?.(spec.childId))
        if (spec.name === 'bad-2') throw Error('capacity')
        const child = add(spec.childId, spec.agentPreset, spec.parent)
        if (spec.agentOptions) child.model.current = () => spec.agentOptions
        handlers['session/event'](child.session, { type: 'turn/end', data: {} })
        return { childId: child.id, result: Promise.resolve() }
      },
      async sendMessage(...args) { sent.push(args) },
      interrupt(id) { stopped.push(id) },
    },
  }
  services.specBoard = { swarmContext: id => id === root.id ? change : undefined }
  await apply(ctx)
  const unload = () => { for (const fn of cleanups.splice(0).reverse()) fn() }
  t.after(unload)
  return { root, other, agy, existing, ctx, services, started, sent, stopped, assigned, contexts,
    events, handlers, change, resolve, unload, child: i => sessions.get(started[i].childId) }
}

function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

// Pause a host call after starting it, without depending on timer ordering.
function hold(service, method) {
  const original = service[method]
  const ready = deferred(), gate = deferred()
  service[method] = async (...args) => {
    const result = await original.apply(service, args)
    ready.resolve()
    await gate.promise
    return result
  }
  return { ready: ready.promise, release: gate.resolve }
}

const dispatch = { action: 'add', name: 'dev', brief: 'Implement' }

test('selecting a preset in place installs tools once and retires the old Manager scope', async t => {
  const { other, root, child, contexts, services, resolve, ctx, unload } = await setup(t)
  const tools = ['spec_swarm', 'spec_swarm_post']
  other.choose('spec-manager')
  other.choose('spec-manager')
  assert.deepEqual(other.tools().map(t => t.name).sort(), tools)
  assert.equal((await other.run('status')).kind, 'success')
  other.choose('standard')
  assert.equal(other.command(), undefined)
  assert.deepEqual(other.tools(), [])
  await root.run('config max-workers 6')
  await root.run('title old-title')
  await root.call({ ...dispatch, role: 'Reviewer' })
  root.choose('spec-manager')
  assert.equal(root.session.state.enabled, true)
  assert.equal(root.session.state.members.dev.sessionId, child(0).id)
  root.choose('standard')
  assert.equal(root.command(), undefined)
  assert.deepEqual(root.tools(), [])
  assert.deepEqual(child(0).tools(), [])
  assert.deepEqual(resolve(child(0).id), [])
  assert.equal(contexts.change(root), '')
  assert.equal(services.specSwarm.summary(root.id), undefined)
  root.choose('spec-manager')
  assert.deepEqual(root.tools().map(t => t.name).sort(), tools)
  assert.equal(root.session.state.maxWorkers, 6)
  assert.equal(root.session.state.title, '')
  assert.equal(root.session.state.enabled, false)
  assert.deepEqual(root.session.state.members, {})
  assert.deepEqual(root.session.state.posts, [])
  unload()
  await apply(ctx)
  assert.equal(root.tools().length, 2)
  assert.equal(other.command(), undefined)
  assert.equal(root.session.state.enabled, false)
})

test('legacy Swarm events replay independently of cached v1 state and preserve saved settings only on exit', () => {
  const spec = createSwarmProjection(z)
  assert.notEqual(spec.key, 'specSwarm')
  const history = [
    { type: SWARM_EVENTS.config, data: { enabled: true, title: 'old', defaultWorktree: true } },
    { type: SWARM_EVENTS.member, data: { name: 'dev', sessionId: 'old', roleName: 'Developer' } },
    { type: SWARM_EVENTS.post, data: { body: 'old note' } },
  ]
  const active = history.reduce(spec.apply, spec.init({ agentPreset: 'spec-manager' }))
  assert.equal(active.members.dev.roleName, 'Developer')
  assert.equal(active.posts[0].body, 'old note')
  const select = agentPreset => ({ type: 'agent-preset/selected', data: { agentPreset } })
  const reset = [select('standard'), ...history, select('spec-manager')].reduce(spec.apply, active)
  assert.equal(reset.enabled, false)
  assert.equal(reset.defaultWorktree, true)
  assert.deepEqual(reset.posts, [])
  assert.deepEqual(reset.members, {})
  assert.equal(reset.title, '')
  if (load) spec.wire.viewSchema.parse(spec.wire.view(reset))
})

test('installed DSH can register both generations during a live upgrade and replay the old log',
  { skip: !load }, async t => {
    const { Context } = load('@deepseek-ai/cordis')
    const { SessionDataService } = load('@deepseek-ai/dsh-session-data')
    const { SessionProjectionRegistry } = load('@deepseek-ai/dsh-session-projection')
    const native = new Context()
    new SessionDataService(native)
    const registry = new SessionProjectionRegistry(native)
    const legacy = await registry.register({ key: 'specSwarm', stateVersion: 1, stateSchema: z.string(),
      init: () => 'cached v1', apply: state => state })
    t.after(() => legacy.dispose())
    const events = [
      { seq: 0, type: SWARM_EVENTS.config, data: { enabled: true, title: 'Imported' } },
      { seq: 1, type: SWARM_EVENTS.member, data: { name: 'review', roleName: 'Reviewer', sessionId: 'old' } },
    ]
    const view = { header: { agentPreset: 'spec-manager' }, inheritedEventCount: 0, seq: events.length,
      snapshotEvents: () => events }
    const session = { readonlyView: () => view }
    assert.equal(legacy.stateOf(session), 'cached v1')
    const next = await registry.register(createSwarmProjection(z))
    t.after(() => next.dispose())
    assert.equal(next.stateOf(session).members.review.roleName, 'Reviewer')
    assert.equal(legacy.stateOf(session), 'cached v1')
    const upgradedAgain = await registry.register(createSwarmProjection(z))
    t.after(() => upgradedAgain.dispose())
    assert.equal(upgradedAgain.stateOf(session).title, 'Imported')
  })

test('DSH 0.4 pauses a worker once on terminal quota errors and leaves recovery to DSH', async t => {
  const { root, child, handlers } = await setup(t)
  await root.call(dispatch)
  const agent = child(0)
  const finish = handlers['agent/request-finish']
  assert.equal(typeof finish, 'function')
  assert.equal(handlers['agent/request-error'], undefined)
  const quota = { kind: 'error', failure: { status: 429, message: 'Too many requests' } }
  const code = { kind: 'aborted', failure: { code: 'INSUFFICIENT_QUOTA' } }
  const emit = async (type, reason) => {
    handlers['session/event'](agent.session, { type, data: { turn: 1, reason } })
    await Promise.resolve()
  }
  const attempt = (reason, decision) => finish({ agent, reason, turn: 1 }, async () => decision)
  const current = () => root.session.state.members.dev.state
  const notices = () => root.session.state.posts.filter(p => p.kind === 'status')
  await emit('turn/start')
  const retry = { kind: 'retry', beforeResend: assert.fail }
  assert.equal(await attempt(quota, retry), retry)
  assert.equal(current(), 'working')
  // Even an outer retry listener can decide to try again after downstream returns.
  await attempt(quota)
  await attempt({ kind: 'stop' })
  await emit('turn/end', { kind: 'completed' })
  assert.equal(current(), 'waiting')
  assert.deepEqual(notices(), [])
  await emit('turn/start')
  await attempt(quota)
  await emit('turn/end', { kind: 'aborted', reason: { kind: 'user' } })
  assert.deepEqual(notices(), [])
  for (const reason of [quota, code]) {
    await emit('turn/start')
    await attempt(reason)
    await emit('turn/end', { kind: 'error' })
    await emit('turn/end', { kind: 'error' })
    assert.equal(current(), 'paused')
  }
  assert.equal(notices().length, 2)
  assert.deepEqual(notices()[0].to, ['coordinator'])
  assert.match(notices()[0].body, /@dev.*action="model"/)
  await emit('turn/start')
  await attempt({ kind: 'error', failure: { status: 500 } })
  await emit('turn/end', { kind: 'error' })
  assert.equal(current(), 'stopped')
  assert.equal(notices().length, 2)
})

test('an immediate 429 during activation is retained when the worker joins', async t => {
  const { root, ctx, child, handlers } = await setup(t)
  const start = ctx.subagents.startActivation
  ctx.subagents.startActivation = async spec => {
    const activation = await start(spec)
    handlers['session/event'](child(0).session, { type: 'turn/end', data: {
      reason: { kind: 'error', error: { code: 'RATE_LIMIT', status: 429 } },
    } })
    return activation
  }
  await root.call(dispatch)
  assert.equal(root.session.state.members.dev.state, 'paused')
  assert.equal(root.session.state.posts.filter(p => p.kind === 'status').length, 1)
})

test('stall timer waits for real Manager idle and ignores running or queued work', async t => {
  const { root, child, handlers, events } = await setup(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  root.status = 'running'
  await root.call({ action: 'add', name: 'dev', brief: 'Draft' })
  const alerts = () => events.filter(e => e.data.body?.startsWith('Spec Swarm idle alert:')).length
  const turn = type => handlers['session/event'](root.session, { type, data: {} })
  const tick = () => t.mock.timers.tick(120_000)
  tick()
  assert.equal(alerts(), 0)
  root.status = 'idle'
  turn('turn/end')
  root.inbox = { nextTurn: [{}], nextStep: [] }
  tick()
  assert.equal(alerts(), 0)
  root.inbox.nextTurn = []
  turn('turn/end')
  child(0).status = 'running'
  tick()
  assert.equal(alerts(), 0)
  child(0).status = 'idle'
  turn('turn/end')
  turn('turn/start')
  tick()
  assert.equal(alerts(), 0)
  turn('turn/end')
  tick()
  assert.equal(alerts(), 1)
})

test('remount restores projected membership and tools without cancelling the team or sending messages', async t => {
  const { ctx, root, child, unload, stopped, sent, events, services, contexts } = await setup(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  await root.call({ action: 'add', name: 'review', role: 'reviewer', brief: 'Review' })
  const reviewer = child(0)
  root.status = reviewer.status = 'running'
  const before = events.length
  const state = root.session.state
  unload()
  assert.deepEqual(root.tools(), [])
  assert.deepEqual(reviewer.tools(), [])
  assert.equal(root.command(), undefined)
  t.mock.timers.tick(120_000)
  await apply(ctx)
  assert.equal(root.tools().length, 2)
  assert.equal(reviewer.tools().length, 2)
  assert.equal(services.specSwarm.parent(reviewer.id), root.id)
  assert.match(contexts.change(root), /@coordinator.*spec-swarm/)
  assert.equal(contexts.policy({ agent: root }), '')
  assert.equal(root.session.state, state)
  assert.equal(events.length, before)
  assert.deepEqual(stopped, [])
  assert.deepEqual(sent, [])
})

test('Spec Swarm is scoped to Manager, with no tools, intercepts or writes in existing teams', async t => {
  const { root, other, agy, existing, contexts, handlers, events, started } = await setup(t)
  assert.deepEqual(events, [])
  assert.equal(agy.command(), undefined)
  assert.equal(existing.command(), undefined)
  assert.equal((await root.run('on')).kind, 'error')
  assert.equal(other.command(), undefined)
  assert.equal(started.length, 0)
  assert.deepEqual(root.tools().map(t => t.name).sort(), ['spec_swarm', 'spec_swarm_post'])
  for (const agent of [other, agy, existing]) {
    assert.deepEqual(agent.tools(), [])
    assert.equal(contexts.policy({ agent }), '')
    assert.equal(contexts.change(agent), '')
    assert.equal(await handlers['tools/pre-execute']({ agent, name: 'session_send_message' }, () => true), true)
  }
  assert.equal((await handlers['tools/pre-execute']({ agent: root, name: 'session_send_message' }, assert.fail)).kind, 'deny')
  assert.equal((await root.run('status')).kind, 'success')
  assert.equal((await root.run(' config bogus')).kind, 'error')
  assert.equal((await root.run('stop')).kind, 'success')
  assert.equal(events.every(e => e.id === root.id), true)
  assert.equal(root.tools().length, 2)
})

test('assessing a bound Change is passive and the first dispatch starts the team without a manual toggle', async t => {
  const { root, contexts, services, events, started, sent, stopped } = await setup(t)
  assert.equal(contexts.policy({ agent: root }), '')
  assert.equal(contexts.change(root), '')
  assert.deepEqual((await root.call({ action: 'status' })).members, [])
  assert.equal(contexts.change(root), '')
  assert.equal(services.specSwarm.summary(root.id), undefined)
  assert.deepEqual(events, [])
  assert.deepEqual(started, [])
  await root.call({ action: 'add', name: 'review', mode: 'verifier', brief: 'Review the change' })
  assert.equal(services.specSwarm.summary(root.id).members[0].mode, 'verifier')
  assert.equal(contexts.policy({ agent: root }), '')
  assert.match(contexts.change(root), /@coordinator.*spec-swarm/)
  assert.doesNotMatch(contexts.change(root), /action=|spec_swarm_post|shared_prompt/)
  const count = events.length
  assert.equal((await root.call({ action: 'status' })).members.length, 1)
  assert.equal(events.length, count)
  assert.equal(started.length, 1)
  assert.deepEqual(sent, [])
  assert.deepEqual(stopped, [])
  await root.run('stop')
  assert.equal(contexts.change(root), '')
  assert.equal(contexts.policy({ agent: root }), '')
})

test('the bundled skill examples dispatch a worker, assign a read-only review and wake just the owner', async t => {
  const { root, child, started, sent, services, handlers } = await setup(t)
  const body = await readFile(new URL('../plugins/task-board/skills/spec-swarm/SKILL.md', import.meta.url), 'utf8')
  const [work, review, followup] = [...body.matchAll(/```json\s+([\s\S]*?)```/g)].map(match => JSON.parse(match[1]))
  await root.call(work)
  await root.call(review)
  assert.deepEqual(services.specSwarm.summary(root.id).members.map(member => member.mode), ['worker', 'verifier'])
  assert.equal((await handlers['tools/pre-execute']({ agent: child(1), name: 'write_file' }, assert.fail)).kind, 'deny')
  const result = await root.call(followup, 'spec_swarm_post')
  assert.deepEqual(result.delivered, [work.name])
  assert.deepEqual(sent.map(call => call[1]), [child(0).id])
  assert.equal(started.length, 2)
})

test('DSH refreshes the coordinator hint on the same accepted prompt without changing cached sections',
  { skip: !load }, async t => {
    const { root, contexts } = await setup(t)
    const { Context } = load('@deepseek-ai/cordis')
    const { SystemPrompt, renderPrompt, renderContextSnapshot } = load('@deepseek-ai/dsh-system-prompt')
    const ctx = new Context()
    ctx.provide('sessionProjections', { register: async spec => ({ stateOf: () => spec.init() }) })
    const fiber = ctx.plugin(SystemPrompt, { includeHarnessIdentity: false })
    await fiber.await()
    t.after(() => fiber.dispose())
    const prompt = ctx.systemPrompt
    prompt.section(contexts.section)
    prompt.context(contexts.runtime)
    const input = { session: root.session, agent: root }
    const before = await prompt.assemble(input)
    assert.equal(renderPrompt(before), '')
    assert.equal(renderContextSnapshot(before), '')
    await root.call({ action: 'add', name: 'dev', brief: 'Implement' })
    const active = prompt.refreshContext(before, input)
    assert.match(renderContextSnapshot(active), /@coordinator.*spec-swarm/)
    assert.equal(renderPrompt(await prompt.assemble(input)), '')
    await root.run('stop')
    assert.equal(renderContextSnapshot(prompt.refreshContext(active, input)), '')
  })

test('role exists before activation, shared instructions refresh, notices target only named children', async t => {
  const { root, services, assigned, started, child, contexts, handlers, change, resolve, sent, stopped } = await setup(t)
  const args = { action: 'add', role: 'reviewer', name: 'review', brief: 'Review batch' }
  await root.call(args)
  const review = child(0)
  assert.equal(contexts.policy({ agent: root }), '')
  assert.doesNotMatch(contexts.change(review), /spec-swarm|@coordinator/)
  assert.match(contexts.policy({ agent: review }), /Workers never archive/)
  assert.doesNotMatch(contexts.policy({ agent: review }), /action="effort"|you are @coordinator/)
  assert.deepEqual(assigned[0], [{ role: 'Reviewer', context: 'demo' }])
  assert.deepEqual(resolve(review.id), assigned[0])
  assert.deepEqual(started[0].agentOptions, { provider: 'p', model: 'review', reasoningEffort: 'high' })
  assert.equal(started[0].parent, root)
  assert.equal(started[0].maxDepth, 1)
  assert.equal(started[0].agentPreset, 'standard')
  assert.equal(services.specSwarm.parent(review.id), root.id)
  assert.equal(services.specSwarm.summary(root.id).members[0].state, 'waiting')
  assert.match(contexts.change(review), /first/)
  change.shared_prompt = 'second'
  assert.match(contexts.change(review), /second/)
  assert.equal((await handlers['tools/pre-execute']({ agent: review, name: 'write_file' }, assert.fail)).kind, 'deny')
  await assert.rejects(review.call({ ...args, name: 'nested' }))
  await root.call({ action: 'add', name: 'dev', brief: 'Implement', model: 'p/other@low' })
  assert.equal(started[1].agentOptions.model, 'other')
  const notice = await child(1).call({ message: '@review ready' }, 'spec_swarm_post')
  assert.deepEqual(notice.delivered, ['review'])
  assert.deepEqual(notice.skipped, [])
  assert.equal(sent.length, 1)
  assert.equal(sent[0][1], review.id)
  assert.equal((await root.call({ action: 'status' })).ok, true)
  await root.run('kill review')
  assert.deepEqual(resolve(review.id), [])
  assert.deepEqual(review.tools(), [])
  await root.run('stop')
  assert.deepEqual(stopped, [review.id, child(1).id])
  assert.equal(services.specSwarm.summary(root.id), undefined)
})

test('teams without Role Library handle failed batches and cap without leaking assignments', async t => {
  const { root, other, started, child, stopped, services } = await setup(t, false)
  const args = { action: 'add', name: 'bad', brief: 'work' }
  await assert.rejects(root.call({ ...args, role: 'missing' }), /Unknown Role/)
  await assert.rejects(root.call({ ...args, n: 4 }), /exceeds cap/)
  await assert.rejects(root.call({ ...args, n: 2 }), /capacity/)
  assert.deepEqual(stopped, [started[0].childId])
  assert.deepEqual(services.specSwarm.summary(root.id).members, [])
  assert.deepEqual(child(0).tools(), [])
  assert.equal(other.tools().length, 0)
  await root.call(args)
  assert.equal(started[2].agentOptions.model, 'main')
})

function coordinatorModel(root, ctx, initial) {
  const changes = []
  const state = { pending: null, lastUsed: null }
  const session = { append(type, selection) {
    assert.equal(type, 'model/selection')
    changes.push(selection)
    state.pending = selection
  } }
  root.model = load ? new (load('@deepseek-ai/dsh-agent').AgentModel)(() => state, session, initial)
    : { current: () => state.pending ?? initial, select: value => session.append('model/selection', value) }
  ctx.llm.resolveModelInfo = async (provider, model) => {
    assert.equal(provider, initial.provider)
    assert.equal(model, initial.model)
    return { reasoning: { efforts: [{ id: 'low' }, { id: 'medium' }, { id: 'high' }] } }
  }
  return changes
}
const effort = reasoning_effort => ({ action: 'effort', reasoning_effort, reason: 'Dispatch phase' })

test('coordinator adjusts only its own effort, preserves worker defaults and restores the opening selection after replay', async t => {
  const { root, ctx, other, child, started, events } = await setup(t)
  const initial = { provider: 'p', model: 'main', reasoningEffort: 'high' }
  const changes = coordinatorModel(root, ctx, initial)
  assert.deepEqual((await root.call({ action: 'status' })).reasoning_efforts, ['low', 'medium', 'high'])
  await root.call(effort('low'))
  await root.call(effort('low'))
  assert.equal(changes.length, 1)
  assert.match((await root.run('board')).text, /Dispatch phase/)
  await root.run('title Another title')
  await root.call({ action: 'add', name: 'dev', brief: 'Work' })
  assert.deepEqual(started[0].agentOptions, initial)
  await assert.rejects(child(0).call(effort('high')), /Only the coordinator/)
  await root.call(effort('medium'))
  const spec = createSwarmProjection(z)
  root.session.state = events.filter(e => e.id === root.id).reduce(spec.apply, spec.init())
  assert.equal(root.session.state.coordinator.original.reasoningEffort, 'high')
  assert.equal((await root.run('stop')).kind, 'success')
  assert.deepEqual(changes, [{ ...initial, reasoningEffort: 'low' }, { ...initial, reasoningEffort: 'medium' }, initial])
  assert.equal(root.session.state.coordinator, null)
  assert.deepEqual(other.model.current(), { provider: 'p', model: 'main' })
})

test('kickoff and stop restore implicit adapter defaults without pinning an effort', async t => {
  const { root, ctx, started } = await setup(t)
  const initial = { provider: 'p', model: 'main' }
  coordinatorModel(root, ctx, initial)
  assert.equal((await root.run('Review the API')).kind, 'error')
  await root.call(effort('high'))
  await root.call({ action: 'add', name: 'dev', brief: 'Work' })
  assert.ok(Object.hasOwn(started[0].agentOptions, 'reasoningEffort'))
  assert.equal(started[0].agentOptions.reasoningEffort, undefined)
  await root.run('stop')
  assert.deepEqual(root.model.current(), initial)
})

test('unsupported effort, model overrides and pre-upgrade teams cannot change coordinator selection', async t => {
  const { root, ctx } = await setup(t)
  const changes = coordinatorModel(root, ctx, { provider: 'p', model: 'main' })
  root.session.append(SWARM_EVENTS.config, { enabled: true })
  await assert.rejects(root.call(effort('high')), /baseline/)
  await root.run('stop')
  await assert.rejects(root.call({ ...effort('high'), model: 'p/new' }), /Omit name/)
  await assert.rejects(root.call({ action: 'model', name: 'coordinator', model: 'p/new' }), /root model/)
  await assert.rejects(root.call(effort('unknown')), /Unsupported/)
  ctx.llm.resolveModelInfo = async () => ({})
  await assert.rejects(root.call(effort('high')), /Unsupported/)
  await root.run('stop')
  assert.deepEqual(changes, [])
})

test('manual model and effort changes win, including a selection made during validation', async t => {
  const { root, ctx } = await setup(t)
  const initial = { provider: 'p', model: 'main', reasoningEffort: 'high' }
  coordinatorModel(root, ctx, initial)
  await root.call(effort('low'))
  const manual = { ...initial, reasoningEffort: 'medium' }
  root.model.select(manual)
  await assert.rejects(root.call(effort('high')), /selection changed/)
  await root.run('stop')
  assert.deepEqual(root.model.current(), manual)
  await root.call(effort('high'))
  const replacement = { provider: 'other', model: 'new' }
  ctx.llm.resolveCallConfig = async () => root.model.select(replacement)
  await assert.rejects(root.call(effort('low')), /during validation/)
  await root.run('stop')
  assert.deepEqual(root.model.current(), replacement)
})

test('a late validation cannot change a team that was closed and reopened', async t => {
  const { root, ctx } = await setup(t)
  const changes = coordinatorModel(root, ctx, { provider: 'p', model: 'main' })
  ctx.llm.resolveCallConfig = async () => { await root.run('stop'); root.session.append(SWARM_EVENTS.config, { enabled: true }) }
  await assert.rejects(root.call(effort('low')), /during validation/)
  assert.deepEqual(changes, [])
})

for (const invalidation of ['Change lost', 'Change reassigned', 'unload', 'switch back', 'cancel']) {
  test('an unfinished activation rolls back only its own dispatch on ' + invalidation, async t => {
    const { root, ctx, child, services, events, stopped, unload, resolve, started, change } = await setup(t)
    const controller = new AbortController()
    const gate = hold(ctx.subagents, 'startActivation')
    const add = root.call({ ...dispatch, n: 2, role: 'Reviewer' }, 'spec_swarm', controller.signal)
    await gate.ready
    const id = child(0).id
    if (invalidation === 'Change lost') delete services.specBoard
    if (invalidation === 'Change reassigned') change.change_id = 'other'
    if (invalidation === 'unload') { unload(); await apply(ctx) }
    if (invalidation === 'switch back') { root.choose('standard'); root.choose('spec-manager') }
    if (invalidation === 'cancel') controller.abort()
    const mark = events.length
    gate.release()
    await assert.rejects(add, /changed|no longer|aborted|expired/i)
    assert.deepEqual(events.slice(mark), [])
    assert.equal(started.length, 1)
    assert.deepEqual(stopped, [id])
    assert.deepEqual(resolve(id), [])
    assert.deepEqual(child(0).tools(), [])
  })
}

async function worktreeFixture(t) {
  const repo = await realpath(await mkdtemp(join(tmpdir(), 'swarm worktree ')))
  t.after(() => rm(repo, { recursive: true, force: true, maxRetries: 3 }))
  const git = async (...args) => (await promisify(execFile)('git', [
    '-c', 'user.name=Swarm Test', '-c', 'user.email=swarm@example.invalid',
    '-c', 'commit.gpgSign=false', ...args,
  ], { cwd: repo, windowsHide: true })).stdout.trim()
  await git('init', '-q', '-b', 'main')
  await git('commit', '--allow-empty', '-qm', 'baseline')
  const team = await setup(t)
  team.root.session.header.cwd = repo
  return { ...team, repo, git }
}

test('stale activation releases clean worktrees but keeps edits made before rollback', async t => {
  const { root, ctx, services, started, git } = await worktreeFixture(t)
  const board = services.specBoard
  for (const name of ['clean', 'dirty']) {
    services.specBoard = board
    const gate = hold(ctx.subagents, 'startActivation')
    const add = root.call({ ...dispatch, name, workspace: 'worktree' })
    await gate.ready
    const file = join(started.at(-1).cwd, 'draft.md')
    if (name === 'dirty') await writeFile(file, 'keep this draft')
    delete services.specBoard
    gate.release()
    await assert.rejects(add, /Change binding changed/)
    const listed = await git('worktree', 'list', '--porcelain')
    if (name === 'clean') assert.doesNotMatch(listed, /spec-swarm\/clean/)
    else assert.equal(await readFile(file, 'utf8'), 'keep this draft')
  }
})

test('Worktree land and stop keep unmerged commits until the user explicitly lands them', async t => {
  const { root, started, git, repo } = await worktreeFixture(t)
  await root.call({ ...dispatch, workspace: 'worktree' })
  const { cwd } = started[0]
  await writeFile(join(cwd, 'ready.md'), 'verified')
  await git('-C', cwd, 'add', 'ready.md')
  await git('-C', cwd, 'commit', '-qm', 'worker commit')
  assert.equal((await root.run('kill dev')).kind, 'error')
  assert.equal((await root.run('land dev ff-only')).kind, 'success')
  assert.equal(await readFile(join(repo, 'ready.md'), 'utf8'), 'verified')
  assert.equal((await root.run('stop')).kind, 'success')
  assert.doesNotMatch(await git('worktree', 'list', '--porcelain'), /spec-swarm\/dev/)
})

test('the kill tool can stop its target and reuse the name without reviving previous work', async t => {
  const { root, child, stopped, change, events } = await setup(t)
  await root.call(dispatch)
  const member = child(0)
  change.change_id = 'new-change'
  const before = events.length
  await assert.rejects(member.call({ message: '@coordinator old' }, 'spec_swarm_post'), /Change/)
  assert.equal(events.length, before)
  const result = await root.call({ action: 'kill', name: 'dev' })
  assert.equal(result.ok, true)
  assert.deepEqual(stopped, [member.id])
  await root.call(dispatch)
  assert.equal(root.session.state.members.dev.sessionId, child(1).id)
  assert.equal(root.session.state.members.dev.changeId, 'new-change')
})

test('a late model resolution cannot update a new worker with the same name', async t => {
  const { root, ctx, child, events } = await setup(t)
  await root.call(dispatch)
  const gate = hold(ctx.llm, 'resolveCallConfig')
  const old = root.call({ action: 'model', name: 'dev', model: 'p/expired' })
  await gate.ready
  assert.equal((await root.run('kill dev')).kind, 'success')
  await root.call(dispatch)
  const mark = events.length
  gate.release()
  await assert.rejects(old, /changed|no longer|expired/i)
  assert.equal(root.session.state.members.dev.sessionId, child(1).id)
  assert.equal(root.session.state.members.dev.model.model, 'main')
  assert.equal(events.length, mark)
})

test('a late message after stop cannot wake a replacement or continue its delivery list', async t => {
  const { root, ctx, sent, events } = await setup(t)
  await root.call({ ...dispatch, n: 2 })
  const gate = hold(ctx.subagents, 'sendMessage')
  const old = root.call({ message: '@dev-1 @dev-2 check' }, 'spec_swarm_post')
  await gate.ready
  assert.equal((await root.run('stop')).kind, 'success')
  await root.call({ ...dispatch, n: 2 })
  const mark = events.length
  gate.release()
  await assert.rejects(old, /changed|no longer|expired/i)
  assert.equal(sent.length, 1)
  assert.equal(root.session.state.members['dev-1'].state, 'waiting')
  assert.equal(events.length, mark)
})

test('a finished delivery is not resent or marked working after a fast reply', async t => {
  const { root, child, ctx, handlers, sent } = await setup(t)
  await root.call(dispatch)
  const gate = hold(ctx.subagents, 'sendMessage')
  const delivery = root.call({ message: '@dev check' }, 'spec_swarm_post')
  await gate.ready
  const worker = child(0)
  for (const type of ['turn/start', 'turn/end']) {
    handlers['session/event'](worker.session, { type, data: {} })
    await Promise.resolve()
  }
  worker.model = { current: () => null, select() { throw Error('Agent no longer available') } }
  gate.release()
  const result = await delivery
  assert.equal(sent.length, 1)
  assert.deepEqual(result.delivered, ['dev'])
  assert.deepEqual(result.skipped, [])
  assert.equal(root.session.state.members.dev.state, 'waiting')
})

test('a delayed model validation does not overwrite a newer selection on the same worker', async t => {
  const { root, ctx, child } = await setup(t)
  await root.call(dispatch)
  const changes = []
  child(0).model.select = route => changes.push(route.model)
  const validate = ctx.llm.resolveCallConfig
  const gate = hold(ctx.llm, 'resolveCallConfig')
  const old = root.call({ action: 'model', name: 'dev', model: 'p/outdated' })
  await gate.ready
  ctx.llm.resolveCallConfig = validate
  await root.call({ action: 'model', name: 'dev', model: 'p/latest' })
  gate.release()
  await assert.rejects(old, /model changed/)
  assert.deepEqual(changes, ['latest'])
  assert.equal(root.session.state.members.dev.model.model, 'latest')
})

test('only the ongoing Change can apply a delayed coordinator effort change', async t => {
  const { root, ctx, change } = await setup(t)
  const changes = coordinatorModel(root, ctx, { provider: 'p', model: 'main' })
  const gate = hold(ctx.llm, 'resolveCallConfig')
  const old = root.call(effort('high'))
  await gate.ready
  change.change_id = 'other'
  gate.release()
  await assert.rejects(old, /changed|no longer|expired/i)
  assert.deepEqual(changes, [])
})

test('event replay retains business roles and bounds history', () => {
  const projection = createSwarmProjection(z)
  let state = projection.init()
  assert.equal(state.enabled, false)
  const append = (type, data) => { state = projection.apply(state, { type, data }) }
  append(SWARM_EVENTS.config, { enabled: true })
  append(SWARM_EVENTS.member, { name: 'dev', roleName: 'Developer', changeId: 'demo' })
  append(SWARM_EVENTS.member, { name: 'dev', state: 'waiting' })
  for (let i = 0; i < 130; i++) append(SWARM_EVENTS.post, { body: 'note ' + i, from: 'dev' })
  assert.equal(state.members.dev.changeId, 'demo')
  assert.equal(state.members.dev.roleName, 'Developer')
  assert.equal(state.posts.length, 120)
  assert.equal(state.totalPosts, 130)
  for (const name of ['coordinator', '../other', 'all']) assert.throws(() => validateWorkerName(name))
})

test('dock stays hidden until enabled, opens scoped panel and renders board, roster and graph', async () => {
  const code = await readFile(new URL('../plugins/task-board/client.js', import.meta.url), 'utf8')
  const slots = {}, opened = [], calls = []
  let entry, tab = 'board'
  const window = { __ModuleLoader__: { load: module => { entry = module } } }
  new Function('window', code)(window)
  assert.equal(entry.id, '@local/task-board')
  const plugin = entry.factory(() => ({})).__test.specSwarmClient(() => ({
    createElement(type, props, ...children) {
      if (typeof type === 'function') return type(props)
      return { type, props, children }
    },
    useRef: current => ({ current }), useEffect() {}, useSyncExternalStore: (_, read) => read(),
    useState: init => init === 'board' ? [tab, next => { tab = next }]
      : [typeof init === 'function' ? init() : init, () => {}],
  }))
  const ctx = {
    slots: { inject: (_, fn) => fn(), register(spec, fn) { slots[spec.name] = fn } },
    remote: { commands: { async execute(...args) { calls.push(args) } } },
    sidebarRight: { openTabIn: (...args) => opened.push(args) },
    sidebarRightTabs: { register() {} },
    inject: (_, fn) => fn(ctx), effect: fn => fn(), locale: { register() {} },
  }
  plugin.apply(ctx)
  const props = { sessionId: 'p', t: key => key, useProjection: () => undefined }
  const dock = slots['conversation.input.dock']
  const panel = slots['sidebar.right.pane.tab']
  assert.equal(dock(props), null)
  assert.ok(slots['sidebar.right.pane.tab.title'](props)[0].children[0].props.d.startsWith('M'))
  props.useProjection = key => {
    assert.equal(key, 'specSwarmV2')
    return { enabled: true, presetActive: true, teamEpoch: 0, title: 'Demo', totalPosts: 1,
      members: { dev: { name: 'dev', parent: 'coordinator', roleName: 'Developer', state: 'working' } },
      posts: [{ id: 'post', from: 'dev', to: ['coordinator'], body: 'report', kind: 'post', ts: 42 }] }
  }
  function nodes(tree) {
    if (!tree || typeof tree !== 'object') return []
    return Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.children)]
  }
  const buttons = nodes(dock(props)).filter(node => node.type === 'button')
  assert.equal(buttons[1].props.type, 'button')
  assert.equal(buttons[1].children[0].type, 'svg')
  assert.equal(buttons[1].children[1], 'turnOff')
  const busyStop = nodes(dock({ ...props, useSession: fn => fn({ running: true }) }))
    .find(node => node.props?.['aria-label'] === 'turnOff')
  assert.equal(busyStop.props.disabled, true)
  busyStop.props.onClick()
  assert.equal(calls.length, 0)
  buttons[0].props.onClick()
  assert.deepEqual(opened, [['p', 'spec-swarm']])
  const board = panel(props)
  assert.match(JSON.stringify(board), /report/)
  for (const key of ['members', 'graph']) {
    nodes(board).find(node => node.props?.key === key).props.onClick()
    assert.equal(tab, key)
    assert.match(JSON.stringify(panel(props)), key === 'members' ? /Developer/ : /spec-swarm-graph-stage/)
  }
  await buttons[1].props.onClick()
  assert.deepEqual(calls, [['p', '/spec-swarm stop', []]])
})

test('dock drops late command errors and closes only the inactive preset panel', async () => {
  const code = await readFile(new URL('../plugins/task-board/client.js', import.meta.url), 'utf8')
  let entry, closed = 0
  const slots = {}, effects = [], pending = deferred()
  new Function('window', code)({ __ModuleLoader__: { load: spec => { entry = spec } } })
  const plugin = entry.factory(() => ({})).__test.specSwarmClient(() => ({
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore: (_, read) => read(),
    useState: x => [typeof x === 'function' ? x() : x, () => {}],
    useEffect: fn => effects.push(fn), useRef: current => ({ current }),
  }))
  const ctx = {
    slots: { inject: (_, fn) => fn(), register(spec, fn) { slots[spec.name] = fn } },
    remote: { commands: { execute: () => pending.promise } },
    sidebarRightTabs: { register() {} }, inject: (_, fn) => fn(ctx),
    effect: fn => fn(), locale: { register() {} },
  }
  plugin.apply(ctx)
  const dock = slots['conversation.input.dock'], panel = slots['sidebar.right.pane.tab']
  let state = { enabled: true, presetActive: true, teamEpoch: 0 }
  const props = { sessionId: 'demo', t: k => k, useProjection: () => state,
    useTabInfo: () => ({ tab: { actions: { close() { closed++ } } } }) }
  function render(slot) {
    const tree = slot(props)
    for (const run of effects.splice(0)) run()
    return tree
  }
  const stop = tree => tree?.props?.['aria-label'] === 'turnOff' ? tree
    : tree?.children?.map(stop).find(Boolean)
  const command = stop(render(dock)).props.onClick()
  assert.equal(stop(render(dock)).props.disabled, true)
  state = undefined
  render(panel)
  assert.equal(closed, 0)
  state = { enabled: false, presetActive: false, teamEpoch: 1 }
  assert.equal(render(dock), null)
  assert.equal(render(panel), null)
  assert.equal(closed, 1)
  state = { enabled: true, presetActive: true, teamEpoch: 1 }
  pending.resolve({ ok: false, error: { message: 'stale error' } })
  await command
  assert.doesNotMatch(JSON.stringify(render(dock)), /stale error/)
  assert.equal(stop(render(dock)).props.disabled, false)
  await stop(render(dock)).props.onClick()
  assert.match(JSON.stringify(render(dock)), /stale error/)
})

test('no dispatch without a bound Change and no stale team messages after archive', async t => {
  const { root, services, started, events, contexts, child } = await setup(t)
  const board = services.specBoard
  const args = { action: 'add', name: 'dev', brief: 'Implement' }
  delete services.specBoard
  await assert.rejects(root.call(args), /spec_bind/)
  await assert.rejects(root.call(effort('low')), /spec_bind/)
  assert.equal(events.length, 0)
  services.specBoard = board
  await root.call(args)
  assert.equal(started.length, 1)
  delete services.specBoard
  assert.equal(contexts.change(root), '')
  assert.match(contexts.change(child(0)), /unavailable or reassigned/)
  await assert.rejects(root.call({ message: '@dev hello' }, 'spec_swarm_post'), /Change/)
  assert.equal((await root.run('stop')).kind, 'success')
})

test('workers choose their own delegation within live DSH depth and the shared team budget', async t => {
  const { root, ctx, services, child, started, sent, change, resolve, contexts, stopped } = await setup(t)
  const add = name => ({ action: 'add', name, brief: 'Work on ' + name })
  ctx.subagents.resolveMaxDepth = () => 0
  await assert.rejects(root.call(add('dev')), /maxDepth 0/)
  assert.equal(started.length, 0)
  ctx.subagents.resolveMaxDepth = () => 1
  await root.call(add('dev'))
  const dev = child(0)
  await assert.rejects(dev.call(add('helper')), /maxDepth 1/)
  ctx.subagents.resolveMaxDepth = () => 3
  assert.match((await root.run('status')).text, /maxDepth: 3/)
  await dev.call(add('helper'))
  const helper = child(1)
  assert.equal(started[1].parent, dev)
  assert.equal(started[1].maxDepth, 3)
  assert.equal(services.specSwarm.parent(helper.id), root.id)
  assert.equal((await helper.call({ action: 'status' })).depth, 2)
  await helper.call({ ...add('review'), role: 'Reviewer' })
  const review = child(2)
  assert.equal(started[2].parent, helper)
  assert.equal(services.specSwarm.summary(root.id).members.find(m => m.name === 'review').parent, 'helper')
  assert.deepEqual(resolve(review.id), [{ role: 'Reviewer', context: 'demo' }])
  change.shared_prompt = 'Updated shared instructions'
  assert.match(contexts.change(review), /Updated shared instructions/)
  await review.call({ message: '@helper verified' }, 'spec_swarm_post')
  assert.equal(sent[0][1], helper.id)
  await assert.rejects(review.call(add('extra')), /Read-only/)
  await assert.rejects(dev.call(add('extra')), /exceeds cap/)
  await assert.rejects(root.call({ action: 'kill', name: 'dev' }), /child workers/)
  assert.equal((await root.run('stop')).kind, 'success')
  assert.deepEqual(stopped, [review.id, helper.id, dev.id])
  assert.deepEqual(resolve(review.id), [])
  assert.equal(services.specSwarm.summary(root.id), undefined)
})

test('nested activation keeps the root context before DSH assigns a runtime owner', async t => {
  const { ctx, root, child, services, stopped } = await setup(t)
  ctx.subagents.resolveMaxDepth = () => 4
  await root.call({ action: 'add', name: 'dev', brief: 'Work' })
  await child(0).call({ action: 'add', name: 'helper', brief: 'Check tests' })
  ctx.subagents.rootOf = () => { throw new Error('activation not materialized') }
  assert.equal(services.specSwarm.parent(child(1).id), root.id)
  assert.equal((await child(1).call({ action: 'status' })).depth, 2)
  assert.equal((await root.run('kill all')).kind, 'success')
  assert.deepEqual(stopped, [child(1).id, child(0).id])
})
