import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply, createBoard } from '../plugins/task-board/index.js'

const require = createRequire(import.meta.url)
const files = new Map()
const window = {
  __ModuleLoader__: { load: entry => files.set(entry.id, entry.factory) },
  localStorage: { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value) },
}
const records = new Map()
for (const name of ['thread-shelves', 'task-board']) {
  const code = await readFile(new URL('../plugins/' + name + '/client.js', import.meta.url), 'utf8')
  new Function('window', code)(window)
}
const plugin = files.get('@local/task-board')(() => ({}))
const { summarize, link } = plugin.__test
const draft = { title: 'Board', description: 'test', workspaceId: 'w', sessionIds: [] }
const makeTable = () => {
  const map = new Map()
  map.put = (key, value) => map.set(key, value)
  return map
}

test('only explicit tasks persist, revisions reject lost updates, delete leaves other links intact', async () => {
  const table = makeTable()
  const board = createBoard(table)
  assert.deepEqual(board.list(), [])
  const { tasks: [first] } = await board.write({ action: 'create', task: draft })
  assert.deepEqual(first.sessionIds, [])
  const linked = link(link(first, 'a'), 'a')
  assert.deepEqual(linked.sessionIds, ['a'])
  const [saved, stale] = await Promise.all([
    board.write({ action: 'save', task: linked }),
    board.write({ action: 'delete', task: first }),
  ])
  assert.equal(stale.status, 409)
  const current = saved.tasks[0]
  assert.deepEqual(createBoard(table).list(), [current])
  assert.equal((await board.write({ action: 'save', task: { ...current, workspaceId: 'other' } })).status, 400)
  await board.write({ action: 'create', task: link(draft, 'a') })
  const result = await board.write({ action: 'delete', task: current })
  assert.equal(result.tasks.length, 1)
  assert.deepEqual(result.tasks[0].sessionIds, ['a'])
  for (const invalid of [{ title: ' ' }, { sessionIds: [null] }, { workspaceId: '' }]) {
    assert.equal((await board.write({ action: 'create', task: { ...draft, ...invalid } })).status, 400)
  }
  assert.equal(board.list().length, 1)
})

test('commit failure does not poison subsequent requests', async () => {
  const table = makeTable()
  const board = createBoard(table)
  const put = table.put
  table.put = () => { throw new Error('disk') }
  await assert.rejects(board.write({ action: 'create', task: draft }), /disk/)
  assert.deepEqual(board.list(), [])
  table.put = put
  assert.equal((await board.write({ action: 'create', task: draft })).status, 200)
})

test('lane precedence, partial startup and archive never mutate membership', () => {
  const rows = new Map(['active', 'working', 'snoozed', 'settled', 'archived'].map(state =>
    [state, { state, workspaceId: 'w' }]))
  const lane = (...sessionIds) => summarize({ ...draft, sessionIds }, rows).lane
  assert.equal(lane(), 'active')
  assert.equal(lane('working', 'active'), 'active')
  assert.equal(lane('snoozed', 'working', 'settled'), 'working')
  assert.equal(lane('settled', 'snoozed'), 'snoozed')
  assert.equal(lane('archived', 'settled'), 'settled')
  assert.equal(lane('archived'), 'active')
  const task = { ...draft, sessionIds: ['settled', 'later'] }
  assert.equal(summarize(task, rows).counts.missing, 1)
  assert.equal(summarize(task, rows).lane, 'active')
  rows.set('later', { state: 'settled', workspaceId: 'elsewhere' })
  assert.equal(summarize(task, rows).lane, 'active')
  rows.set('later', { state: 'settled', workspaceId: 'w' })
  assert.equal(summarize(task, rows).lane, 'settled')
})

