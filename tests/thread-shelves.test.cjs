#!/usr/bin/env node
// Offline checks for plugins/thread-shelves/client.js.
//
//   node tests/thread-shelves.test.cjs [client.js]
//
// 1. Loads the bundle through a stub `window.__ModuleLoader__` with a stub
//    React, proving the module scope still evaluates and that `apply()`
//    registers exactly one `sidebar.workspaces` slot (priority -1000) without
//    resolving services eagerly or touching localStorage at load time.
// 2. Checks the native menu, lifecycle, v1 migration and committed sidebar transitions.
const fs = require('node:fs')
const path = require('node:path')

const repoRoot = path.resolve(__dirname, '..')
const file = path.resolve(repoRoot, process.argv[2] || 'plugins/thread-shelves/client.js')
const source = fs.readFileSync(file, 'utf8')

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) {
    failures += 1
    console.error('FAIL ' + name)
    console.error('  expected: ' + JSON.stringify(expected))
    console.error('  actual:   ' + JSON.stringify(actual))
    return
  }
  console.log('ok   ' + name)
}

/* ---- 1. bundle load ---------------------------------------------------- */

const store = new Map()
const styles = new Set()
const doc = {
  head: { appendChild(node) { styles.add(node) } },
  addEventListener() {},
  removeEventListener() {},
  hidden: false,
  visibilityState: 'visible',
  body: { appendChild() {}, removeChild() {} },
  documentElement: { style: {} },
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() { styles.delete(this) }, classList: { add() {}, remove() {} } }),
  querySelector: () => null,
  querySelectorAll: () => [],
}
const win = {
  localStorage: {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  },
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  document: doc,
  navigator: { userAgent: 'thread-shelves-test' },
  innerWidth: 1280,
  innerHeight: 800,
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
}
const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  Fragment: Symbol('Fragment'),
  memo: (component) => component,
  forwardRef: (render) => render,
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
  useEffect() {},
  useLayoutEffect() {},
  useRef: (init) => ({ current: init }),
  useId: () => 'test',
  createContext: () => ({ Provider: ({ children }) => children, Consumer: () => null }),
  useContext: () => ({}),
  useSyncExternalStore: (_subscribe, read) => read(),
}
globalThis.window = win
globalThis.document = doc
globalThis.navigator = win.navigator
globalThis.localStorage = win.localStorage
globalThis.requestAnimationFrame = win.requestAnimationFrame
globalThis.cancelAnimationFrame = win.cancelAnimationFrame

let definition = null
win.__ModuleLoader__ = {
  load(entry) {
    if (definition !== null) throw new Error('module registered twice')
    definition = entry
  },
}
new Function('window', 'document', 'navigator', 'localStorage', 'requestAnimationFrame', 'cancelAnimationFrame', source)(
  win, doc, win.navigator, win.localStorage, win.requestAnimationFrame, win.cancelAnimationFrame,
)
if (definition === null) throw new Error('bundle never called __ModuleLoader__.load')
check('module id', definition.id, '@local/thread-shelves')
const mod = definition.factory((name) => {
  if (name === 'react') return React
  throw new Error('unexpected require: ' + name)
})
check('inject list', mod.inject, ['slots', 'locale', 'sessions', 'workspaces', 'uiWorkspace', 'uiSession', 'uiSession.sessionStatus'])
check('no storage write at load', [...store.keys()], [])

const registrations = []
const disposers = []
const dictionaries = {}
const ctx = {
  provide(name, api) { this[name] = api },
  effect(run) {
    const dispose = run()
    if (typeof dispose === 'function') disposers.push(dispose)
    return () => { if (typeof dispose === 'function') dispose() }
  },
  locale: {
    register(name, messages) { if (name === 'threadShelves') Object.assign(dictionaries, messages) },
    bind: () => (key) => key,
  },
  slots: {
    subscribe() { return () => {} },
    inject(_name, produce) { return produce() },
    register(options, component) {
      registrations.push({ options, component })
      return { dispose() {} }
    },
  },
  get(name) {
    throw new Error('apply resolved a service eagerly: ' + name)
  },
}
const disposePlugin = mod.apply(ctx)
if (typeof disposePlugin === 'function') disposePlugin()
check('one slot registration', registrations.length, 1)
check('slot name', registrations[0].options.name, 'sidebar.workspaces')
check('slot priority', registrations[0].options.priority, -1000)
check('slot locale', registrations[0].options.locale, 'threadShelves')
check('inline metadata is a shared ordered list', registrations[0].options.children['threadShelves.sessionMeta'],
  { kind: 'list', scope: 'root', inline: true })
check('component type', typeof registrations[0].component, 'function')
check('no storage write after apply', [...store.keys()], [])
check('styles: installed once for the plugin lifetime', styles.size, 1)
// The host returns focus to the row after Mark unread. Only its buttons
// should replace the status on keyboard focus, including on compact rows.
const rowCss = [...styles][0].textContent
check('menu: restored row focus cannot hide completion', /\.ts-row[^{}]*:focus-within/.test(rowCss), false)
check('menu: pointer and keyboard can still reveal actions',
  rowCss.includes('.ts-row:is(:hover, :has(button:focus-visible)) .ts-actions'), true)
check('menu: inactive buttons stay tabbable without intercepting clicks',
  /\.ts-actions\s*\{[^}]*display: inline-flex;[^}]*opacity: 0;[^}]*pointer-events: none;/.test(rowCss), true)
check('workspace: the add button grows into unused footer space',
  /\.ts-ws-add\s*\{[^}]*flex:\s*1\b/.test(rowCss), true)

/* ---- 2. native Session context-menu wiring --------------------------- */

// The rows must reuse the Host's structured Session menu, not render a
// second menu of their own. React is a lightweight stub here, so rendering
// returns the element tree; inspect the props getTriggerProps binds.
const menuCalls = []
const menuDispatch = function onContextMenu() {}
const menuKeyDispatch = function onKeyDown() {}
const menuBindings = {
  getTriggerProps(target, handlers = {}) {
    menuCalls.push({ target, handlers })
    return {
      ...handlers,
      tabIndex: handlers.tabIndex ?? 0,
      onContextMenu: menuDispatch,
      onKeyDown: (event) => {
        handlers.onKeyDown?.(event)
        menuKeyDispatch(event)
      },
    }
  },
}
const now = Date.now()
const workspacePath = path.resolve(__dirname, 'fixtures', 'work')
const sessionList = {
  phase: 'ready',
  ids: ['session-one', 'session-draft', 'session-two'],
  byId: {
    'session-one': {
      origin: 'main', blank: false, updatedAt: now - 1000,
      displayTitle: 'First thread', cwd: workspacePath,
    },
    'session-draft': {
      origin: 'main', blank: true, updatedAt: now,
      displayTitle: '', cwd: workspacePath, retainedBy: { mainView: 1 },
    },
    'session-two': {
      origin: 'main', blank: false, updatedAt: now - 2000,
      displayTitle: '', cwd: workspacePath,
    },
  },
}
const workspaceState = {
  phase: 'ready',
  items: [{
    workspaceId: 'workspace-one', displayTitle: 'Work', path: workspacePath,
    sessionIds: ['session-one', 'session-draft', 'session-two'],
  }],
  archivedSessionIds: [],
  pinnedSessionIds: [],
}
const opened = []
const metadata = []
const tree = registrations[0].component({
  renderSlot(name, props) {
    metadata.push([name, props])
    return props.sessionId === 'session-one' ? React.createElement('span', { title: 'Change' }) : null
  },
  useSessions: (selector) => selector(sessionList),
  useSessionStatus: (selector) => selector(new Map()),
  useWorkspaces: (selector) => selector(workspaceState),
  useContextMenu: () => menuBindings,
  open: (sessionId) => { opened.push(sessionId) },
  wide: true,
  t: (key) => key,
})
function elements(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) elements(child, predicate, found)
  } else if (node !== null && typeof node === 'object') {
    if (predicate(node)) found.push(node)
    if (Array.isArray(node.children)) elements(node.children, predicate, found)
  }
  return found
}
const rows = elements(tree, (node) => node.props && node.props.className === 'ts-row')
check('styles: reopening the rail does not mount an inline stylesheet', elements(tree, node => node.type === 'style').length, 0)
const rowOf = (id) => rows.find((node) => node.props['data-id'] === id)
check('metadata: only real sessions, minimal public props', metadata.sort((a, b) => a[1].sessionId.localeCompare(b[1].sessionId)),
  ['session-one', 'session-two'].map(sessionId =>
  ['threadShelves.sessionMeta', { sessionId, workspaceId: 'workspace-one', shelf: 'working', selected: false, compact: false }]))
const openButton = elements(rowOf('session-one'), node => node.props?.className === 'ts-open')[0]
for (const id of ['session-one', 'session-two']) {
  const [button] = elements(rowOf(id), node => node.props?.className === 'ts-open')
  const [body] = button.children
  check('layout: no leading column for ' + id, button.children.map(child => child.props.className), ['ts-body'])
  check('layout: full width lines for ' + id, body.children.map(child => child.props.className),
    ['ts-line-top', 'ts-title-row', 'ts-session-meta'])
  check('layout: workspace glyph only on the first line for ' + id, body.children[0].children[0].props.className, 'ts-ws-mark')
}
check('metadata: inside the existing button with the title', elements(openButton, node => node.props?.title === 'Change').length, 1)
check('menu: all shelf rows render', rows.map((node) => node.props['data-id']).sort(),
  ['session-draft', 'session-one', 'session-two'])
check('menu: only named Sessions bind a target',
  menuCalls.map((call) => call.target.value.sessionId).sort(), ['session-one', 'session-two'])
const firstMenuCall = menuCalls.find((call) => call.target.value.sessionId === 'session-one')
check('menu: target carries the captured Session id and raw title', firstMenuCall.target,
  { kind: 'session', value: { sessionId: 'session-one', displayTitle: 'First thread' } })
