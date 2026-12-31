import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import { install, modes } from '../plugins/permission-preferences/preferences.js'

function fixture(settings = { mode: 'auto' }) {
  const warnings = []
  const presets = {
    defaultPreset: 'workspace-write',
    names: [...modes],
    current: session => session.mode,
    set(session, name) { session.mode = name },
  }
  const listeners = {}
  const editor = { async edit(entry, change) { Object.assign(settings, change({ ...settings })) } }
  install({
    permissionPresets: presets,
    get: name => name === 'configEditor' ? editor : undefined,
    fiber: { entry: {} },
    logger: { warn: message => warnings.push(message) },
    on(name, listener) { listeners[name] = listener },
  }, {
    mode: { get: () => settings.mode },
    last: { get: () => settings.last },
  })
  function start({ source = 'startup', header, signal, ...fields } = {}) {
    const session = { firstLiveSeq: 0, mode: presets.defaultPreset, header: { isSeeded: false, ...header }, ...fields }
    assert.equal(listeners['agent/created']({ agent: { session }, source, signal }), undefined)
    return session.mode
  }
  const event = listeners['session/event']
  function choose(mode, { kind = 'success', header = {}, source = 'user', current = mode } = {}) {
    const session = { mode: current, header }
    event(session, { type: 'command/run', data: { commandId: 'id', name: 'permission', args: mode, source: { kind: source } } })
    return event(session, { type: 'command/done', data: { commandId: 'id', kind } })
  }
  return { start, presets, warnings, choose, event, editor }
}

test('all fixed presets follow live settings and manual changes stay local', async () => {
  const settings = { mode: 'auto' }
  const { start, choose } = fixture(settings)
  for (const mode of modes) {
    settings.mode = mode
    await choose('read-only')
    assert.equal(start(), mode)
    assert.equal(settings.last, undefined)
  }
})

test('remember only accepts successful user choices and survives a plugin restart', async () => {
  const settings = { mode: 'remember' }
  const { start, choose, event } = fixture(settings)
  assert.equal(start(), 'auto')
  await choose('read-only')
  assert.equal(start(), 'read-only')
  await choose('danger-full-access', { kind: 'error' })
  await choose('workspace-write', { current: 'read-only' })
  await choose('danger-full-access', { header: { origin: 'subagent' } })
  await choose('danger-full-access', { source: 'system' })
  await choose('custom')
  event({ header: {} }, { type: 'permission/preset', data: { preset: 'danger-full-access' } })
  assert.equal(fixture({ ...settings }).start(), 'read-only')
  await choose('danger-full-access')
  assert.equal(fixture({ ...settings }).start(), 'danger-full-access')
  settings.mode = 'auto'
  assert.equal(start(), 'auto')
})

test('a rejected preference write restores the saved value and can be retried', async () => {
  const settings = { mode: 'remember', last: 'read-only' }
  const { start, choose, editor, warnings } = fixture(settings)
  const edit = editor.edit
  editor.edit = async () => { throw new Error('read-only') }
  await choose('danger-full-access')
  assert.equal(start(), 'read-only')
  assert.equal(warnings.length, 1)
  editor.edit = edit
  await choose('danger-full-access')
  assert.equal(start(), 'danger-full-access')
})

test('new sessions follow the latest choice while the editor serializes writes', async () => {
  const settings = { mode: 'remember' }
  const { start, choose, editor } = fixture(settings)
  const writes = []
  editor.edit = (_, change) => new Promise(resolve => writes.push(() => {
    Object.assign(settings, change(settings))
    resolve()
  }))
  const a = choose('danger-full-access')
  const b = choose('read-only')
  assert.equal(start(), 'read-only')
  writes.shift()()
  await a
  assert.equal(start(), 'read-only')
  writes.shift()()
  await b
  assert.equal(settings.last, 'read-only')
})

test('only new ordinary sessions switch, leaving configured and session overrides intact', () => {
  const { start, presets } = fixture()
  assert.equal(start(), 'auto')
  assert.equal(presets.defaultPreset, 'workspace-write')
  for (const source of ['resume', 'clear', 'compact']) assert.equal(start({ source }), 'workspace-write')
  for (const header of [
    { isSeeded: true }, { origin: 'subagent' }, { origin: 'side' }, { origin: 'rewind' },
    { parentSession: 'parent' }, { delegationDepth: 1 },
  ]) assert.equal(start({ header }), 'workspace-write')
  assert.equal(start({ firstLiveSeq: 4 }), 'workspace-write')
  assert.equal(start({ signal: AbortSignal.abort() }), 'workspace-write')
  for (const mode of ['read-only', 'custom', 'danger-full-access']) assert.equal(start({ mode }), mode)
})