function slots() {
  const entries = new Map()
  return {
    entries, inject: (_, fn) => fn(),
    register: (options, fn) => entries.set(options.name, { options, fn }),
  }
}
// Host stores can be class instances. Both methods need their receiver.
const observable = value => ({
  value, listeners: new Set(),
  getSnapshot() { return this.value },
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) },
})
const locale = { bind: () => key => key }
test('board consumes live shelf API with the sidebar unmounted, including guarded actions and reload', () => {
  records.clear()
  const workspace = { phase: 'ready', items: [{ workspaceId: 'w', sessionIds: ['a', 'b', 'child'] }],
    archivedSessionIds: [], pinnedSessionIds: [] }
  const byId = { a: { updatedAt: Date.now(), displayTitle: 'First' },
    b: { updatedAt: 1 }, child: { origin: 'subagent' } }
  const status = { running: true }
  const statuses = { ...observable(new Map([['a', status]])), reading: { state: observable({ ready: false }) } }
  const opened = []
  function mount() {
    const hooks = {
      useState: init => [init(), () => {}], useCallback: fn => fn, useMemo: fn => fn(),
      useSyncExternalStore: (_, read) => read(), useRef: current => ({ current }),
      useEffect() {}, useLayoutEffect: fn => fn(),
    }
    const ctx = {
      provide(name, api) { this[name] = api }, effect() {}, slots: slots(), locale,
      get(name) { assert.equal(name, 'uiSession.sessionStatus'); return statuses },
      sessions: { list: observable({ phase: 'ready', byId }) }, workspaces: { list: observable(workspace) },
      uiWorkspace: { openSession: id => opened.push(id) },
    }
    files.get('@local/thread-shelves')(() => hooks).apply(ctx)
    return ctx.threadShelves.useCatalog
  }
  const read = mount()
  const state = id => read().rows.get(id)?.state
  assert.equal(state('a'), 'working')
  assert.equal(state('b'), 'settled')
  assert.equal(state('child'), undefined)
  status.pendingInteraction = { kind: 'approval' }
  assert.equal(state('a'), 'active')
  read().change('a', 'settle')
  assert.equal(state('a'), 'active')
  status.running = false
  status.pendingInteraction = undefined
  assert.equal(state('a'), 'active')
  read().change('a', 'settle')
  assert.equal(mount()().rows.get('a').state, 'settled')
  read().change('a', 'unsettle')
  read().change('a', 'snooze', 0)
  assert.equal(state('a'), 'snoozed')
  read().change('a', 'wake')
  assert.equal(state('a'), 'active')
  workspace.archivedSessionIds.push('a')
  assert.equal(state('a'), 'archived')
  workspace.archivedSessionIds.pop()
  read().open('a')
  assert.deepEqual(opened, ['a'])
})

function mountMenu(contextMenus) {
  const selected = []
  const registry = slots()
  let dispose
  const entry = files.get('@local/task-board')(() => ({
    createElement: (type, props) => ({ type, props }),
  }))
  assert.ok(entry.inject.includes('contextMenus'))
  entry.apply({
    slots: registry, contextMenus, locale: { ...locale, ...observable('zh') },
    workspaces: { list: observable({ archivedSessionIds: ['archived'] }) },
    effect(fn, label) { if (label === 'task-board: session menu') dispose = fn() },
    threadShelves: { useWorkspaceList() {}, useCatalog() {} },
    layout: { selectPanel: id => selected.push(id) },
  })
  return { selected, entries: registry.entries, dispose }
}

test('dialog and cards have a solid fallback if the host changes its theme variables', () => {
  const { CSS } = plugin.__test
  assert.match(CSS, /--tb-surface:\s*var\(--dsw-alias-bg-layer-2,\s*var\(--dsw-alias-bg-base,\s*Canvas\)\)/)
  for (const selector of ['.tb-modal', '.tb-card']) {
    const rules = CSS.split(selector + ' {').slice(1).map(block => block.split('}')[0])
    assert.ok(rules.some(rule => rule.includes('background: var(--tb-surface)')), selector)
  }
})

test('installed DSH defines the Task Board colors in both light and dark themes',
  { skip: !process.env.DSH_INSTALL_DIR }, async () => {
    const theme = await readFile(join(process.env.DSH_INSTALL_DIR,
      '../dsh-client-ui-theme/src/styles/design-platform.css'), 'utf8')
    const tokens = new Set(plugin.__test.CSS.match(/--dsw-alias-[\w-]+/g))
    for (const token of tokens) assert.ok(theme.split(token + ':').length >= 3, token)
  })

