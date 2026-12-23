#!/usr/bin/env node
// Offline checks for plugins/thread-shelves/client.js.
//
//   node tests/thread-shelves.test.cjs [client.js]
//
// 1. Loads the bundle through a stub `window.__ModuleLoader__` with a stub
//    React, proving the module scope still evaluates and that `apply()`
//    registers exactly one `sidebar.workspaces` slot (priority -1000) without
//    resolving services eagerly or touching localStorage at load time.
// 2. Exercises the persist-cleanup predicates behind the shelves. The
//    regression they guard is real: before the SessionListPhase gate, every
//    desktop restart pruned `dsh.thread-shelves.settled.v1` while `byId` was
//    still empty, so settled threads came back as Active.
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
const doc = {
  addEventListener() {},
  removeEventListener() {},
  hidden: false,
  visibilityState: 'visible',
  body: { appendChild() {}, removeChild() {} },
  documentElement: { style: {} },
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } }),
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
const ctx = {
  effect(run) {
    const dispose = run()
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

/* ---- 3. cleanup predicates -------------------------------------------- */

const { settlePruneIds, snoozePruneIds, vanishedIds, sessionMenuTarget } = mod.__test
check('menu: pure target helper matches the rendered target',
  sessionMenuTarget({ id: 'session-one', blank: false, summary: { displayTitle: 'First thread' } }),
  { kind: 'session', value: { sessionId: 'session-one', displayTitle: 'First thread' } })
check('menu: blank target helper returns undefined', sessionMenuTarget({ id: 'draft', blank: true, summary: {} }), undefined)
const NOW = 1_000_000

// Startup window: no list pull yet, so an empty catalog prunes nothing.
check('settle: pending keeps stamps', settlePruneIds({ a: 100 }, {}, false), [])
check('settle: pending keeps expired-looking stamps', settlePruneIds({ a: 1 }, {}, false), [])
check('snooze: pending keeps manual hold', snoozePruneIds({ a: { until: 0, at: 10 } }, {}, NOW, false).stale, [])
check('snooze: pending keeps timer hold', snoozePruneIds({ a: { until: NOW + 5, at: 10 } }, {}, NOW, false).stale, [])
check('keptActive: pending keeps ids', vanishedIds({ a: 1 }, {}, false), [])
check('woke: pending keeps markers', vanishedIds({ a: 1 }, {}, false), [])

// The first successful catalog pull has arrived.
check('settle: ready preserves a missing session', settlePruneIds({ a: 100, b: 200 }, { b: { updatedAt: 200 } }, true), [])
check('settle: ready keeps settled row', settlePruneIds({ a: 100 }, { a: { updatedAt: 100 } }, true), [])
check('settle: ready keeps older activity', settlePruneIds({ a: 100 }, { a: { updatedAt: 99 } }, true), [])
check('settle: ready reopens on new activity', settlePruneIds({ a: 100 }, { a: { updatedAt: 101 } }, true), ['a'])
check('settle: missing updatedAt is zero', settlePruneIds({ a: 0 }, { a: {} }, true), [])
check('keptActive: ready prunes vanished', vanishedIds({ a: 1, b: 2 }, { b: { updatedAt: 1 } }, true), ['a'])
check('woke: ready prunes vanished', vanishedIds({ a: 1 }, {}, true), ['a'])

// Snoozes: timer expiry wakes the row; manual holds only react to activity.
const timerLive = snoozePruneIds({ a: { until: NOW + 1, at: 5 } }, { a: { updatedAt: 5 } }, NOW, true)
check('snooze: running timer kept', timerLive, { stale: [], expired: [] })
const timerDone = snoozePruneIds({ a: { until: NOW - 1, at: 5 } }, { a: { updatedAt: 5 } }, NOW, true)
check('snooze: elapsed timer wakes', timerDone, { stale: ['a'], expired: ['a'] })
const timerGone = snoozePruneIds({ a: { until: NOW - 1, at: 5 } }, {}, NOW, true)
check('snooze: elapsed timer for vanished row', timerGone, { stale: ['a'], expired: [] })
const timerGonePending = snoozePruneIds({ a: { until: NOW - 1, at: 5 } }, {}, NOW, false)
check('snooze: elapsed timer still expires while pending', timerGonePending, { stale: ['a'], expired: [] })
check('snooze: manual hold survives restart', snoozePruneIds({ a: { until: 0, at: NOW - 10_000 } }, {}, NOW, false), { stale: [], expired: [] })
check('snooze: manual hold survives old activity', snoozePruneIds({ a: { until: 0, at: NOW } }, { a: { updatedAt: NOW - 1 } }, NOW, true), { stale: [], expired: [] })
check('snooze: manual hold wakes on activity', snoozePruneIds({ a: { until: 0, at: NOW } }, { a: { updatedAt: NOW + 1 } }, NOW, true), { stale: ['a'], expired: [] })
check('snooze: manual hold pruned when vanished', snoozePruneIds({ a: { until: 0, at: NOW } }, {}, NOW, true), { stale: ['a'], expired: [] })
check('snooze: legacy manual zero kept', snoozePruneIds({ a: 0 }, {}, NOW, true), { stale: [], expired: [] })
check('snooze: legacy timestamp expires', snoozePruneIds({ a: NOW - 1 }, {}, NOW, true), { stale: ['a'], expired: ['a'] })
check('snooze: malformed record dropped', snoozePruneIds({ a: null }, { a: {} }, NOW, true), { stale: ['a'], expired: [] })

/* ---- 4. the restart scenario, end to end ------------------------------ */

// A persisted settle map for a Session that is absent until the pull lands.
const settled = { 'session-593f4dea': 1_796_483_074_924 }
const mountPending = settlePruneIds(settled, {}, false)
check('restart: mount before pull keeps every stamp', mountPending, [])
const afterPull = settlePruneIds(settled, { 'session-593f4dea': { updatedAt: 1_796_400_000_000 } }, true)
check('restart: stamp survives the first ready snapshot', afterPull, [])
// A ready list can still omit a Session that appears in a later snapshot.
const returningId = 'session-returning'
const partialReady = { 'session-593f4dea': { updatedAt: 1_796_400_000_000 } }
const stamps = { ...settled, [returningId]: NOW }
for (const id of settlePruneIds(stamps, partialReady, true)) delete stamps[id]
check('restart: a partial ready catalog retains stamps outside it', stamps[returningId], NOW)
const afterReturn = {
  ...partialReady,
  [returningId]: { updatedAt: NOW - 1 },
}
check('restart: the returning Session keeps its stamp', settlePruneIds(stamps, afterReturn, true), [])
const withNewActivity = { ...afterReturn, [returningId]: { updatedAt: NOW + 1 } }
check('restart: genuine activity still clears the returning stamp',
  settlePruneIds(stamps, withNewActivity, true), [returningId])

if (failures > 0) {
  console.error('\n' + failures + ' check(s) failed')
  process.exitCode = 1
} else {
  console.log('\nall checks passed (' + file + ')')
}