check('menu: row supplies its existing focus stop and key handler', {
  tabIndex: firstMenuCall.handlers.tabIndex,
  hasKeyHandler: typeof firstMenuCall.handlers.onKeyDown === 'function',
}, { tabIndex: -1, hasKeyHandler: true })
check('menu: unnamed Session targets carry an empty string',
  menuCalls.find((call) => call.target.value.sessionId === 'session-two').target.value.displayTitle, '')
check('menu: row root uses the returned context-menu handler',
  rowOf('session-one').props.onContextMenu === menuDispatch, true)
check('menu: row root is programmatically focusable without a duplicate tab stop',
  rowOf('session-one').props.tabIndex, -1)
check('menu: blank draft keeps its native right click',
  rowOf('session-draft').props.onContextMenu === undefined, true)
check('menu: Enter on the focused row still opens the Session', (() => {
  let prevented = false
  const row = {}
  firstMenuCall.handlers.onKeyDown({
    target: row, currentTarget: row, key: 'Enter', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false,
    preventDefault() { prevented = true },
  })
  return { opened, prevented }
})(), { opened: ['session-one'], prevented: true })

const { sessionMenuTarget } = mod.__test
check('menu: pure target helper matches the rendered target',
  sessionMenuTarget({ id: 'session-one', blank: false, summary: { displayTitle: 'First thread' } }),
  { kind: 'session', value: { sessionId: 'session-one', displayTitle: 'First thread' } })
check('menu: blank target helper returns undefined', sessionMenuTarget({ id: 'draft', blank: true, summary: {} }), undefined)

/* Session metadata: exercise both consumers against the same list, including
   DSH's real slot ledger when running the installed-package tests. */
function metaLedger(name) {
  if (process.env.DSH_INSTALL_DIR) {
    const source = fs.readFileSync(path.join(process.env.DSH_INSTALL_DIR, '../dsh-client-ui-slots/lib/client.js'), 'utf8')
    let core
    new Function('window', source)({ __ModuleLoader__: { load({ factory }) {
      const { SlotCore } = factory(require)
      core = new SlotCore()
    } } })
    core.register({ name: 'root', children: registrations[0].options.children }, () => null)
    return core
  }
  // The native ledger only keeps standard list options, dropping extra fields.
  const entries = new Map()
  let version = 0
  return {
    register({ name: slot, id, order }, component) {
      if (slot !== name || entries.has(id)) throw new Error('bad session metadata registration')
      entries.set(id, { component, options: { id, order } })
      version++
      return () => { entries.delete(id); version++ }
    },
    entriesOfSlot: () => [...entries.values()],
    getVersion: () => version,
  }
}
{
  const name = 'threadShelves.sessionMeta'
  const original = ctx.slots
  const ledger = metaLedger(name)
  ctx.slots = ledger
  function install(plugin) {
    const code = fs.readFileSync(path.join(repoRoot, 'plugins', plugin, 'client.js'), 'utf8')
    let dispose
    new Function('window', code)({ __ModuleLoader__: { load({ factory }) {
      factory(() => React).apply({
        locale: ctx.locale, effect() {}, threadShelves: ctx.threadShelves,
        inject(names, run) { if (names[0] === 'threadShelves') run(this) },
        get: key => ctx[key],
        slots: {
          inject(slot, run) { if (slot === name) dispose = run() },
          register: (...args) => ledger.register(...args),
        },
      })
    } } })
    return dispose
  }
  function layout() {
    const calls = []
    const sidebar = registrations[0].component({
      useSessions: select => select(sessionList), useWorkspaces: select => select(workspaceState),
      renderSlot(slot, props, { only }) {
        if (slot !== name || props.sessionId === 'session-draft') throw new Error('unexpected metadata target')
        if (props.sessionId === 'session-one') calls.push([props.row, only])
        return null
      },
      wide: true,
    })
    const first = elements(sidebar, node => node.props?.['data-id'] === 'session-one')[0]
    const lines = elements(first, node => node.props?.className === 'ts-session-meta')
    return { rows: lines.map(line => line.props['data-row']), calls }
  }
  const removeRole = install('role-library')
  check('metadata: a role needs no preceding Change row', layout(), { rows: [20], calls: [[20, 'role-library']] })
  const removeChange = install('task-board')
  check('metadata: Change and manual role have distinct rows regardless of load order', layout(), {
    rows: [10, 20], calls: [[10, 'spec-board'], [20, 'role-library']],
  })
  const component = () => null
  const removeAfter = ctx.threadShelves.registerSessionMeta(ledger, { id: 'after', row: 10, order: 30 }, component)
  const removeBefore = ctx.threadShelves.registerSessionMeta(ledger, { id: 'before', row: 0, order: 40 }, component)
  const removeLegacy = ledger.register({ name, id: 'legacy', order: 5 }, component)
  check('metadata: numeric row first, order inside the row, unnumbered entries share row 10', layout(), {
    rows: [0, 10, 20], calls: [[0, 'before'], [10, 'legacy'], [10, 'spec-board'], [10, 'after'], [20, 'role-library']],
  })
  removeAfter()
  removeBefore()
  removeLegacy()
  removeRole()
  check('metadata: removing a provider leaves the Change alone', layout(), { rows: [10], calls: [[10, 'spec-board']] })
  removeChange()
  check('metadata: no providers leave only the two built-in lines', layout(), { rows: [], calls: [] })
  const reload = install('role-library')
  check('metadata: reloading a provider restores its row', layout().rows, [20])
  reload()
  ctx.slots = original
  const bodyCss = rowCss.match(/\.ts-body\s*\{([^}]+)\}/)[1]
  const lineCss = rowCss.match(/\.ts-session-meta\s*\{([^}]+)\}/)[1]
  check('metadata: one 2px gap between visible lines', /\brow-gap:\s*2px;/.test(bodyCss), true)
  check('metadata: title and extension rows add no extra vertical spacing',
    /\.ts-title-row\s*\{[^}]*(?:margin|padding)/.test(rowCss) || /(?:margin|padding|row-gap)\s*:/.test(lineCss), false)
  check('metadata: providers can fill the 18px row', /(?:^|\s)height:\s*18px;/.test(lineCss), true)
  const emptyRows = '.ts-session-meta:empty, .ts-session-meta:has(> [data-slot]):not(:has([data-slot-item]:not(:empty)))'
  check('metadata: collapse both bare empty rows and rows with only empty DSH item anchors',
    rowCss.replace(/\s+/g, ' ').includes(emptyRows + ' { display: none; }'), true)
}

/* ---- 3. lifecycle transitions and storage migration -------------------- */

const DAY = 86400000
const old = now - 10 * DAY
const recent = now - 5000
const future = now + DAY
const lifecycleKey = 'dsh.thread-shelves.lifecycle.v2'
const legacy = (kind, value) => store.set('dsh.thread-shelves.' + kind + '.v1', JSON.stringify(value))
const persisted = () => JSON.parse(store.get(lifecycleKey))
const { loadThreads, transitionThread, reconcileThreads, resolveThreadShelf } = mod.__test
store.clear()
legacy('snooze', {
  manual: 0, timed: future, object: { at: recent, until: future },
  invalid: null, bad: { until: 'soon' }, conflict: 0,
})
legacy('settled', { done: recent, conflict: now })
legacy('woke', { awake: { at: recent, seen: false }, read: { at: old, seen: true } })
legacy('active', { active: recent, object: old })
const migrated = loadThreads()
check('migration: numeric and object snoozes, manual zero, keep-active', migrated, {
  done: { settledAt: recent }, conflict: { settledAt: now },
  active: { keptActiveAt: recent },
  object: { keptActiveAt: old, snooze: { until: future, at: recent } },
  manual: { snooze: { until: 0 } }, timed: { snooze: { until: future } },
  awake: { woke: { at: recent, seen: false } }, read: { woke: { at: old, seen: true } },
})
check('migration: no write during initialization', store.has(lifecycleKey), false)
store.set(lifecycleKey, '{}')
check('migration: an empty v2 snapshot never resurrects v1 records', loadThreads(), {})

const observe = (thread, { updatedAt = recent, status = {}, turn, time = now } = {}) => {
  const reading = turn === undefined ? undefined : { ready: true, items: { a: { completedTurn: turn } } }
  return reconcileThreads({ a: thread }, { a: { updatedAt } }, new Map([['a', status]]), reading, time).a
}
const classify = (thread, updatedAt = old, status = {}, pinned = false, time = now) =>
  resolveThreadShelf(thread || {}, updatedAt, status, pinned, time)
const snoozed = (until, facts = {}) => transitionThread({}, { type: 'snooze', at: recent, until, ...facts })
check('settle: equal activity retains stamp', observe(migrated.done), migrated.done)
check('settle: missing updatedAt retains stamp', observe(migrated.done, { updatedAt: 0 }), migrated.done)
check('settle: newer activity clears stamp', observe(migrated.done, { updatedAt: recent + 1 }), undefined)
check('settle: explicit settlement survives old unread', classify(migrated.done, old, { completionUnread: true }).shelf, 'settled')
check('settle: waiting for approval reopens permanently', classify(observe(migrated.done, {
  status: { pendingInteraction: { kind: 'approval' } },
})).shelf, 'working')
check('settle: running reopens permanently', classify(observe(migrated.done, { status: { running: true } })).shelf, 'working')
check('settle: seven full days are still active', classify({}, now - 7 * DAY).shelf, 'working')
check('settle: quiet thread auto-settles', classify({}), { shelf: 'settled', settledAt: old, autoSettled: true })
for (const flag of ['running', 'pendingInteraction', 'completionUnread']) {
  check('settle: auto-settlement blocked by ' + flag, classify({}, old, { [flag]: true }).shelf, 'working')
}
check('settle: pinned threads stay active', classify({}, old, {}, true).shelf, 'working')
check('settle: explicit settle removes keep-active and previous wake', transitionThread(
  { ...migrated.active, ...migrated.awake }, { type: 'settle', at: now }), { settledAt: now })