test('availability is checked for each creation and failed switches are never silently accepted', () => {
  const { start, presets, warnings } = fixture()
  presets.names = ['workspace-write']
  assert.equal(start(), 'workspace-write')
  assert.equal(warnings.length, 1)
  presets.names.push('auto')
  assert.equal(start(), 'auto')
  presets.set = () => { throw new Error('admission rejected') }
  assert.throws(() => start(), /admission rejected/)
})

test('installed DSH pins its default, admits Auto before input, and restores a manual change',
  { skip: !process.env.DSH_INSTALL_DIR }, async () => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    const { Context, Service } = require('@deepseek-ai/cordis')
    const { PermissionPresetService } = require('@deepseek-ai/dsh-permission-presets')
    const { ArraySessionData } = require('@deepseek-ai/dsh-session-data')
    const { Session, SessionStore } = require('@deepseek-ai/dsh-session-store')
    const { CommandRuntime } = require('@deepseek-ai/dsh-commands')
    const review = require('@deepseek-ai/dsh-experimental-auto-review')
    const ctx = new Context()
    const sessions = new SessionStore(ctx)
    const commands = new CommandRuntime(ctx)
    const log = { header: { id: 'test', isSeeded: false }, inheritedEventCount: 0, events: [] }
    const data = new ArraySessionData(log)
    let projection
    const stateOf = () => log.events.reduce(projection.apply, projection.init())
    ctx.provide('sessionProjections', { async register(unit) { projection = unit; return { stateOf } } })
    ctx.provide('shell', { sandboxMode: 'workspace-write' })
    ctx.provide('agents', { list: () => [] })
    ctx.provide('approval', { config: { policy: 'ask' } })
    const presets = new PermissionPresetService(ctx, {
      presets: {
        'workspace-write': { sandbox: 'workspace-write', approval: 'ask' },
        'danger-full-access': { sandbox: 'danger-full-access', approval: 'never' },
      },
      defaultPreset: { get: () => 'workspace-write' },
    })
    await presets[Service.init]()
    review.apply(ctx)
    const { Config, apply } = await import('../plugins/permission-preferences/index.js')
    assert.equal(Config({}).mode.get(), 'auto')
    for (const mode of [...modes, 'remember']) assert.equal(Config({ mode }).mode.get(), mode)
    assert.throws(() => Config({ mode: 'unknown' }))
    const settings = { mode: 'remember' }
    const editor = { async edit(entry, change) { Object.assign(settings, change(settings)) } }
    apply({
      on: ctx.on.bind(ctx), permissionPresets: presets, logger: ctx.logger,
      fiber: { entry: {} }, get: name => name === 'configEditor' ? editor : undefined,
    }, Config(settings))
    const session = Session.fromData(data, { mode: 'create' })
    const detach = sessions.enter(session)
    sessions.announce(session)
    await ctx.serial('agent/created', { agent: { session }, source: 'startup' })
    assert.equal(presets.current(session), 'auto')
    assert.equal(stateOf().sandbox, 'danger-full-access')
    assert.equal(stateOf().approval, 'ask')
    assert.equal(presets.defaultPreset, 'workspace-write')

    assert.equal(settings.last, undefined)
    const result = await commands.execute({ session, ctx }, '/permission workspace-write', [], new AbortController().signal)
    assert.equal(result?.result.kind, 'success')
    assert.equal(settings.last, 'workspace-write')
    detach()
    const restored = Session.fromData(new ArraySessionData(log), { mode: 'restore' })
    await ctx.serial('agent/created', { agent: { session: restored }, source: 'resume' })
    assert.equal(presets.current(restored), 'workspace-write')
  })

