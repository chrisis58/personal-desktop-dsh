import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply, createBoard } from '../plugins/task-board/index.js'
import { progress } from '../plugins/task-board/openspec.js'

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
const { phaseOf, activityOf, link } = plugin.__test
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

test('OpenSpec Markdown separates headings, paragraphs and read-only checklist content', () => {
  const { documentBlocks, inlineParts } = plugin.__test
  const text = ['# Tasks', '', '按顺序推进。', '', '## 1. 基线', '',
    '- [ ] 1.1 设置 `HOME`', '  记录环境', '- [X] 1.2 **检查**', '  * [x] 1.3 复核', '',
    '## 2. 发布', '1. 打包', '2. 归档'].join('\r\n')
  const blocks = documentBlocks(text)
  assert.deepEqual(blocks.map(block => block.tag), ['h1', 'p', 'h2', 'ul', 'h2', 'ol'])
  assert.equal(blocks[2].text, '1. 基线')
  const { items } = blocks[3]
  assert.deepEqual(items.map(item => item.checked), [false, true, true])
  assert.equal(items[2].indent, 1)
  assert.deepEqual(inlineParts(items[0].text), ['1.1 设置 ', { tag: 'code', text: 'HOME' }, '\n记录环境'])
  assert.deepEqual(inlineParts(items[1].text), ['1.2 ', { tag: 'strong', text: '检查' }])
  assert.equal(blocks[5].start, 1)
  assert.equal(blocks[5].items[0].checked, undefined)
  assert.equal(documentBlocks(' \n ').length, 0)
  const compact = '- [x]已完成\n- [] 待办\n- [X](url)\n- [ ]最后一项'
  assert.deepEqual(documentBlocks(compact)[0].items.map(item => item.checked), [true, false, undefined, false])
  assert.deepEqual(progress(compact), { done: 1, total: 3 })
})

test('document preview keeps code examples and HTML inert and preserves table columns', () => {
  const { documentBlocks, inlineParts } = plugin.__test
  const raw = '<img src="https://example.org/pixel"> ![alt](file:///secret)'
  const blocks = documentBlocks(['```md', '## Example', '  - [ ] sample', '```', '',
    '> Read these', '> notes', '', '| API | Input |', '| --- | :---: |', '| save | a\\|b |', '',
    raw, '', '~~~js', '**code**'].join('\n'))
  assert.deepEqual(blocks.map(block => block.tag), ['pre', 'blockquote', 'table', 'p', 'pre'])
  assert.equal(blocks[0].text, '## Example\n  - [ ] sample')
  assert.equal(blocks[1].text, 'Read these\nnotes')
  assert.deepEqual(blocks[2].rows, [['save', 'a|b']])
  assert.deepEqual(inlineParts(blocks[3].text), [raw])
  assert.equal(blocks[4].text, '**code**')
  assert.deepEqual(inlineParts('`**raw**`'), [{ tag: 'code', text: '**raw**' }])
})

test('OpenSpec checklist alone determines the phase, including reopened tasks and empty checklists', () => {
  for (const [text, phase] of [
    [undefined, 'planning'], ['## Implementation\nDescribe the plan', 'planning'],
    ['- [ ] Write tests', 'ready'], ['- [X] Write tests\n- [ ] Implement', 'implementing'],
    ['- [X] Write tests\n- [x] Implement', 'toArchive'],
    ['- [x] Implement\n- [ ] Fix review findings', 'implementing'],
  ]) {
    const checklist = progress(text)
    assert.equal(phaseOf(checklist), phase)
    for (const state of ['active', 'working', 'settled', 'archived', 'snoozed', undefined]) {
      const task = { ...draft, progress: checklist, sessionIds: ['a'] }
      const rows = state ? new Map([['a', { state, workspaceId: 'w' }]]) : new Map()
      activityOf(task, rows)
      assert.equal(phaseOf(task.progress), phase)
      assert.deepEqual(task.sessionIds, ['a'])
    }
  }
})