check('unsettle: explicit active override survives later inactivity',
  classify(transitionThread(migrated.done, { type: 'unsettle', at: recent }), old, {}, false, future + 10 * DAY).shelf, 'working')
check('archive: clears local state after success', transitionThread(migrated.done, { type: 'archive' }), {})

for (const until of [0, future]) {
  const hold = snoozed(until)
  check('snooze: equal activity keeps hold ' + until, observe(hold), hold)
  check('snooze: opening keeps hold ' + until, transitionThread(hold, { type: 'visit' }), hold)
  const active = observe(hold, { updatedAt: recent + 1 })
  check('snooze: new message releases hold ' + until, active.snooze, undefined)
  check('snooze: old deadline cannot show Woke ' + until, classify(observe(active, { time: future }), recent, {}, false, future).wokeAt, undefined)
  check('snooze: completed turn while viewed ' + until, observe(snoozed(until, { turn: 3 }), { turn: 4 }).snooze, undefined)
  check('snooze: new completion wins at deadline ' + until, observe(hold, { updatedAt: now, time: future }).woke.seen, true)
}
check('snooze: legacy manual hold stays manual', observe(migrated.manual).snooze.until, 0)
check('snooze: numeric hold gains a prompt baseline and wakes on next message',
  observe(observe(migrated.manual), { updatedAt: now }).snooze, undefined)
check('snooze: legacy numeric timer wakes at deadline', observe(migrated.timed, { time: future + DAY }), { woke: { at: future, seen: false } })
check('snooze: existing completion baseline does not wake hold', observe(migrated.manual, { turn: 5 }).snooze.turn, 5)
check('snooze: transient idle with unchanged completedTurn stays asleep',
  observe(snoozed(0, { turn: 7, running: true }), { turn: 7, status: { running: false } }).snooze.until, 0)
check('snooze: stopped run wakes without reading API', observe(snoozed(0, { running: true }), { status: { running: false } }).snooze, undefined)
const alreadyUnread = observe(snoozed(0, { unread: true }), { status: { completionUnread: true } })
const acknowledged = observe(alreadyUnread, { status: { completionUnread: false } })
check('snooze: an old unread reminder is not a new completion', acknowledged.snooze.until, 0)
check('snooze: subsequent unread permanently wakes', observe(acknowledged, { status: { completionUnread: true } }).snooze, undefined)
check('snooze: keep-active survives manual wake', transitionThread(migrated.object, { type: 'wake', at: now }).keptActiveAt, old)
check('snooze: timer wake restarts clock from deadline, not reconnect',
  classify(observe(snoozed(future), { time: future + 8 * DAY }), old, {}, false, future + 8 * DAY).settledAt, future)
check('restart: partial snapshot preserves all absent ids by identity',
  reconcileThreads(migrated, { unrelated: { updatedAt: now } }, new Map(), undefined, now) === migrated, true)

/* ---- 4. render the real sidebar across actions, updates and restarts --- */

// Keep state between calls, commit layout effects after each render and use
// the same in-memory localStorage across mounts. No browser timers or DOM.
function mountSidebar(attachQueues, runEffects = false) {
  const slots = []
  let cursor, effects
  const hooks = {
    ...React,
    useRef(current) {
      const i = cursor++
      if (i === slots.length) slots.push({ current })
      return slots[i]
    },
    useState(init) {
      const i = cursor++
      if (i === slots.length) slots.push(typeof init === 'function' ? init() : init)
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value }]
    },
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useEffect(fn) { if (runEffects) effects.push(fn) },
    useLayoutEffect: fn => effects.push(fn),
  }
  let reading
  definition.factory(() => hooks).apply({
    ...ctx,
    get(name) {
      if (name !== 'uiSession.sessionStatus') throw new Error('unexpected service ' + name)
      if (!reading) return undefined
      return { reading: { state: { getSnapshot: () => reading, subscribe() {} } } }
    },
  })
  const { component, options } = registrations.at(-1)
  return function render({ phase = 'ready', workspacePhase = 'ready', present = true, updatedAt = old, status = {}, turn,
    pinned = false, archived = false, open = () => {}, renderSlot, overrides } = {}) {
    cursor = 0
    effects = []
    const id = 'session-one'
    const list = { phase, ids: present ? [id] : [], byId: present ? { [id]: { ...sessionList.byId[id], updatedAt } } : {} }
    reading = turn === undefined ? undefined : { ready: true, items: { [id]: { completedTurn: turn } } }
    const output = component({
      ...options.inject(),
      defaultWorkspace: undefined,
      useSessions: select => select(list),
      useSessionStatus: select => select(new Map([[id, status]])),
      useWorkspaces: select => select({ ...workspaceState, phase: workspacePhase,
        pinnedSessionIds: pinned ? [id] : [], archivedSessionIds: archived ? [id] : [] }),
      open, t: key => key, wide: true, renderSlot, ...overrides,
    })
    if (attachQueues) attachQueues(output)
    const cleanups = effects.map(effect => effect()).filter(fn => typeof fn === 'function')
    const row = elements(output, node => node.props?.className === 'ts-row')[0]
    const menu = elements(output, node => node.props?.onSnooze)[0]
    const workspaceMenu = elements(output, node => node.props?.key === 'ws-menu')[0]
    const menuStart = cursor
    if (!menu && !workspaceMenu) slots.length = menuStart
    return {
      output,
      renderWorkspaceMenu() {
        if (!workspaceMenu) return null
        cursor = menuStart
        const popup = workspaceMenu.type(workspaceMenu.props)
        // Render the actual rows and editor, keeping the child hooks across
        // renders until the editor or the entire popup is dismissed.
        for (const child of elements(popup, node => (node.props?.row && node.props?.onSelect) || node.props?.choice)) {
          child.children = [child.type(child.props)]
        }
        const input = elements(popup, node => node.props?.role === 'combobox')[0]
        if (input) input.props.ref.current = { focus() {} }
        slots.length = cursor
        return popup
      },
      unmount() {
        for (const fn of cleanups) fn()
        slots.length = 0
      },
      shelf: row?.props['data-shelf'],
      busy: row?.props['data-busy'],
      action(name) {
        const button = elements(row, node => node.props?.title === 'action.' + name)[0]
        button.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ right: 40, bottom: 40 }) } })
      },
      choose(until) { menu.props.onSnooze(until) },
      renderMenu() {
        cursor = menuStart
        return menu.type(menu.props)
      },
      visit() { elements(row, node => node.props?.className === 'ts-open')[0].props.onClick() },
    }
  }
}

const id = 'session-one'
const record = () => persisted()[id]
const emptyTitle = output => elements(output, n => n.props?.className === 'ts-empty-title')[0]?.children[0]

{
  store.clear()
  const sidebar = mountSidebar()
  check('empty: wait for both session and workspace snapshots', [
    emptyTitle(sidebar({ present: false, phase: 'pending' }).output),
    emptyTitle(sidebar({ present: false, workspacePhase: 'pending' }).output),
  ], [undefined, undefined])
  check('empty: a genuinely empty or archived-only profile keeps the first-session message',
    [emptyTitle(sidebar({ present: false }).output), emptyTitle(sidebar({ archived: true }).output)],
    ['empty.all', 'empty.all'])
  const turn = status => sidebar({ updatedAt: recent, status })
  const sequence = [
    turn({}), turn({ running: true }), turn({ running: true, pendingInteraction: { kind: 'approval' } }),
    turn({ running: true }), turn({ running: false }), turn({ completionUnread: true }),
  ]
  check('empty: a single session never shows the prompt while starting, waiting, resuming or finishing',
    sequence.some(view => emptyTitle(view.output) !== undefined), false)
  check('empty: running and approval still use separate queues and keep the idle grace period',
    sequence.slice(0, 5).map(view => view.busy), ['false', 'true', 'false', 'true', 'true'])
  check('empty: unread completions keep the session active', sequence.at(-1).shelf, 'working')
  store.clear()
}

{
  store.clear()
  const sidebar = mountSidebar()
  const calls = []
  const renderSlot = (_, props) => calls.push(props.shelf)
  sidebar({ updatedAt: recent, renderSlot }).action('settle')
  const settled = sidebar({ updatedAt: recent, renderSlot })
  check('metadata: compact settled', settled.shelf, 'settled')
  check('empty: settling the last active session reveals the prompt', emptyTitle(settled.output), 'empty.active.all')
  settled.action('unsettle')
  sidebar({ updatedAt: recent, renderSlot }).action('snooze')
  sidebar({ updatedAt: recent }).choose(future)
  const snoozed = sidebar({ updatedAt: recent, renderSlot })
  check('metadata: compact snooze', snoozed.shelf, 'snoozed')
  check('empty: snoozing the last active session reveals the prompt', emptyTitle(snoozed.output), 'empty.active.all')
  snoozed.action('wake')
  check('empty: waking restores Active and removes the prompt', emptyTitle(sidebar({ updatedAt: recent }).output), undefined)
  check('metadata: only working cards invoke providers', calls, ['working', 'working'])
  store.clear()
}