test('Add to task is a native session action with a matching glyph, never a raw button', () => {
  let contribution
  const { selected, entries, dispose } = mountMenu({
    register(input) { contribution = input; return () => { contribution = undefined } },
  })
  for (const name of ['sidebarCompact.page', 'sidebarCompact.column', 'sidebar.panellist', 'main']) {
    const { options } = entries.get(name)
    assert.equal(options.key ?? options.id, 'local-task-board')
  }
  assert.equal(entries.has('sidebar.workspaces.session.menu.item'), false)
  assert.equal(contribution.target, 'session')
  assert.ok(contribution.order > 450 && contribution.order < 600)
  assert.deepEqual(contribution.resolve({ sessionId: 'archived', displayTitle: 'Archived' }), [])
  const [action] = contribution.resolve({ sessionId: 'first', displayTitle: 'First' })
  const icon = entries.get('contextMenu.icon')
  assert.equal(action.label, 'menu')
  assert.equal(action.icon.key, icon.options.key)
  assert.equal(icon.fn().type, entries.get('sidebar.panellist').fn)
  assert.equal(icon.fn().props.size, 14)
  assert.deepEqual(selected, [])
  action.run()
  assert.deepEqual(selected, ['local-task-board'])
  dispose()
  assert.equal(contribution, undefined)
})

test('installed DSH menu registry resolves, selects once and withdraws the task action',
  { skip: !process.env.DSH_INSTALL_DIR }, async () => {
    const previous = globalThis.window
    const stores = {
      defineStore: () => ({ create: () => ({}) }),
      createSnapshotStore: value => ({ ...observable(value), set(next) { this.value = next } }),
    }
    let api
    try {
      globalThis.window = { __ModuleLoader__: { load(entry) {
        api = entry.factory(name => name === '@deepseek-ai/dsh-client-store' ? stores : {})
      } } }
      require(join(process.env.DSH_INSTALL_DIR, '../dsh-client-ui-context-menu/lib/client.js'))
    } finally {
      if (previous === undefined) delete globalThis.window
      else globalThis.window = previous
    }
    const ctx = {
      locale, effect() {}, provide(name, service) { this[name] = service },
      slots: { registerFactory() {}, provideRoot() {}, inject() {} },
    }
    api.apply(ctx, { resolutionTimeoutMs: { get: () => 1000 } })
    const { selected, dispose } = mountMenu(ctx.contextMenus)
    const target = { kind: 'session', value: { sessionId: 'one', displayTitle: 'One' } }
    const menu = ctx.contextMenus.resolve(target)
    await menu.ready
    const items = menu.source.getSnapshot()
    assert.equal(items.length, 1)
    assert.equal(items[0].icon.key, 'taskBoard.addSession')
    menu.select(items[0].id)
    menu.select(items[0].id)
    assert.deepEqual(selected, ['local-task-board'])
    const next = ctx.contextMenus.resolve(target)
    await next.ready
    dispose()
    assert.deepEqual(next.source.getSnapshot(), [])
    next.dispose()
  })

test('new linked session uses the exact created id and only opens after the save', async () => {
  const events = []
  let resolveRead
  const pending = new Promise(resolve => { resolveRead = resolve })
  const { view, refresh, save } = plugin.__test.controller({
    sessions: { create({ workspaceId }) { events.push(workspaceId); return 'new-id' } },
    uiWorkspace: { openSession(id) { events.push('opened ' + id) } },
  }, async input => {
    if (!input) return pending
    events.push(input.task.sessionIds.join(','))
    return { tasks: [input.task], id: input.task.id }
  })
  const loading = refresh()
  const run = () => save('save', link(draft, 'a'), () => events.push(view.get().busy), true)
  await Promise.all([run(), run()])
  resolveRead({ tasks: [] })
  await loading
  assert.deepEqual(events, ['w', 'a,new-id', false, 'opened new-id'])
  assert.deepEqual(view.get().tasks[0].sessionIds, ['a', 'new-id'])
})