test('card activity highlights pending interactions, working reviewers and paused or stalled changes', () => {
  const rows = new Map(['active', 'working', 'snoozed', 'settled', 'archived'].map(state =>
    [state, { state, workspaceId: 'w' }]))
  rows.set('pending', { state: 'active', workspaceId: 'w', canSettle: false })
  rows.set('auto', { state: 'settled', workspaceId: 'w', autoSettled: true })
  const task = { ...draft, progress: { done: 1, total: 2 }, members: [{ sessionId: 'working', role: 'Reviewer' }] }
  const activity = (...sessionIds) => activityOf({ ...task, sessionIds }, rows)
  const mixed = activity('settled', 'archived', 'active', 'working', 'pending')
  assert.equal(mixed.hint, 'attention')
  assert.deepEqual(mixed.sessions.map(item => item.state), ['waiting', 'working', 'active', 'settled', 'archived'])
  assert.equal(mixed.sessions[1].role, 'Reviewer')
  assert.equal(activity().hint, undefined)
  assert.equal(activity('active', 'snoozed').hint, undefined)
  assert.equal(activity('archived').hint, undefined)
  assert.equal(activity('working', 'active').hint, 'executing')
  assert.equal(activity('snoozed', 'auto', 'archived').hint, 'paused')
  assert.equal(activity('settled', 'auto', 'archived').hint, 'stalled')
  task.progress = { done: 2, total: 2 }
  assert.equal(activity('working', 'settled').hint, 'reviewing')
  assert.equal(activity('settled').hint, undefined)
  task.members = [{ sessionId: 'working', role: 'Developer' }]
  assert.equal(activity('working').hint, 'executing')
  task.progress = { done: 0, total: 0 }
  assert.equal(activity('settled').hint, undefined)
})