test('both menus submit a changed choice directly but ignore locked, unchanged or missing choices', () => {
  const source = readFileSync(new URL('../plugins/permission-preferences/client.js', import.meta.url), 'utf8')
  const start = source.indexOf('function selectMode(')
  const end = source.indexOf('function Picker(', start)
  assert.ok(start >= 0 && end > start)
  const select = runInNewContext(source.slice(start, end) + ';selectMode')
  const calls = []
  const options = [...modes, 'remember'].map(value => ({ value }))
  const props = { value: 'read-only', options, onSelect: value => calls.push(value) }
  for (const choice of ['auto', 'danger-full-access', 'remember', 'workspace-write']) select(choice, props)
  select('danger-full-access', { ...props, disabled: true })
  select('read-only', props)
  select('custom', props)
  assert.deepEqual(calls, ['auto', 'danger-full-access', 'remember', 'workspace-write'])
})

test('installed SlotCore replaces both menus, targets the right session and restores both on disposal',
  { skip: !process.env.DSH_INSTALL_DIR }, async () => {
    const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
    function load(file) {
      let module
      runInNewContext(readFileSync(file, 'utf8'), { queueMicrotask, window: { __ModuleLoader__: { load(value) { module = value } } } })
      return module
    }
    const { SlotCore } = load(require.resolve('@deepseek-ai/dsh-client-ui-slots/client')).factory(require)
    const slots = new SlotCore()
    const name = 'settings.general.group.display.item'
    const composer = 'conversation.input.permission'
    slots.register({ name: 'root', children: {
      [name]: { kind: 'list', scope: 'root' }, [composer]: { kind: 'single', scope: 'session' },
    } }, () => {})
    const original = () => {}
    slots.register({ name, id: 'permission', order: 0 }, original)
    slots.register({ name: composer }, original)
    const bundle = new URL('../plugins/permission-preferences/', import.meta.url)
    const client = load(new URL('client.js', bundle))
    const pkg = JSON.parse(readFileSync(new URL('package.json', bundle)))
    const [{ insert: [row] }] = require('yaml').parse(readFileSync(new URL(pkg.dsh.bundle.patch, bundle), 'utf8'))
    assert.equal(client.id, pkg.name)
    assert.equal(row.name, pkg.name)
    const off = []
    const calls = []
    let refresh, reconnect
    let values = [...modes]
    client.factory(() => ({})).apply({
      effect(register) { off.push(register()) },
      connection: { generation: { subscribe(fn) { reconnect = fn; return () => { reconnect = null } } } },
      remote: {
        $on(event, fn) {
          assert.equal(event, 'permission-presets/catalog-changed')
          refresh = fn
          return () => { refresh = null }
        },
        permissionPresets: { catalog: async () => ({ ok: true, value: { options: values.map(value => ({ value })) } }) },
        commands: { async execute(id, line, attachments) {
          assert.equal(attachments.length, 0)
          calls.push([id, line])
          return { ok: true, value: { result: { kind: id === 'failed' ? 'error' : 'success' } } }
        } },
      },
      configForms: {
        get(id) { assert.equal(id, row.id); return {} },
        whileServed([id], register) { assert.equal(id, row.id); return register() },
      },
      slots: { inject(_, register) {
        const dispose = register()
        off.push(dispose)
        return () => {}
      }, register: slots.register.bind(slots) },
      locale: { register(ns, { en, zh }) {
        assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
        for (const value of [...modes, 'remember']) assert.ok(en[value] && zh[value])
        return () => {}
      } },
    })
    assert.equal(slots.entriesOfSlot(name).length, 1)
    assert.notEqual(slots.entriesOfSlot(name)[0].component, original)
    assert.equal(slots.entriesOfSlot(composer).length, 1)
    const entry = slots.entriesOfSlot(composer)[0]
    assert.notEqual(entry.component, original)
    await refresh()
    assert.equal(await entry.inject('a').selectPermission('auto'), true)
    assert.equal(await entry.inject('b').selectPermission('danger-full-access'), true)
    assert.equal(await entry.inject('failed').selectPermission('auto'), false)
    assert.equal(await entry.inject('a').selectPermission('remember'), false)
    values = ['read-only']
    await refresh()
    assert.equal(await entry.inject('a').selectPermission('auto'), false)
    assert.deepEqual(calls, [
      ['a', '/permission auto'], ['b', '/permission danger-full-access'], ['failed', '/permission auto'],
    ])
    for (const dispose of off.reverse()) dispose()
    assert.equal(refresh, null)
    assert.equal(reconnect, null)
    assert.equal(slots.entriesOfSlot(name).length, 1)
    assert.equal(slots.entriesOfSlot(name)[0].component, original)
    assert.equal(slots.entriesOfSlot(composer)[0].component, original)
  })