test('failed save leaves the task unchanged and never opens an unrelated session', async () => {
  const { view, save } = plugin.__test.controller({
    sessions: { create: () => 'new-id' }, uiWorkspace: { openSession: assert.fail },
  }, async () => { throw new Error('conflict') })
  await save('save', draft, assert.fail, true)
  assert.equal(view.get().error, 'linkError')
  assert.deepEqual(draft.sessionIds, [])
  await save('save', draft, assert.fail)
  assert.equal(view.get().error, 'conflict')
  assert.equal(view.get().busy, false)
})

test('stale thread-shelves shows an update notice instead of mounting broken views', () => {
  const registry = slots()
  const board = files.get('@local/task-board')(() => ({ createElement: (type, props, ...children) => ({ type, children }) }))
  board.apply({ slots: registry, locale, effect() {}, threadShelves: { useCatalog: assert.fail } })
  assert.equal(registry.entries.get('main').fn().children[1].children[0], 'outdated')
  assert.equal(registry.entries.has('sidebarCompact.column'), false)
})

function checkPanelSources(workspace) {
  // Exercise the actual two plugin entry points, including React's detached
  // external-store callback convention. No desktop or profile is needed.
  const ctx = {
    provide(name, api) { this[name] = api }, effect() {}, slots: slots(), locale,
    sessions: { list: observable({ phase: 'ready', byId: {} }) },
    workspaces: { list: workspace }, get: () => observable(new Map()),
  }
  const hooks = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: init => [typeof init === 'function' ? init() : init, () => {}],
    useCallback: fn => fn, useMemo: fn => fn(), useRef: current => ({ current }),
    useSyncExternalStore(subscribe, read) {
      const snapshot = read()
      const dispose = subscribe(() => {})
      assert.equal(typeof dispose, 'function')
      dispose()
      return snapshot
    },
    useEffect() {}, useLayoutEffect() {},
  }
  for (const id of ['@local/thread-shelves', '@local/task-board']) files.get(id)(() => hooks).apply(ctx)
  const column = ctx.slots.entries.get('sidebarCompact.column').fn()
  assert.equal(column.type, 'nav')
  const main = ctx.slots.entries.get('main').fn()
  assert.equal(main.type, 'section')
  assert.equal(main.children[0].children.at(-1).children[0], '＋ new')
  return { sidebar: ctx.slots.entries.get('sidebarCompact.column').fn,
    main: ctx.slots.entries.get('main').fn, api: ctx.threadShelves }
}

test('workspace navigation shares shelf identity, order and selection across column remounts', () => {
  const key = 'dsh.thread-shelves.workspaces.v1'
  const items = [
    { workspaceId: 'z', path: 'C:\\Projects\\backend\\', sessionIds: [] },
    { workspaceId: 'home', path: 'C:\\DSH\\default-workspace', sessionIds: [] },
    { workspaceId: 'a', path: '/projects/web', displayTitle: 'Frontend', sessionIds: [] },
  ]
  const source = observable({ phase: 'ready', items })
  records.set(key, JSON.stringify({
    home: { icon: 'layers-outline', color: 'blue' },
    a: { icon: 'globe-outline', color: 'teal' },
  }))
  try {
    const { sidebar, main, api } = checkPanelSources(source)
    const [all, , rows] = sidebar().children
    const glyph = row => {
      const icon = row.children[0]
      assert.equal(icon.type, api.WorkspaceIcon)
      return icon.type(icon.props).props
    }
    assert.equal(glyph(all).name, 'enhance-outline')
    assert.equal(all.props['aria-pressed'], true)
    assert.deepEqual(rows.map(row => row.children[1].children[0]), ['workspace.defaultName', 'backend', 'Frontend'])
    assert.deepEqual(rows.map(row => row.props.title), [items[1].path, items[0].path, items[2].path])
    assert.equal(glyph(rows[0]).name, 'queue-outline')
    assert.equal(glyph(rows[0]).color, null)
    assert.equal(glyph(rows[2]).name, 'globe-outline')
    assert.equal(glyph(rows[2]).color, '#3fb8b0')
    assert.equal(rows[1].children[2].children[0], 0)
    assert.deepEqual(items.map(item => item.workspaceId), ['z', 'home', 'a'])

    rows[2].props.onClick()
    const picker = main().children[0].children[1]
    const select = picker.type(picker.props).children[1]
    assert.equal(select.props.value, 'a')
    assert.deepEqual(select.children.at(-1).map(option => option.children[0]), ['workspace.defaultName', 'backend', 'Frontend'])
    select.props.onChange({ target: { value: 'z' } })
    assert.equal(sidebar().children[2][1].props['aria-pressed'], true)
    source.value = { phase: 'ready', items: [items[2]] }
    assert.equal(sidebar().children[0].props['aria-pressed'], true)
    assert.equal(main().children[0].children[1].props.value, '')
    assert.equal(source.listeners.size, 0)
  } finally {
    records.delete(key)
  }
})