// Exercise the actual menu, including click-time deadlines and editor storage.
{
  const originalNow = Date.now
  const presetsKey = 'dsh.thread-shelves.presets.v1'
  const at = (day, hour, minute, second = 0) => new Date(2026, 11, day, hour, minute, second).getTime()
  let stamp = at(23, 21, 9, 35)
  Date.now = () => stamp
  function openMenu() {
    store.delete(lifecycleKey)
    const sidebar = mountSidebar()
    sidebar({ pinned: true }).action('snooze')
    const { renderMenu } = sidebar({ pinned: true })
    const items = () => elements(renderMenu(), node => node.props?.role === 'menuitem')
    const button = key => elements(renderMenu(), node => node.type === 'button' && node.children.includes('snooze.' + key))[0]
    return {
      items, button, renderMenu,
      click: key => button(key).props.onClick(),
      deadline() { sidebar({ pinned: true }); return record()?.snooze?.until },
    }
  }
  try {
    store.clear()
    const initial = openMenu()
    check('presets: minutes first, past evening omitted, manual and custom last',
      initial.items().map(item => item.props.key ?? item.children[1]),
      ['after:5', 'after:15', 'after:30', 'after:60', 'after:180', 'tomorrow:09:00', 'mon:09:00',
        'snooze.indefinite', 'snooze.custom'])
    const five = initial.items()[0]
    stamp += 37000
    five.props.onClick()
    check('presets: delay starts on click, not menu open', initial.deadline(), stamp + 300000)

    stamp = at(27, 17, 50) // Sunday
    const sunday = openMenu()
    check('presets: chronological, tomorrow and Monday merged',
      sunday.items().slice(0, -2).map(item => item.props.key),
      ['after:5', 'today:18:00', 'after:15', 'after:30', 'after:60', 'after:180', 'tomorrow:09:00'])
    const evening = sunday.items()[1]
    stamp = at(27, 18, 1)
    evening.props.onClick()
    check('presets: stale fixed time never snoozes', sunday.deadline(), undefined)
    stamp = at(28, 23, 58)
    const monday = openMenu()
    monday.items().find(item => item.props.key === 'mon:09:00').props.onClick()
    check('presets: Monday means next Monday, across year boundary', monday.deadline(), at(35, 9, 0))
    const custom = openMenu()
    custom.click('custom')
    const fields = () => elements(custom.renderMenu(), node => node.props?.preset)[0].props
    check('custom: defaults to minutes', fields().preset.unit, 'minutes')
    for (const value of ['0', '-1', '', '1.5']) {
      fields().onChange({ unit: 'minutes', value })
      check('custom: rejects invalid duration ' + JSON.stringify(value), custom.button('customConfirm').props.disabled, true)
    }
    fields().onChange({ unit: 'minutes', value: '7' })
    custom.click('customConfirm')
    check('custom: exact seven minutes across midnight', custom.deadline(), at(29, 0, 5))
    const calendar = openMenu()
    calendar.click('custom')
    calendar.click('datetime')
    const minute = elements(calendar.renderMenu(), node => node.props?.label === 'snooze.unit.minutes')[0]
    check('custom: every minute including 59', minute.props.options.map(o => o.value), Array.from({ length: 60 }, (_, n) => String(n)))
    minute.props.onChange('17')
    calendar.click('edit')
    const editor = () => elements(calendar.renderMenu(), node => node.props?.onSave)[0]
    editor().props.onCancel()
    calendar.click('customConfirm')
    check('custom: canceling editor keeps calendar date and minute', calendar.deadline(), at(29, 0, 17))
    check('presets: cancel leaves storage untouched', store.has(presetsKey), false)
    const edit = openMenu()
    edit.click('custom')
    edit.click('edit')
    const editTree = () => {
      const editor = elements(edit.renderMenu(), node => node.props?.onSave)[0]
      return editor.type(editor.props)
    }
    const save = () => elements(editTree(), node => node.children?.includes('style.done'))[0]
    const first = () => elements(editTree(), node => node.props?.preset)[0].props
    first().onChange({ unit: 'minutes', value: '60' })
    check('presets: equivalent hour and minute durations cannot be saved', save().props.disabled, true)
    first().onChange({ unit: 'minutes', value: '1' })
    save().props.onClick()
    check('presets: edit alone does not snooze', edit.deadline(), undefined)
    const restored = openMenu()
    restored.items()[0].props.onClick()
    check('presets: restored one-minute shortcut', restored.deadline(), stamp + 60000)
    store.set(presetsKey, '[null]')
    check('presets: corrupt settings fall back to defaults', openMenu().items()[0].props.key, 'after:5')
  } finally {
    Date.now = originalNow
    store.clear()
  }
}

store.clear()
legacy('snooze', { [id]: { until: recent, at: old } })
const startup = mountSidebar()
startup({ phase: 'pending', present: false })
check('restart: pending cannot consume expired timer', record().snooze.until, recent)
startup({ present: false })
check('restart: ready still missing row retains timer', record().snooze.until, recent)
const woke = startup()
check('restart: first visible render is already active', woke.shelf, 'working')
check('restart: deadline kept for Woke', record().woke, { at: recent, seen: false })
woke.visit()
startup()
check('restart: visit acknowledges Woke without losing clock', record().woke, { at: recent, seen: true })
check('restart: acknowledged wake survives remount', mountSidebar()().shelf, 'working')
check('migration: original v1 backup still present', store.has('dsh.thread-shelves.snooze.v1'), true)

// Only the optional Notify adapter touches these stubs. No live POSTs or OS alerts.
{
  const posts = []
  const alerts = []
  const config = { enabled: true, currentHiddenOnly: true, sound: true, soundAttention: 'system' }
  const state = { enabled: true, away: true, winNative: true }
  win.fetch = (url, options) => {
    posts.push([url, options.headers, JSON.parse(options.body), record().woke])
    return Promise.resolve({ ok: true })
  }
  win.Notification = class {
    static permission = 'granted'
    constructor(title, options) { alerts.push({ title, options, toast: this }) }
    close() { this.closed = true }
  }
  const expire = (until = recent) => {
    store.clear()
    legacy('snooze', { [id]: { until, at: old } })
    return mountSidebar()
  }
  check('notify: no plugin still wakes normally', expire()().shelf, 'working')
  check('notify: absent provider stays silent even with page permission', [posts.length, alerts.length], [0, 0])
  win.__dshNotifyMe = { config, debug: () => state }
  mountSidebar()()
  const delayed = expire()
  delayed({ phase: 'pending' })
  delayed({ present: false })
  delayed({ workspacePhase: 'pending' })
  check('notify: waits for archive information and skips restored Woke', posts.length, 0)
  delayed()
  delayed()
  mountSidebar()()
  check('notify: one Windows toast after commit across rerender and restart', posts, [[
    '/__dsh-notify-me/win-toast', { 'content-type': 'application/json', 'x-dsh-notify-me-win': 'toast' },
    { title: 'snooze.reminder', body: 'First thread', sessionId: id, sound: true, persist: false },
    { at: recent, seen: false },
  ]])
  posts.length = 0
  const originalNow = Date.now
  let stamp = now
  const timers = new Map()
  Date.now = () => stamp
  win.setInterval = win.clearInterval = () => {}
  win.setTimeout = (fn, delay) => { timers.set(delay, fn); return delay }
  win.clearTimeout = delay => timers.delete(delay)
  try {
    store.clear()
    const live = mountSidebar(undefined, true)
    live({ pinned: true }).action('snooze')
    live({ pinned: true }).choose(now + 7000)
    check('notify: live snooze starts without alert', [live().shelf, posts.length], ['snoozed', 0])
    stamp += 7000
    timers.get(7000)?.()
    check('notify: live deadline wakes before the next interval', [live().shelf, posts.length], ['working', 1])
    live()
    check('notify: a later tick cannot replay the same deadline', posts.length, 1)
  } finally {
    Date.now = originalNow
    delete win.setInterval
    delete win.clearInterval
    delete win.setTimeout
    delete win.clearTimeout
  }
  posts.length = 0
  expire()({ archived: true })
  expire()({ updatedAt: now })
  expire()({ status: { completionUnread: true } })
  const manual = expire(0)
  manual().action('wake')
  manual()
  expire(future)()
  config.enabled = false
  expire()()
  config.enabled = true
  config.mutedSessions = [id]
  expire()()
  config.mutedSessions = []
  Object.assign(state, { away: false, onScreenSession: id })
  expire()()
  state.onScreenSession = null
  config.attentionHiddenOnly = true
  expire()()
  check('notify: canceled, archived, manual, future and suppressed wakes stay silent', [posts.length, alerts.length], [0, 0])

  Object.assign(state, { away: true, winNative: false, macNative: true })
  expire()()
  check('notify: macOS uses its own route and intent', [posts[0]?.[0], posts[0]?.[1]['x-dsh-notify-me-mac']],
    ['/__dsh-notify-me/mac-notify', 'notify'])
  state.macNative = false
  win.Notification.permission = 'default'
  expire()()
  check('notify: no permission prompt or second channel', alerts.length, 0)
  win.Notification.permission = 'granted'
  win.focus = () => {}
  const page = expire()
  const visits = []
  page({ open: id => visits.push(id) })
  check('notify: page alert does not acknowledge the marker', [alerts.length, record().woke.seen], [1, false])
  alerts[0]?.toast.onclick()
  page()
  check('notify: page click opens and acknowledges the thread', [visits, record().woke.seen], [[id], true])
  state.winNative = true
  win.fetch = () => Promise.reject(new Error('unavailable'))
  check('notify: failed native delivery keeps the timer wake', expire()().shelf, 'working')
  win.__dshNotifyMe.debug = () => { throw new Error('incompatible') }
  check('notify: incompatible plugin cannot prevent wake', expire()().shelf, 'working')
  delete win.__dshNotifyMe
  delete win.fetch
  delete win.Notification
  delete win.focus
}

store.clear()
legacy('snooze', { [id]: { until: 0, at: recent } })
const manual = mountSidebar()
manual().action('wake')
check('manual wake: old session stays active', manual().shelf, 'working')
check('manual wake: no Woke label', record().woke.seen, true)
check('manual wake: survives restart', mountSidebar()().shelf, 'working')

