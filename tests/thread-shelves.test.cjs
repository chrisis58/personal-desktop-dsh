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
  useSyncExternalStore: () => undefined,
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
check('inject list', mod.inject, ['slots', 'locale', 'sessions', 'workspaces', 'uiWorkspace'])
check('no storage write at load', [...store.keys()], [])

const registrations = []
const disposers = []
const ctx = {
  effect(run) {
    const dispose = run()
    if (typeof dispose === 'function') disposers.push(dispose)
    return () => { if (typeof dispose === 'function') dispose() }
  },
  locale: { register: () => () => {}, bind: () => (key) => key },
  slots: {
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
const tree = registrations[0].component({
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
function mountSidebar(attachQueues) {
  const slots = []
  let cursor, effects
  const hooks = {
    ...React,
    useState(init) {
      const i = cursor++
      if (i === slots.length) slots.push(typeof init === 'function' ? init() : init)
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value }]
    },
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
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
  return function render({ phase = 'ready', present = true, updatedAt = old, status = {}, turn, pinned = false, archived = false } = {}) {
    cursor = 0
    effects = []
    const id = 'session-one'
    const list = { phase, ids: present ? [id] : [], byId: present ? { [id]: { ...sessionList.byId[id], updatedAt } } : {} }
    reading = turn === undefined ? undefined : { ready: true, items: { [id]: { completedTurn: turn } } }
    const output = component({
      ...options.inject(),
      useSessions: select => select(list),
      useSessionStatus: select => select(new Map([[id, status]])),
      useWorkspaces: select => select({ ...workspaceState, pinnedSessionIds: pinned ? [id] : [], archivedSessionIds: archived ? [id] : [] }),
      open() {}, t: key => key, wide: true,
    })
    if (attachQueues) attachQueues(output)
    const cleanups = effects.map(effect => effect()).filter(fn => typeof fn === 'function')
    const row = elements(output, node => node.props?.className === 'ts-row')[0]
    return {
      unmount() { for (const fn of cleanups) fn() },
      shelf: row?.props['data-shelf'],
      busy: row?.props['data-busy'],
      action(name) {
        const button = elements(row, node => node.props?.title === 'action.' + name)[0]
        button.props.onClick({ stopPropagation() {}, currentTarget: { getBoundingClientRect: () => ({ right: 40, bottom: 40 }) } })
      },
      choose(until) { elements(output, node => node.props?.onSnooze)[0].props.onSnooze(until) },
      visit() { elements(row, node => node.props?.className === 'ts-open')[0].props.onClick() },
    }
  }
}

const id = 'session-one'
const record = () => persisted()[id]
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
    for (const name of ['ts-main', 'ts-active-queue', 'ts-working-group']) {
      const [queue] = elements(output, node => node.props?.className === name)
      queue.props.ref.current = {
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

for (const dispose of disposers.reverse()) dispose()
check('styles: no stylesheet left after unload', styles.size, 0)

if (failures > 0) {
  console.error('\n' + failures + ' check(s) failed')
  process.exitCode = 1
} else {
  console.log('\nall checks passed (' + file + ')')
}