test('board and workspace column retain the receiver for snapshot reads and subscriptions', () => {
  const source = observable({ phase: 'ready', items: [{ workspaceId: 'w', sessionIds: [] }] })
  checkPanelSources(source)
  assert.equal(source.listeners.size, 0)
})

test('installed DSH ClientWorkspaceModel works in both panel entries', { skip: !process.env.DSH_INSTALL_DIR }, () => {
  const root = process.env.DSH_INSTALL_DIR
  const previous = globalThis.window
  let api
  try {
    globalThis.window = { __ModuleLoader__: { load(entry) {
      api = entry.factory(name => name === '@deepseek-ai/cordis' ? require(join(root, '../cordis')) : {})
    } } }
    require(join(root, '../dsh-api-workspace-controller/lib/client.js'))
    const model = new api.ClientWorkspaceModel({})
    assert.equal(model.getSnapshot().phase, 'pending')
    checkPanelSources(model)
    model.replaceBaseline({
      items: [{ workspaceId: 'w', displayTitle: 'Work', sessionIds: [] }],
      archivedSessionIds: [], pinnedSessionIds: [],
    })
    assert.equal(model.getSnapshot().phase, 'ready')
    checkPanelSources(model)
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})

function route(storageDomain) {
  let handler
  const dispose = []
  apply({ storageDomain,
    connection: { fetch: { register: route => { handler = route.fetch; return () => {} } } },
    effect(fn) { dispose.push(fn()) },
  })
  return {
    call: input => handler(new Request('http://localhost/api/local-task-board/tasks', {
      method: input ? 'POST' : 'GET', headers: { 'x-task-board': '1' }, body: input && JSON.stringify(input),
    })),
    close: async () => { for (const fn of dispose.reverse()) await fn() },
  }
}

test('host route opens storage lazily, no automatic task creation, disposal closes storage', async () => {
  let opens = 0, closes = 0
  const table = makeTable()
  const api = route({ async open(spec) {
    assert.match(spec.name, /^[a-z][a-z0-9_]*$/)
    opens++
    return { table: () => table, close() { closes++ } }
  } })
  assert.equal(opens, 0)
  await Promise.all([api.call(), api.call()])
  assert.equal(opens, 1)
  assert.equal(table.size, 0)
  assert.equal((await api.call({ action: 'create', task: draft })).status, 200)
  assert.equal(table.size, 1)
  await api.close()
  assert.equal(closes, 1)
  assert.equal((await api.call()).status, 503)
})

test('installed DSH domain and JSON backend survive reopen', { skip: !process.env.DSH_INSTALL_DIR }, async () => {
  const root = process.env.DSH_INSTALL_DIR
  const { DomainFacility, defineDomain } = require(join(root, '../dsh-storage-domain/lib/index.js'))
  const { JsonStorageBackend } = require(join(root, '../dsh-storage-json/lib/index.js'))
  const dir = await mkdtemp(join(tmpdir(), 'dsh-task-board-'))
  function instance() {
    const backend = new JsonStorageBackend(dir)
    const domain = new DomainFacility({ storage: { backend: { get: () => backend } },
      emit() {}, logger: console }, { backend: 'json' })
    return route({ open: spec => domain.open(defineDomain(spec)) })
  }
  try {
    const api = instance()
    const created = await api.call({ action: 'create', task: link(draft, 'a') })
    assert.equal(created.status, 200)
    const { tasks } = await created.json()
    await api.close()
    const restored = instance()
    assert.deepEqual((await (await restored.call()).json()).tasks, tasks)
    await restored.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