store.clear()
legacy('settled', { [id]: recent })
const returning = mountSidebar()
returning({ phase: 'pending', present: false })
returning({ present: false })
check('restart: missing settled thread returns unchanged', returning().shelf, 'settled')
check('restart: a subsequent prompt reopens it', returning({ updatedAt: now }).shelf, 'working')
check('restart: empty v2 overrides old settle after reopening', mountSidebar()({ updatedAt: now }).shelf, 'working')
check('restart: stale settle is gone on disk', persisted(), {})

store.clear()
legacy('snooze', { [id]: { until: future, at: recent } })
const interrupted = mountSidebar()
check('timer: user prompt releases the row', interrupted({ updatedAt: now }).shelf, 'working')
check('timer: interrupted deadline removed on disk', record().snooze, undefined)
check('timer: original deadline cannot fire after restart', observe(record(), { time: future + 1 }).woke.seen, true)

store.clear()
const render = mountSidebar()
check('pin: automatic settlement blocked', render({ pinned: true }).shelf, 'working')
check('pin: removing pin restores eligibility', render().shelf, 'settled')
check('archive: excluded entirely', render({ archived: true }).shelf, undefined)
const running = { status: { running: true }, turn: 12 }
render(running).action('snooze')
render(running).choose(future)
check('completion: running session can remain snoozed', render(running).shelf, 'snoozed')
check('completion: Host cursor wakes even without unread', render({ turn: 13 }).shelf, 'working')
check('completion: wake persisted', record().snooze, undefined)
render(running).action('snooze')
render(running).choose(0)
check('completion: snoozed until unread', render(running).shelf, 'snoozed')
check('completion: unread wakes immediately', render({ status: { completionUnread: true } }).shelf, 'working')
check('completion: read cannot restore old snooze', render().shelf, 'working')
check('completion: read survives remount', mountSidebar()().shelf, 'working')
render().action('settle')
check('settle: button writes manual state', render().shelf, 'settled')
const pending = render({ status: { running: true, pendingInteraction: { kind: 'approval' } } })
check('approval: visible and above divider despite previous busy hold', [pending.shelf, pending.busy], ['working', 'false'])
check('approval: settled stamp removed', record().settledAt, undefined)
check('approval: remains active after response', mountSidebar()().shelf, 'working')

// On a rail reopen the same workspace has already had its initial reveal.
// Reading offsetTop before the shell settles forces synchronous layout.
{
  const { requestAnimationFrame, cancelAnimationFrame } = win
  const frames = new Set()
  win.requestAnimationFrame = fn => { frames.add(fn); return fn }
  win.cancelAnimationFrame = fn => frames.delete(fn)
  let reads = 0
  const reopen = mountSidebar(output => {
    for (const name of ['ts-main', 'ts-active-queue', 'ts-working-rows']) {
      const [queue] = elements(output, node => node.props?.className === name)
      queue.props.ref.current = {
        parentElement: { offsetTop: 0, offsetLeft: 0 }, previousElementSibling: { offsetTop: 0 },
        children: [], animate() {}, get offsetTop() { reads++; return 0 },
      }
    }
  })
  reopen().unmount()
  check('rail: initial display takes a baseline', reads > 0, true)
  reads = 0
  const interrupted = reopen()
  check('rail: reopening defers the layout read', [frames.size, reads], [1, 0])
  interrupted.unmount()
  check('rail: closing cancels the pending read', frames.size, 0)
  const visible = reopen()
  for (const frame of frames) frame()
  check('rail: next frame refreshes the motion baseline', reads > 0, true)
  visible.unmount()
  Object.assign(win, { requestAnimationFrame, cancelAnimationFrame })
}

// The caption is outside the row scrollport. Simulate an incoming row forcing
// a scroll to the end without changing the capped group's position.
{
  store.clear()
  const animations = []
  const divider = { offsetTop: 8, animate(frames) { animations.push(frames); return {} } }
  const viewport = {
    parentElement: { offsetTop: 120, offsetLeft: 0 }, previousElementSibling: divider,
    offsetTop: 21, offsetLeft: 0, clientHeight: 100, scrollHeight: 100, scrollTop: 0,
    children: [], animate() {},
  }
  let group
  const show = mountSidebar(output => {
    const find = name => elements(output, el => el.props?.className === name)[0]
    group = find('ts-working-group')
    find('ts-main').props.ref.current = {}
    find('ts-active-queue').props.ref.current = { offsetTop: 0, offsetLeft: 0, children: [] }
    find('ts-working-rows').props.ref.current = viewport
  })
  show({ present: false })
  check('working: empty divider is hidden', group.children[0].props['aria-hidden'], true)
  const slides = []
  viewport.scrollHeight = 180
  viewport.children = [{
    dataset: { id }, offsetTop: 100, offsetLeft: 0, offsetHeight: 80, offsetWidth: 250,
    animate(frames) { slides.push(frames[0].transform); return {} },
  }]
  show(running)
  const [caption, rows] = group.children
  check('working: heading and scrollport are siblings', [caption.props.className, rows.props.className],
    ['ts-divider', 'ts-working-rows'])
  check('working: caption counts the scrolling rows', caption.children[0].children[0], 'shelf.working · 1')
  check('working: scroll handler belongs only to rows', [typeof group.props.onScroll, typeof rows.props.onScroll],
    ['undefined', 'function'])
  check('working: new tasks still scroll to the end and rise into place',
    [viewport.scrollTop, slides], [viewport.scrollHeight, ['translateY(100%)']])
  check('working: scrolling never translates the divider', animations.length, 0)
}