test('partial startup and moved sessions never imply paused or stalled work or reveal another workspace title', () => {
  const task = { ...draft, progress: { done: 0, total: 2 }, sessionIds: ['a', 'later'] }
  const rows = new Map([['a', { state: 'settled', workspaceId: 'w' }]])
  assert.equal(activityOf(task, rows).hint, undefined)
  rows.set('later', { state: 'settled', workspaceId: 'elsewhere', title: 'Private' })
  const missing = activityOf(task, rows)
  assert.equal(missing.sessions[0].state, 'missing')
  assert.equal(missing.sessions[0].title, '')
  assert.equal(missing.hint, undefined)
  rows.get('a').state = 'snoozed'
  assert.equal(activityOf(task, rows).hint, undefined)
  rows.set('later', { state: 'settled', workspaceId: 'w' })
  assert.equal(activityOf(task, rows).hint, 'paused')
  assert.deepEqual(task.sessionIds, ['a', 'later'])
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
  const change = { ...draft, progress: progress('- [x] A\n- [ ] B'), sessionIds: ['a', 'b'] }
  const checkCard = expected => {
    assert.equal(activityOf(change, read().rows).hint, expected)
    assert.equal(phaseOf(change.progress), 'implementing')
  }
  checkCard('executing')
  assert.equal(state('a'), 'working')
  assert.equal(state('b'), 'settled')
  assert.equal(state('child'), undefined)
  status.pendingInteraction = { kind: 'approval' }
  checkCard('attention')
  assert.equal(state('a'), 'active')
  read().change('a', 'settle')
  assert.equal(state('a'), 'active')
  status.running = false
  status.pendingInteraction = undefined
  assert.equal(state('a'), 'active')
  read().change('a', 'settle')
  assert.equal(mount()().rows.get('a').state, 'settled')
  checkCard('stalled')
  read().change('a', 'unsettle')
  read().change('a', 'snooze', 0)
  assert.equal(state('a'), 'snoozed')
  checkCard('paused')
  status.running = true
  assert.equal(state('a'), 'snoozed')
  checkCard('executing')
  status.running = false
  read().change('a', 'wake')
  checkCard(undefined)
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

test('document dialog leaves scrolling to its middle row and keeps controls outside it', () => {
  const { CSS } = plugin.__test
  const rule = selector => CSS.split(selector + ' {')[1]?.split('}')[0]
  assert.match(rule('.tb-modal[open]:has(> .tb-reader)'), /overflow: hidden/)
  assert.match(rule('.tb-reader'), /grid-template-rows: auto minmax\(0, 1fr\) auto/)
  const reader = rule('.tb-doc')
  assert.match(reader, /min-height: 0/)
  assert.match(reader, /overflow: auto/)
  assert.doesNotMatch(reader, /max-height|dvh/)
  assert.ok(rule('.tb-doc-tools button[aria-pressed=true]'))
})

test('installed DSH defines the Spec Board colors in both light and dark themes',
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

test('new changes default to Spec Planner while linking and migration keep a single binding step', () => {
  const { creationModes } = plugin.__test
  assert.deepEqual(creationModes(draft), ['viaPlanner', 'manual'])
  assert.deepEqual(creationModes(link(draft, 'existing')), ['manual'])
  assert.deepEqual(creationModes({ ...draft, id: 'legacy' }), ['manual'])
})

test('exploration prepares a fresh Planner draft, releases the reference and never overwrites a draft', async () => {
  const events = []
  let result = 'applied'
  const { explore, view } = plugin.__test.controller({
    get: name => {
      assert.equal(name, 'conversation')
      return { input: { requestDraftInitialization(binding, options) {
        assert.equal(binding.sessionId, 'new')
        assert.deepEqual(options, { prompt: 'Discuss CSV', whenDraftExists: 'keep' })
        events.push('draft')
        return result
      } } }
    },
    sessions: {
      create(options) {
        assert.deepEqual(options, { workspaceId: 'w', agentPreset: 'spec-planner' })
        return 'new'
      },
      retain(id) { return { binding: { sessionId: id }, release: () => events.push('release') } },
    },
    uiWorkspace: { openSession: id => events.push(id) },
  }, assert.fail)
  await explore('w', 'Discuss CSV', () => events.push('close'))
  assert.deepEqual(events, ['draft', 'new', 'release', 'close'])
  result = 'preserved'
  await explore('w', 'Discuss CSV', assert.fail)
  assert.equal(view.get().error, 'draftError')
  assert.equal(view.get().busy, false)
  assert.deepEqual(events.slice(4), ['draft', 'release'])
})

test('create a Planner on an existing change, link its role and preserve other assignments', async () => {
  let saved, opened
  const { save } = plugin.__test.controller({
    sessions: { create(options) {
      assert.deepEqual(options, { workspaceId: 'w', agentPreset: 'spec-planner' })
      return 'new-planner'
    } },
    uiWorkspace: { openSession: id => { opened = id } },
  }, async input => {
    saved = input.task
    return { tasks: [saved], id: saved.id }
  })
  await save('save', collaboration, () => {}, 'spec-planner')
  assert.equal(opened, 'new-planner')
  assert.equal(saved.members.at(-1).role, 'Planner')
  assert.equal(saved.members.at(-1).sessionId, opened)
  assert.deepEqual(saved.members.slice(0, -1), collaboration.members)
  assert.equal(saved.sharedPrompt, collaboration.sharedPrompt)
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

function checkPanelSources(workspace, overrides = {}) {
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
    useEffect() {}, useLayoutEffect() {}, ...overrides,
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

test('only disk changes populate lanes even with an older host returning unlinked Planner sessions', () => {
  const discussion = { id: 'talk', workspaceId: 'w', title: 'Discussion only', state: 'active' }
  const tasks = [
    { id: 'old', kind: 'archive', title: 'Old', workspaceId: 'w', sessionIds: [] },
    { id: 'missing', kind: 'missing', title: 'Missing', workspaceId: 'w', sessionIds: [] },
  ]
  let tab = 'change'
  const { main, api } = checkPanelSources(observable({ phase: 'ready', items: [] }), {
    useSyncExternalStore(_, read) {
      const value = read()
      return value?.tasks ? { ...value, loaded: true, tasks, tab, planners: [discussion] } : value
    },
  })
  api.useCatalog = () => ({ ready: true, rows: new Map([['talk', discussion]]), workspaces: [] })
  const find = cls => main().children.find(item => item?.props?.className === cls)
  assert.ok(find('tb-empty'))
  tasks.push({ id: 'disk', changeId: 'demo', title: 'Demo', kind: 'change', workspaceId: 'w',
    progress: { done: 1, total: 2 }, sessionIds: [] })
  const lanes = find('tb-lanes').children[0]
  assert.deepEqual(lanes.map(lane => lane.props.key), ['planning', 'ready', 'implementing', 'toArchive'])
  assert.deepEqual(lanes.flatMap(lane => lane.children[1].children[0].map(card => card.props.key)), ['disk'])
  tab = 'archive'
  assert.deepEqual(find('tb-records').children[0].map(record => record.props.key), ['old'])
  tab = 'legacy'
  assert.deepEqual(find('tb-records').children[0].map(record => record.props.key), ['missing'])
})

test('the board only checks on mount and installs on an explicit click', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const { action, version } = JSON.parse(options.body)
    calls.push(action)
    if (action === 'checkCli' && calls.length === 1) return Response.json({ state: 'missing' })
    if (action === 'updateCli') assert.equal(version, '2.4.2')
    return Response.json({ state: 'ready', managed: true, version: version || '2.4.1',
      latest: action === 'checkCliUpdate' ? '2.4.2' : undefined })
  })
  let mounted = false, status = null, effect
  const { main } = checkPanelSources(observable({ phase: 'ready', items: [] }), {
    useState: init => mounted ? [status, next => { status = next }] :
      [typeof init === 'function' ? init() : init, () => {}],
    useEffect(fn) { if (mounted) effect ??= fn },
  })
  const notice = main().children[1].children.find(child => child?.type?.name === 'CliNotice').type
  mounted = true
  assert.equal(notice(), null)
  effect()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, ['checkCli'])
  const install = notice().children[1]
  assert.equal(install.children[0], 'cliInstall')
  const pending = install.props.onClick()
  assert.equal(notice().children[0], 'cliInstalling')
  await pending
  assert.equal(notice().children[0], 'OpenSpec 2.4.1 · cliCheck')
  assert.deepEqual(calls, ['checkCli', 'installCli'])
  await notice().props.onClick()
  const update = notice().children[2]
  assert.equal(update.children[0], 'cliUpdate 2.4.2')
  assert.equal(calls.at(-1), 'checkCliUpdate')
  await update.props.onClick()
  assert.equal(calls.at(-1), 'updateCli')
  assert.equal(notice().children[0], 'OpenSpec 2.4.2 · cliCheck')
})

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

const collaboration = {
  ...draft, title: 'Import', description: 'private notes', sharedPrompt: 'Keep {{order}} literal',
  sessionIds: ['dev', 'review', 'test'],
  members: [
    { sessionId: 'dev', role: 'Developer', contacts: ['review'], instructions: 'Request review after tests' },
    { sessionId: 'review', role: 'Reviewer', instructions: 'Review the diff' },
  ],
}

async function project(t) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-change-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return registry(await realpath(dir))
}

const createChange = task => ({ action: 'scaffold', task: { ...task, changeId: 'add-import', goal: 'Test' } })

function registry(path) {
  return {
    archivedSessionIds: [],
    headers: [{ id: 'dev' }, { id: 'review' }, { id: 'test' }, { id: 'other' }],
    list() { return [this.get('w')] },
    get(id) { return id === 'w' ? { id, path, getSessionHeaders: () => this.headers } : undefined },
  }
}

test('workspace and task membership scope roles, shared text and one-way contacts', async () => {
  const workspace = registry()
  const board = createBoard(makeTable())
  const context = id => board.context(id, workspace)
  await board.write({ action: 'create', task: collaboration })
  assert.match(context('dev'), /"session_id":"review","role":"Reviewer"/)
  assert.match(context('dev'), /Request review after tests/)
  assert.doesNotMatch(context('dev'), /Review the diff|private notes|"session_id":"test"/)
  assert.match(context('review'), /Review the diff/)
  assert.doesNotMatch(context('review'), /"session_id":"dev"|Request review after tests/)
  assert.match(context('test'), /Keep {{order}} literal/)
  assert.doesNotMatch(context('test'), /Developer|Reviewer|private notes/)
  assert.equal(context('other'), '')
  await board.write({ action: 'create', task: { ...draft, sessionIds: ['dev'], sharedPrompt: 'Second task' } })
  assert.match(context('dev'), /Second task/)
  assert.doesNotMatch(context('review'), /Second task/)
  workspace.archivedSessionIds = ['review']
  assert.equal(context('review'), '')
  assert.doesNotMatch(context('dev'), /"session_id":"review"/)
  workspace.archivedSessionIds = []
  workspace.headers[1].origin = 'subagent'
  assert.equal(context('review'), '')
  assert.doesNotMatch(context('dev'), /"session_id":"review"/)
  workspace.headers = [{ id: 'dev' }]
  assert.doesNotMatch(context('dev'), /"session_id":"review"/)
  workspace.headers = []
  assert.equal(context('dev'), '')
})

test('rejects broken member data and unlinked, self or duplicate members', async () => {
  const board = createBoard(makeTable())
  const dev = { sessionId: 'dev' }
  for (const invalid of [{ sharedPrompt: 'x'.repeat(4001) }, { members: null },
    ...[[dev, dev], [{ sessionId: 'other' }], [{ ...dev, contacts: ['dev'] }],
      [{ ...dev, contacts: ['other'] }], [{ ...dev, contacts: 'review' }],
      [{ ...dev, role: 'x'.repeat(49) }], [{ ...dev, instructions: 'x'.repeat(2001) }]]
      .map(members => ({ members }))]) {
    assert.equal((await board.write({ action: 'create', task: { ...collaboration, ...invalid } })).status, 400)
  }
  assert.deepEqual(board.list(), [])
})

test('old links stay quiet, member edits survive reopening, unlink and delete withdraw their context', async () => {
  const { memberOf, withMember, unlink } = plugin.__test
  const table = makeTable()
  const old = { ...link(draft, 'dev'), id: 'old', revision: 'old', updatedAt: 0 }
  table.set(old.id, old)
  const workspace = registry()
  let board = createBoard(table)
  assert.equal(board.context('dev', workspace), '')
  const dev = { ...memberOf(old, 'dev'), role: 'API Developer', contacts: ['review'] }
  const task = withMember(link(old, 'review'), dev)
  const saved = await board.write({ action: 'save', task })
  assert.equal(saved.status, 200)
  assert.equal((await board.write({ action: 'save', task: old })).status, 409)
  board = createBoard(table)
  assert.match(board.context('dev', workspace), /API Developer/)
  assert.equal(board.context('review', workspace), '')
  const original = saved.tasks[0]
  const next = unlink(original, 'review')
  assert.deepEqual(memberOf(next, 'dev').contacts, [])
  assert.deepEqual(memberOf(original, 'dev').contacts, ['review'])
  const put = table.put
  table.put = () => { throw new Error('disk full') }
  await assert.rejects(board.write({ action: 'save', task: next }), /disk full/)
  assert.match(board.context('dev', workspace), /"session_id":"review"/)
  table.put = put
  const { tasks: [removed] } = await board.write({ action: 'save', task: next })
  assert.doesNotMatch(board.context('dev', workspace), /"session_id":"review"/)
  assert.deepEqual(memberOf(link(removed, 'review'), 'dev').contacts, [])
  await board.write({ action: 'delete', task: removed })
  assert.equal(board.context('dev', workspace), '')
})

function route(storageDomain, systemPrompt, workspaceRegistry) {
  let handler, provider
  const dispose = []
  const ready = apply({ storageDomain, workspaceRegistry, provide() {}, on() {}, agents: { list: () => [] },
    systemPrompt: systemPrompt ?? { context(source) { provider = source } },
    connection: { fetch: { register: route => { handler = route.fetch; return () => {} } } },
    effect(fn) { dispose.push(fn()) },
  })
  return {
    ready, context: id => provider.text({ session: { id } }),
    call: input => handler(new Request('http://localhost/api/local-task-board/tasks', {
      method: input ? 'POST' : 'GET', headers: { 'x-task-board': '1' }, body: input && JSON.stringify(input),
    })),
    close: async () => { for (const fn of dispose.reverse()) await fn() },
  }
}

test('session metadata shares one read, follows assignments, and never opens the board or scans per row', async t => {
  const workspace = await project(t)
  const table = makeTable()
  const api = route({ async open() { return { table: () => table, close() {} } } }, undefined, workspace)
  await api.ready
  t.after(api.close)
  const { tasks: [change] } = await (await api.call(createChange(collaboration))).json()
  const original = workspace.list
  let scans = 0
  workspace.list = function () { scans++; return original.call(this) }
  const load = async () => (await api.call({ action: 'sessionMeta' })).json()
  const first = await load()
  assert.deepEqual(first.links[0], { sessionId: 'dev', workspaceId: 'w', changeId: 'add-import', title: 'Import', role: 'Developer' })
  assert.equal(first.links[2].role, '')
  assert.equal(scans, 0)
  assert.doesNotMatch(JSON.stringify(first), /contacts|instructions|sharedPrompt|description/)

  const registry = slots(), events = new Map(), calls = []
  const browser = {
    setInterval(fn) { events.set('timer', fn); return 1 },
    clearInterval(id) { assert.equal(id, 1); events.delete('timer') },
    addEventListener(key, fn) { events.set(key, fn) },
    removeEventListener(key, fn) { assert.equal(events.get(key), fn); events.delete(key) },
  }
  browser.document = browser
  let subscribe, factory, response = first
  browser.__ModuleLoader__ = { load(entry) { factory = entry.factory } }
  const code = await readFile(new URL('../plugins/task-board/client.js', import.meta.url), 'utf8')
  new Function('window', 'fetch', code)(browser, async (_, init) => {
    calls.push(JSON.parse(init.body))
    return Response.json(response)
  })
  factory(() => ({
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore(fn, read) { subscribe = fn; return read() },
  })).apply({ slots: registry, locale, effect() {}, threadShelves: { useWorkspaceList() {}, useCatalog() {} } })
  const entry = registry.entries.get('threadShelves.sessionMeta')
  assert.equal(entry.options.id, 'spec-board')
  const row = (sessionId, workspaceId = 'w') => entry.fn({ sessionId, workspaceId })
  assert.equal(row('dev'), null)
  const dispose = subscribe(() => {})
  const other = subscribe(() => {})
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, [{ action: 'sessionMeta' }])
  assert.equal(row('dev').props.title, 'add-import · Import · Developer')
  assert.equal(row('test').props.title, 'add-import · Import')
  assert.equal(row('dev', 'moved'), null)
  assert.equal(row('unlinked'), null)
  response = { links: [...first.links, { ...first.links[0], changeId: 'second', title: 'Second', role: 'Tester' }] }
  await events.get('focus')()
  assert.equal(row('dev').props.title, 'add-import · Import · Developer\nsecond · Second · Tester')
  assert.deepEqual(row('dev').children[2].children, ['+1'])
  assert.equal(scans, 0)

  const revised = plugin.__test.unlink(change, 'dev')
  revised.members = [{ sessionId: 'review', role: 'Architect' }]
  assert.equal((await api.call({ action: 'save', task: revised })).status, 200)
  response = await load()
  browser.hidden = true
  await events.get('timer')()
  assert.equal(calls.length, 2)
  browser.hidden = false
  await events.get('visibilitychange')()
  assert.equal(row('dev'), null)
  assert.equal(row('review').props.title, 'add-import · Import · Architect')
  dispose()
  assert.ok(events.has('timer'))
  other()
  assert.equal(events.size, 0)
})

test('host and context share one open domain, no automatic task creation, disposal closes storage', async t => {
  let opens = 0, closes = 0
  const table = makeTable()
  const api = route({ async open(spec) {
    assert.match(spec.name, /^[a-z][a-z0-9_]*$/)
    opens++
    return { table: () => table, close() { closes++ } }
  } }, undefined, await project(t))
  await api.ready
  assert.equal(opens, 1)
  await Promise.all([api.call(), api.call()])
  assert.equal(opens, 1)
  assert.equal(table.size, 0)
  assert.equal((await api.call({ action: 'create', task: draft })).status, 400)
  assert.equal((await api.call(createChange(link(draft, 'dev')))).status, 200)
  assert.equal(table.size, 1)
  await api.close()
  assert.equal(closes, 1)
  assert.equal((await api.call()).status, 503)
})

test('installed DSH refreshes literal task context and its native tool delivers to a test inbox',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const root = join(process.env.DSH_INSTALL_DIR, '..')
    const { Context, Service } = require(join(root, 'cordis'))
    const { SystemPrompt, renderContextSnapshot } = require(join(root, 'dsh-system-prompt/lib/index.js'))
    const control = require(join(root, 'dsh-tool-session-control/lib/index.js'))
    const ctx = new Context()
    ctx.provide('sessionProjections', { register: async () => ({ stateOf: () => ({ sections: [] }) }) })
    const empty = { get: () => '' }
    const prompt = new SystemPrompt(ctx, { includeHarnessIdentity: false, personaPrefix: empty, personaSuffix: empty })
    await prompt[Service.init]()
    const table = makeTable()
    const api = route({ async open() { return { table: () => table, close() {} } } }, prompt, await project(t))
    await api.ready
    try {
      const { tasks: [task] } = await (await api.call(createChange(collaboration))).json()
      const input = { session: { id: 'dev' } }
      const initial = await prompt.assemble(input)
      const snapshot = renderContextSnapshot(initial)
      assert.match(snapshot, /Keep {{order}} literal/)
      assert.doesNotMatch(snapshot, /private notes/)
      assert.doesNotMatch(renderContextSnapshot(await prompt.assemble({ session: { id: 'other' } })), /Spec Board/)
      assert.doesNotMatch(renderContextSnapshot(await prompt.assemble()), /Spec Board/)
      const [details] = JSON.parse(snapshot.trim().split('\n').at(-1))
      assert.equal(details.openspec.path, 'openspec/changes/add-import/')
      const inbox = []
      let tool
      control.apply({
        tools: { register(def) { tool = def } }, workspaceRegistry: registry(),
        sessionController: { resolveAgent: async id => {
          assert.equal(id, 'review')
          return { agent: { steer: message => inbox.push(message) } }
        } },
      })
      assert.equal(tool.name, 'session_send_message')
      const result = await tool.execute({ session_id: details.contacts[0].session_id, message: 'Review the test diff' },
        { agent: { id: 'dev' }, signal: new AbortController().signal })
      assert.equal(inbox.length, 1)
      assert.equal(result.message_id, inbox[0].id)
      assert.equal(inbox[0].source.senderSessionId, 'dev')
      const { tasks: [updated] } = await (await api.call({ action: 'save', task: {
        ...task, sharedPrompt: 'Updated', members: [],
      } })).json()
      const refreshed = renderContextSnapshot(prompt.refreshContext(initial, input))
      assert.match(refreshed, /Updated/)
      assert.doesNotMatch(refreshed, /Developer|review|{{order}}/)
      assert.equal((await api.call({ action: 'delete', task: updated })).status, 400)
      await api.call({ action: 'save', task: plugin.__test.unlink(updated, 'dev') })
      assert.doesNotMatch(renderContextSnapshot(prompt.refreshContext(initial, input)), /Spec Board/)
    } finally {
      await api.close()
    }
  })

test('installed DSH domain and JSON backend survive reopen', { skip: !process.env.DSH_INSTALL_DIR }, async () => {
  const root = process.env.DSH_INSTALL_DIR
  const { DomainFacility, defineDomain } = require(join(root, '../dsh-storage-domain/lib/index.js'))
  const { JsonStorageBackend } = require(join(root, '../dsh-storage-json/lib/index.js'))
  const dir = await mkdtemp(join(tmpdir(), 'dsh-task-board-'))
  const workspace = registry(await realpath(dir))
  function instance() {
    const backend = new JsonStorageBackend(dir)
    const domain = new DomainFacility({ storage: { backend: { get: () => backend } },
      emit() {}, logger: console }, { backend: 'json' })
    return route({ open: spec => domain.open(defineDomain(spec)) }, undefined, workspace)
  }
  try {
    const api = instance()
    const created = await api.call(createChange(collaboration))
    assert.equal(created.status, 200)
    const { tasks } = await created.json()
    await api.close()
    const restored = instance()
    await restored.ready
    assert.match(restored.context('dev'), /session_send_message/)
    assert.doesNotMatch(restored.context('review'), /Request review after tests/)
    assert.deepEqual((await (await restored.call()).json()).tasks, tasks)
    await restored.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