// Exercise the picker through the sidebar slot. Host data is synthetic and
// storage survives remounts, just like the lifecycle checks above.
async function testWorkspaces() {
  const filterKey = 'dsh.thread-shelves.filter.v1'
  const pinsKey = 'dsh.thread-shelves.workspace-pins.v1'
  const stylesKey = 'dsh.thread-shelves.workspaces.v1'
  const saved = key => JSON.parse(store.get(key) || 'null')
  const first = { workspaceId: 'a', title: 'Frontend', displayTitle: 'Old title', path: 'D:\\store\\web',
    defaultEnvironmentId: 'env-a', sessionIds: ['one'] }
  const second = { workspaceId: 'b', title: 'Frontend', path: 'D:\\admin\\web', sessionIds: ['two'] }
  const home = { workspaceId: 'home', path: 'C:\\DSH\\default-workspace', sessionIds: ['three'] }
  const ids = ['one', 'two', 'three']
  const list = { phase: 'ready', ids, byId: Object.fromEntries(ids.map(id => [id, { displayTitle: id, updatedAt: recent }])) }
  const state = { ...workspaceState, items: [first, second, home] }
  const envs = { items: [{ environmentId: 'env-a', resources: [
    { kind: 'dir', path: first.path }, { kind: 'dir', path: 'D:\\Shared\\Components' },
  ] }], getSnapshot() { return this.items } }
  const starts = [], edits = [], renames = []
  let created = null
  const overrides = {
    useSessions: select => select(list), useWorkspaces: select => select(state),
    environmentStore: envs, createWorkspace: async () => created,
    startSession: id => starts.push(id), editWorkspace: id => edits.push(id),
    renameWorkspace: async (id, title) => renames.push([id, title]),
  }
  win.setInterval = win.clearInterval = win.clearTimeout = () => {}
  win.setTimeout = () => {}
  let render
  const mount = () => { render = mountSidebar(undefined, true) }
  const view = () => render({ overrides })
  const sidebar = () => view().output
  const rows = () => elements(sidebar(), n => n.props?.className === 'ts-row').map(n => n.props['data-id']).sort()
  const popup = () => view().renderWorkspaceMenu()
  const css = (node, name) => elements(node, n => n.props?.className?.split(' ').includes(name))
  const footer = () => css(popup(), 'ts-ws-footer')[0]
  const find = (node, name) => elements(node, n => n.type === 'button'
    && (n.props.title === name || n.props['aria-label'] === name || n.children.includes(name)))[0]
  const anchor = { focused: false, focus() { this.focused = true } }
  const scope = () => css(sidebar(), 'ts-scope-trigger')[0]
  const triggerEvent = { currentTarget: anchor, preventDefault() {}, stopPropagation() {} }
  const open = () => scope().props.onClick(triggerEvent)
  const selectionCount = () => elements(popup(), n => n.props?.role === 'status'
    && n.children.includes('workspace.selected')).length
  const start = () => find(sidebar(), 'action.newSession').props.onClick({ currentTarget: anchor })
  const options = () => elements(popup(), n => n.props?.row && n.props?.onSelect)
  const keys = () => options().map(n => n.props.row.id)
  const row = id => options().find(n => n.props.row.id === id)
  const activityLabels = id => css(row(id), 'ts-ws-activity')[0].children.filter(Boolean).map(n => n.children[0])
  const translate = lang => (key, vars) => dictionaries[lang][key]?.replace(/\{(\w+)\}/g, (_, k) => vars?.[k]) ?? key
  const rowEvents = id => css(row(id), 'ts-ws-row')[0].props
  const highlights = () => css(popup(), 'ts-ws-row').filter(n => n.props['data-highlighted']).map(n => n.props.id)
  const activeResult = () => css(popup(), 'ts-search-input')[0].props['aria-activedescendant']
  const pick = (id, shiftKey = false) => css(row(id), 'ts-ws-select')[0].props.onClick({ shiftKey })
  const search = value => css(popup(), 'ts-search-input')[0].props.onChange({ target: { value } })
  const press = (key, extra) => {
    const tree = popup()
    const input = css(tree, 'ts-search-input')[0]
    const event = { key, target: input?.props.ref.current, preventDefault() {}, stopPropagation() {}, ...extra }
    elements(tree, n => n.props?.role === 'dialog')[0].props.onKeyDown(event)
  }

  try {
    // The unselected workspace has an active session. The selected ones only
    // have a settled and a snoozed session, both of which remain searchable.
    store.clear()
    legacy('filter', { workspaceId: 'b' })
    store.set(lifecycleKey, JSON.stringify({ one: { snooze: { until: future, at: recent } }, two: { settledAt: recent } }))
    mount()
    const emptyAction = () => css(sidebar(), 'ts-empty-action')[0]
    check('empty: activity outside the selection does not suppress the prompt',
      [emptyTitle(sidebar()), rows()], ['empty.active.workspace', ['two']])
    emptyAction().props.onClick(triggerEvent)
    check('empty: new session starts in the selected workspace', starts.pop(), 'b')
    open()
    overrides.t = translate('zh')
    check('workspace: parked sessions are excluded from idle and remain visible in the tooltip',
      [activityLabels('a'), activityLabels('b'), activityLabels(null),
        rowEvents('a')['aria-label'].includes('稍后提醒 1'), rowEvents('b')['aria-label'].includes('已收尾 1')],
      [['暂无活跃会话'], ['暂无活跃会话'], ['空闲 1'], true, true])
    delete overrides.t
    pick('a', true)
    press('Escape')
    check('empty: selected workspaces with only parked sessions share one prompt',
      [emptyTitle(sidebar()), css(sidebar(), 'ts-empty-action').length, rows()], ['empty.active.workspaces', 1, ['one', 'two']])
    emptyAction().props.onClick(triggerEvent)
    check('empty: new session offers only the selected workspaces', keys(), ['a', 'b'])
    press('Escape')
    css(sidebar(), 'ts-search-input')[0].props.onChange({ target: { value: 'Frontend' } })
    check('empty: search replaces the prompt and can find parked rows', [!!emptyAction(), rows()], [false, ['one', 'two']])
    css(sidebar(), 'ts-search-input')[0].props.onChange({ target: { value: '' } })
    check('empty: clearing search restores the prompt', emptyTitle(sidebar()), 'empty.active.workspaces')
    view().action('wake')
    check('empty: one active session in either workspace removes the prompt', emptyTitle(sidebar()), undefined)

    // A session changes status without leaving the sidebar's active shelf.
    store.clear()
    legacy('filter', { workspaceId: 'b' })
    const single = new Map()
    overrides.useSessionStatus = select => select(single)
    mount()
    open()
    const activityDuringTurn = status => {
      single.set('two', status)
      const { review, idle, running } = row('b').props.activity
      return [review, idle, running, !!emptyAction()]
    }
    check('workspace: the only session changes buckets without triggering the empty state',
      [activityDuringTurn({ running: true }),
        activityDuringTurn({ running: true, pendingInteraction: { kind: 'approval' } }),
        activityDuringTurn({ running: true, pendingInteraction: { kind: 'question' } }),
        activityDuringTurn({ running: true }),
        activityDuringTurn({ completionUnread: true })],
      [[0, 0, 1, false], [1, 0, 0, false], [0, 1, 0, false], [0, 0, 1, false], [0, 1, 0, false]])
    overrides.t = translate('zh')
    const singleLabels = status => {
      single.set('two', status)
      return activityLabels('b')
    }
    check('workspace: a single session shows just its current status with no total or zero counts',
      [singleLabels({ running: true }), singleLabels({ running: true, pendingInteraction: { kind: 'approval' } }),
        singleLabels({ completionUnread: true })],
      [['进行中 1'], ['待审核 1'], ['空闲 1']])
    check('workspace: review takes precedence over running and an unread completion',
      singleLabels({ running: true, completionUnread: true, pendingInteraction: { kind: 'plan-review' } }), ['待审核 1'])
    check('workspace: the same single session never contributes to two columns',
      [singleLabels({ running: true, completionUnread: true }), singleLabels({ running: true, pendingInteraction: true }),
        singleLabels({ pendingInteraction: { kind: 'question' } }), singleLabels({})],
      [['进行中 1'], ['空闲 1'], ['空闲 1'], ['空闲 1']])
    delete overrides.t
    delete overrides.useSessionStatus

    store.clear()
    legacy('filter', { workspaceId: 'b' })
    legacy('workspace-pins', ['a'])
    const original = { icon: 'paper-plane-outline', color: 'teal' }
    legacy('workspaces', { a: original })
    mount()
    state.phase = 'pending'
    state.items = []
    sidebar()
    check('workspace: pending list preserves selection, pins and styles',
      [saved(filterKey), saved(pinsKey), saved(stylesKey)], [{ workspaceId: 'b' }, ['a'], { a: original }])
    state.phase = 'ready'
    state.items = [first, second, home]
    check('workspace: restores v1 single selection', rows(), ['two'])
    check('workspace: single filter uses one icon, with full name and path in the hint',
      [scope().children.filter(Boolean).map(n => n.type.name), scope().props.title.split('\n'),
        !!find(sidebar(), 'workspace.clear')],
      [['WorkspaceIcon'], ['workspace.filter · Frontend', second.path, 'workspace.styleShortcut'], false])
    start()
    check('workspace: single selection starts directly', starts, ['b'])
    open()
    check('workspace: all, pins, default, then host order', keys(), [null, 'a', 'home', 'b'])
    check('workspace: single selection footer keeps clear without repeating appearance or a selection count',
      [selectionCount(), !!find(footer(), 'workspace.style'), !!find(popup(), 'workspace.clear')],
      [0, false, true])
    check('workspace: clear stays outside Add and does not compete with a folder hint',
      [css(footer(), 'ts-ws-add-hint').length, !!find(css(footer(), 'ts-ws-add')[0], 'workspace.clear'),
        !!find(css(footer(), 'ts-ws-footer-end')[0], 'workspace.clear'), typeof footer().props.onClick],
      [0, false, true, 'undefined'])
    check('workspace: checkmark means selected, folder badge counts and names only extra directories',
      [css(row('b'), 'ts-ws-check')[0].props.title, css(row('a'), 'ts-ws-check').length,
        css(row('a'), 'ts-ws-count')[0].children[0], css(row('a'), 'ts-ws-count')[0].props.title.split('\n')],
      ['workspace.checked', 0, '+1', ['workspace.extra', 'D:\\Shared\\Components']])
    check('workspace: host order remains unchanged', state.items.map(w => w.workspaceId), ['a', 'b', 'home'])
    check('workspace: DSH title overrides legacy displayTitle', row('a').props.row.name, 'Frontend')
    check('workspace: same names retain distinct paths', [row('a').props.row.path, row('b').props.row.path],
      [first.path, second.path])
    check('workspace: duplicate names show paths, unique names keep paths in the tooltip',
      [css(row('a'), 'ts-ws-path').length, css(row('b'), 'ts-ws-path').length,
        css(row('home'), 'ts-ws-path').length, css(row('home'), 'ts-ws-select')[0].props.title.includes(home.path)],
      [1, 1, 0, true])
    rowEvents('a').onPointerMove?.()
    check('workspace: pointer highlights a row without changing the checked filter',
      [highlights(), activeResult(), rowEvents('b')['aria-selected']], [[rowEvents('a').id], rowEvents('a').id, true])
    rowEvents('a').onPointerLeave?.()
    check('workspace: leaving for the footer clears the highlight and active descendant without lighting the first row',
      [highlights(), activeResult(), css(row('a'), 'ts-ws-select')[0].props.tabIndex], [[], undefined, 0])
    press('Enter', { shiftKey: true })
    check('workspace: Enter cannot toggle an invisible pointer target', saved(filterKey), { workspaceId: 'b' })
    press('ArrowDown')
    check('workspace: keyboard navigation resumes from the last pointer position', highlights(), [rowEvents('home').id])
    rowEvents('home').onPointerMove?.()
    rowEvents('home').onPointerLeave?.()
    check('workspace: hovering the existing keyboard target also clears on leave', highlights(), [])
    rowEvents('b').onPointerMove?.()
    press('ArrowUp')
    rowEvents('b').onPointerLeave?.()
    check('workspace: pointer exit preserves an explicit arrow-key highlight',
      [highlights(), activeResult()], [[rowEvents('home').id], rowEvents('home').id])
    footer().props.onFocus({ target: find(footer(), 'workspace.add') })
    check('workspace: tabbing to the footer clears keyboard highlighting', [highlights(), activeResult()], [[], undefined])
    rowEvents('home').onFocus({ target: { matches: selector => selector === ':focus-visible' } })
    rowEvents('home').onPointerLeave?.()
    check('workspace: tabbing back into the row reveals its actions', highlights(), [rowEvents('home').id])
    css(popup(), 'ts-ws-header')[0].props.onFocus({ target: find(popup(), 'workspace.multi') })
    check('workspace: tabbing to multi-select clears the row highlight', highlights(), [])
    search('default-workspace')
    check('workspace: path search reveals the matching directory and keeps its stats',
      [keys(), css(row('home'), 'ts-ws-path')[0].children[0].children[0], row('home').props.activity.idle, selectionCount()],
      [['home'], home.path, 1, 0])
    search('')
    check('workspace: default identity stays locked', css(row('home'), 'ts-ws-glyph')[0].children[0].type.name, 'WorkspaceIcon')
    search('SHARED/compon')
    check('workspace: secondary folder search and visible match',
      [keys(), row('a').props.row.path, row('a').props.row.paths.length], [['a'], 'D:\\Shared\\Components', 2])
    check('workspace: an extra folder never appears as the launch folder',
      css(row('a'), 'ts-ws-count')[0].children[0], 'workspace.extra')
    press('Enter', { nativeEvent: { isComposing: true } })
    check('workspace: IME confirm does not select', [keys(), saved(filterKey)], [['a'], { workspaceId: 'b' }])
    press('Enter', { shiftKey: true })
    check('workspace: Shift+Enter keeps the picker open and combines filters',
      [keys(), rows(), saved(filterKey)], [['a'], ['one', 'two'], { workspaceId: null, workspaceIds: ['b', 'a'] }])
    check('workspace: multiple workspaces share one icon and a count, with no single-workspace shortcut',
      [scope().children[0].props.identity.icon, css(scope(), 'ts-scope-count')[0].children[0],
        typeof scope().props.onContextMenu, selectionCount()], ['layers-outline', '2', 'undefined', 1])
    check('workspace: multi-select tooltip pairs every name with its own path',
      scope().props.title.split('\n'), ['workspace.filter · workspace.selected',
        'Frontend · ' + second.path, 'Frontend · ' + first.path])
    search('nowhere')
    check('workspace: no results still permits Add', [keys(), !!find(popup(), 'workspace.add')], [[], true])
    press('Escape')
    check('workspace: Escape clears search before dismissing', keys(), [null, 'a', 'home', 'b'])
    press('ArrowUp')
    check('workspace: arrows wrap to last result', row('b').props.highlighted, true)
    press('Escape')
    check('workspace: closing restores trigger focus', [popup(), anchor.focused], [null, true])
    mount()
    check('workspace: combined choice survives restart', rows(), ['one', 'two'])
    start()
    check('workspace: new session picker uses only included workspaces', keys(), ['a', 'b'])
    check('workspace: target selection keeps directory and activity visible together',
      [css(row('a'), 'ts-ws-path').length, css(row('a'), 'ts-ws-activity').length, !!find(popup(), 'workspace.clear')],
      [1, 1, false])
    rowEvents('b').onPointerMove?.()
    rowEvents('b').onPointerLeave?.()
    check('workspace: leaving a new-session destination clears its highlight', [highlights(), activeResult()], [[], undefined])
    search('admin')
    check('workspace: typing restores the first matching destination', highlights(), [rowEvents('b').id])
    search('')
    pick('a')
    check('workspace: multi-selection survives new session', [starts, rows()], [['b', 'a'], ['one', 'two']])
    open()
    pick('b', true)
    check('workspace: reducing scope writes v1 format', saved(filterKey), { workspaceId: 'a' })
    pick('a', true)
    check('workspace: removing last choice resets to all', rows(), ids.slice().sort())
    check('workspace: unfiltered picker keeps editing on workspace icons only',
      [!!find(row('a'), 'workspace.style'), css(popup(), 'ts-ws-footer-end').length, scope().props['data-active']],
      [true, 0, false])
    const addButton = css(footer(), 'ts-ws-add')[0]
    check('workspace: the folder hint is part of the only footer button with a single tab stop',
      [elements(footer(), n => n.type === 'button').length, addButton.props['aria-label'],
        css(addButton, 'ts-ws-add-hint')[0].children.includes('workspace.chooseFolder')],
      [1, 'workspace.add', true])
    find(row('a'), 'workspace.unpin').props.onClick()
    check('workspace: unpin restores default order', keys(), [null, 'home', 'a', 'b'])
    find(row('b'), 'workspace.pin').props.onClick()
    mount()
    open()
    check('workspace: pin order survives restart', keys(), [null, 'b', 'home', 'a'])
    find(row('a'), 'workspace.edit').props.onClick()
    check('workspace: opens Host folder editor on the exact id', [edits, popup()], [['a'], null])

    open()
    rowEvents('a').onPointerMove?.()
    find(row('a'), 'workspace.style').props.onClick()
    const field = () => css(popup(), 'ts-style-name')[0]
    const draft = value => field().props.onChange({ target: { value } })
    draft('Discarded')
    find(popup(), 'blue').props.onClick()
    check('workspace: a draft cannot rename on blur', typeof field().props.onBlur, 'undefined')
    press('Escape')
    check('workspace: Escape discards name and color', [renames, saved(stylesKey).a], [[], original])
    check('workspace: reopening the grid after editing does not restore a stale hover', [highlights(), activeResult()], [[], undefined])
    press('ArrowDown')
    press('ArrowUp')
    press('F10', { shiftKey: true })
    draft('  New title  ')
    find(popup(), 'blue').props.onClick()
    await find(popup(), 'style.save').props.onClick()
    const edited = { ...original, color: 'blue' }
    check('workspace: explicit save commits trimmed name and identity',
      [renames, saved(stylesKey).a], [[['a', 'New title']], edited])
    check('workspace: editing via Shift+F10 preserves the keyboard target', highlights(), [rowEvents('a').id])
    created = first
    await find(popup(), 'workspace.add').props.onClick()
    check('workspace: picking an existing directory keeps custom identity and does not start',
      [saved(stylesKey).a, rows(), starts], [edited, ['one'], ['b', 'a']])
    open()
    created = null
    await find(popup(), 'workspace.add').props.onClick()
    check('workspace: canceled directory picker preserves scope', saved(filterKey), { workspaceId: 'a' })
    open()
    find(row('a'), 'workspace.style').props.onClick()
    check('workspace: icon edits the selected id, including same-name workspaces',
      [field().props.value, find(popup(), 'blue').props['aria-pressed']], ['Frontend', 'true'])
    press('Escape')
    find(popup(), 'workspace.clear').props.onClick()
    check('workspace: footer clear closes the picker and restores all workspaces',
      [popup(), saved(filterKey)], [null, { workspaceId: null }])
    mount()
    start()
    created = { workspaceId: 'new', path: 'D:\\new', sessionIds: [] }
    await find(popup(), 'workspace.add').props.onClick()
    sidebar()
    check('workspace: add and start survives a delayed delivered snapshot',
      [saved(filterKey), !!saved(stylesKey).new, starts.at(-1)], [{ workspaceId: 'new' }, true, 'new'])
    check('workspace: pending creation shows its empty scope without flashing All',
      [rows(), scope().props['aria-label']], [[], 'workspace.filter · new'])
    check('empty: a new workspace keeps the first-session message', emptyTitle(sidebar()), 'empty.workspace')
    state.items = [...state.items, created]
    check('workspace: newly delivered empty workspace remains selected', rows(), [])
    open()
    pick('b', true)
    state.items = [first, created]
    check('workspace: deletion preserves remaining choice and drops only stale pins',
      [rows(), saved(filterKey), saved(pinsKey)], [[], { workspaceId: 'new' }, []])
    state.items = [first]
    sidebar()
    check('workspace: removing the last selected workspace clears its filter and style',
      [saved(filterKey), saved(stylesKey)], [{ workspaceId: null }, { a: edited }])

    mount()
    state.items = [first, { ...second, path: first.path }, home]
    overrides.useWorkspaceAccess = id => id !== 'b'
    open()
    check('workspace: same title and same physical path keep distinct identity',
      [row('a').props.row.suffix, row('b').props.row.suffix], ['a', 'b'])
    check('workspace: row without rename access has no native edit action', !!find(row('b'), 'workspace.edit'), false)
    find(row('b'), 'workspace.style').props.onClick()
    check('workspace: unavailable rename keeps local appearance editing', [field().props.readOnly,
      !!find(popup(), 'blue')], [true, true])
    press('Escape')
    overrides.renameWorkspace = async () => { throw new Error('simulated refusal') }
    find(row('a'), 'workspace.style').props.onClick()
    draft('Retry me')
    find(popup(), 'orange').props.onClick()
    const warn = console.warn
    try {
      console.warn = () => {}
      await find(popup(), 'style.save').props.onClick()
    } finally {
      console.warn = warn
    }
    check('workspace: failed rename keeps the draft, reports error and does not commit style',
      [field().props.value, elements(popup(), n => n.props?.role === 'alert')[0].children[0], saved(stylesKey).a],
      ['Retry me', 'error.rename', edited])
    find(popup(), 'style.cancel').props.onClick()
    find(popup(), 'workspace.multi').props.onClick()
    pick('a')
    pick('b')
    check('workspace: explicit multi-select scopes identical workspace names by id', rows(), ['one', 'two'])
    find(popup(), 'style.done').props.onClick()
    css(sidebar(), 'ts-search-input')[0].props.onChange({ target: { value: 'Frontend' } })
    check('workspace: session search uses the DSH title and current scope', rows(), ['one', 'two'])
    open()
    find(row('home'), 'workspace.newSession').props.onClick()
    check('workspace: inline plus expands scope and clears search so the new draft is visible',
      [starts.at(-1), rows(), css(sidebar(), 'ts-search-input')[0].props.value], ['home', ids.slice().sort(), ''])
    open()
    pick(null)
    check('workspace: All clears the scope', [popup(), saved(filterKey)], [null, { workspaceId: null }])

    open()
    pick('home')
    check('workspace: default scope has no appearance shortcut', [scope().children[0].props.identity.icon,
      typeof scope().props.onContextMenu, typeof scope().props.onKeyDown], ['queue-outline', 'undefined', 'undefined'])
    open()
    check('workspace: default selection shows neither an edit action nor a redundant count',
      [!!find(css(popup(), 'ts-ws-footer')[0], 'workspace.style'), selectionCount()], [false, 0])
    find(popup(), 'workspace.multi').props.onClick()
    check('workspace: one selected is useful in explicit multi-select mode', selectionCount(), 1)
    find(popup(), 'style.done').props.onClick()
    open()
    pick('a')
    anchor.focused = false
    scope().props.onKeyDown({ ...triggerEvent, key: 'F10', shiftKey: true })
    find(popup(), 'orange').props.onClick()
    press('Escape')
    check('workspace: Escape from the toolbar editor closes directly and restores focus without saving',
      [popup(), saved(stylesKey).a, anchor.focused], [null, edited, true])
    scope().props.onContextMenu(triggerEvent)
    find(popup(), 'globe-outline').props.onClick()
    find(popup(), 'violet').props.onClick()
    await find(popup(), 'style.save').props.onClick()
    const appearance = { icon: 'globe-outline', color: 'violet' }
    check('workspace: right-click editor updates only the selected identity',
      [popup(), scope().children[0].props.identity, saved(stylesKey), saved(filterKey)],
      [null, appearance, { a: appearance }, { workspaceId: 'a' }])
    mount()
    check('workspace: toolbar identity survives remount', scope().children[0].props.identity, appearance)

    const more = {
      snooze: {}, done: {}, quiet: { updatedAt: old }, pinned: { updatedAt: old },
      draft: { blank: true, retainedBy: { mainView: 1 } }, hidden: {}, child: { origin: 'subagent' },
    }
    for (const [id, props] of Object.entries(more)) {
      list.ids.push(id)
      list.byId[id] = { displayTitle: id, updatedAt: recent, ...props }
    }
    state.items = [{ ...first, sessionIds: ['one', ...Object.keys(more)] }, second, home, created]
    state.archivedSessionIds = ['hidden']
    state.pinnedSessionIds = ['pinned']
    store.set(lifecycleKey, JSON.stringify({ snooze: { snooze: { until: future, at: recent } }, done: { settledAt: recent } }))
    const statuses = new Map([['one', { running: true }], ['two', { running: true, pendingInteraction: true }],
      ['three', { completionUnread: true }]])
    overrides.useSessionStatus = select => select(statuses)
    const counts = (values = {}) => ({ review: 0, idle: 0, running: 0, snoozed: 0, settled: 0, ...values })
    const stats = id => row(id).props.activity
    const reviewText = node => css(node, 'ts-ws-review').map(n => n.children[0])
    const footerReviews = () => reviewText(css(popup(), 'ts-ws-footer')[0])
    mount()
    list.phase = 'pending'
    open()
    check('workspace: loading sessions show no placeholder counts', css(popup(), 'ts-ws-activity').length, 0)
    state.phase = 'pending'
    list.phase = 'ready'
    check('workspace: loading membership suppresses misleading totals', stats(null), undefined)
    state.phase = 'ready'
    check('workspace: pinned idle and running sessions are separate, drafts, archived and subagents excluded',
      stats('a'), counts({ idle: 1, running: 1, snoozed: 1, settled: 2 }))
    check('workspace: untyped pending interactions and unread completions count as idle',
      [stats('b'), stats('home'), stats('new')], [counts({ idle: 1 }), counts({ idle: 1 }), counts()])
    check('workspace: all includes sessions outside the current filter',
      stats(null), counts({ idle: 3, running: 1, snoozed: 1, settled: 2 }))
    check('workspace: old untyped pending and unread flags do not create false reviews',
      [reviewText(row(null)), footerReviews()], [[], []])
    const approval = { running: true, pendingInteraction: { kind: 'approval' } }
    statuses.set('two', approval)
    statuses.set('three', { pendingInteraction: { kind: 'question' } })
    for (const id of ['child', 'hidden', 'draft']) statuses.set(id, approval)
    check('workspace: approvals override running and ordinary questions are idle',
      [stats('b'), stats('home'), stats(null)], [counts({ review: 1 }), counts({ idle: 1 }),
        counts({ review: 1, idle: 2, running: 1, snoozed: 1, settled: 2 })])
    check('workspace: a review outside the selection appears on its row and All only',
      [reviewText(row('b')), reviewText(row(null)), footerReviews()], [['workspace.review 1'], ['workspace.review 1'], []])
    statuses.set('pinned', { pendingInteraction: { kind: 'plan-review' } })
    overrides.t = translate('zh')
    check('workspace: a plan review counts once, with a scope summary and accessible details',
      [stats('a'), footerReviews(), css(row('a'), 'ts-ws-select')[0].props.title.includes('操作审批和计划审阅')],
      [counts({ review: 1, running: 1, snoozed: 1, settled: 2 }), ['待审核 1'], true])
    check('workspace: show only nonzero categories in review, idle, running order',
      [activityLabels('a'), activityLabels(null), activityLabels('new')],
      [['待审核 1', '进行中 1'], ['待审核 2', '空闲 1', '进行中 1'], ['暂无活跃会话']])
    check('workspace: tooltip and accessible row omit the active total but retain parked counts',
      [css(row(null), 'ts-ws-select')[0].props.title, rowEvents(null)['aria-label']].map(label =>
        !label.includes('活跃') && label.includes('待审核 2 · 空闲 1 · 进行中 1 · 稍后提醒 1 · 已收尾 2')), [true, true])
    statuses.set('pinned', { running: true })
    check('workspace: several running sessions share one count', activityLabels('a'), ['进行中 2'])
    statuses.set('pinned', { pendingInteraction: { kind: 'plan-review' } })
    statuses.set('one', approval)
    check('workspace: all awaiting review uses one number and preserves the numeric footer',
      [activityLabels('a'), footerReviews()], [['待审核 2'], ['待审核 2']])
    overrides.t = translate('en')
    check('workspace: English uses a single review count',
      [activityLabels('a'), activityLabels('b')], [['To review 2'], ['To review 1']])
    statuses.set('one', { running: true })
    check('workspace: English uses three exclusive statuses',
      activityLabels(null), ['To review 2', 'Idle 1', 'Running 1'])
    delete overrides.t
    pick('b', true)
    search('shared')
    check('workspace: a directory query cannot hide reviews in a multi-selection footer',
      [keys(), footerReviews()], [['a'], ['workspace.review 2']])
    check('workspace: condensed add button retains the full accessible action in a busy footer',
      [find(footer(), 'workspace.add').children.includes('workspace.addShort'),
        find(footer(), 'workspace.add').props['aria-label'], css(footer(), 'ts-ws-add-hint').length],
      [true, 'workspace.add', 0])
    search('')
    pick('a', true)
    pick('b', true)
    check('workspace: no filter summarizes all reviews', [stats(null).review, footerReviews()], [2, ['workspace.review 2']])
    check('workspace: review total takes the hint slot and stays outside the add button',
      [css(footer(), 'ts-ws-add-hint').length, reviewText(css(footer(), 'ts-ws-add')[0])], [0, []])
    find(popup(), 'workspace.multi').props.onClick()
    check('workspace: entering multi-select with no filter keeps the total without a zero selection label',
      [selectionCount(), footerReviews()], [0, ['workspace.review 2']])
    find(popup(), 'style.done').props.onClick()
    start()
    check('workspace: new session picker shows review counts on rows without a filter summary',
      [reviewText(row('b')), footerReviews(), !!find(popup(), 'workspace.clear')], [['workspace.review 1'], [], false])
    check('workspace: destination picker also uses the full add button',
      css(find(footer(), 'workspace.add'), 'ts-ws-add-hint').length, 1)
    press('Escape')
    open()
    pick('a', true)
    statuses.delete('pinned')
    check('workspace: resolved reviews move back to idle and vanish from the footer',
      [stats('a'), reviewText(row('a')), footerReviews()],
      [counts({ idle: 1, running: 1, snoozed: 1, settled: 2 }), [], []])
    overrides.t = translate('zh')
    check('workspace: compact idle and running text, detailed hint and accessible row',
      [activityLabels('a'), css(row('b'), 'ts-ws-running').length, css(row('a'), 'ts-ws-select')[0].props.title.split('\n')[1],
        rowEvents('a')['aria-label'].includes('已收尾 2')],
      [['空闲 1', '进行中 1'], 0, '空闲 1 · 进行中 1 · 稍后提醒 1 · 已收尾 2', true])
    delete overrides.t
    press('Escape')
    css(sidebar(), 'ts-search-input')[0].props.onChange({ target: { value: 'no matches' } })
    open()
    search('shared')
    check('workspace: session and directory searches leave metrics unchanged', [keys(), stats('a')],
      [['a'], counts({ idle: 1, running: 1, snoozed: 1, settled: 2 })])
    statuses.set('one', { running: false, completionUnread: true })
    statuses.set('snooze', { completionUnread: true })
    check('workspace: completion and early wake refresh counts before the queue animation ends',
      stats('a'), counts({ idle: 3, settled: 2 }))
    statuses.set('two', { running: true })
    statuses.set('done', { running: true })
    search('')
    check('workspace: approval and reopening refresh all totals even outside the filter',
      [stats('a'), stats('b'), stats(null)], [counts({ idle: 3, running: 1, settled: 1 }),
        counts({ running: 1 }), counts({ idle: 4, running: 2, settled: 1 })])
    mount()
    open()
    check('workspace: totals after remount are derived from restored lifecycle and current status',
      stats(null), counts({ idle: 4, running: 2, settled: 1 }))
    state.items = Array.from({ length: 10 }, (_, i) => ({ workspaceId: 'project-' + i, title: 'Project ' + i, sessionIds: [] }))
    legacy('filter', { workspaceId: null, workspaceIds: state.items.map(item => item.workspaceId) })
    overrides.t = (key, vars) => key === 'workspace.selected' ? key + ' ' + vars.count : key
    mount()
    open()
    check('workspace: ten selections cap only the visual badge, preserving exact accessible and menu counts',
      [css(scope(), 'ts-scope-count')[0].children[0], scope().props['aria-label'],
        css(popup(), 'ts-ws-footer-end')[0].children[0].children[0]],
      ['9+', 'workspace.filter · workspace.selected 10', 'workspace.selected 10'])
  } finally {
    delete win.setTimeout
    delete win.clearTimeout
    delete win.setInterval
    delete win.clearInterval
    store.clear()
  }
}

testWorkspaces().then(() => {
  for (const dispose of disposers.reverse()) dispose()
  check('styles: no stylesheet left after unload', styles.size, 0)
  if (failures > 0) {
    console.error('\n' + failures + ' check(s) failed')
    process.exitCode = 1
  } else {
    console.log('\nall checks passed (' + file + ')')
  }
}).catch(error => {
  console.error(error)
  process.exitCode = 1
})
