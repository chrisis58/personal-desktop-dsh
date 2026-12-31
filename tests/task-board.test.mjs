import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, realpath, rm, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { apply, createBoard, createCatalog } from '../plugins/task-board/index.js'
import { progress } from '../plugins/task-board/openspec.js'
import { workflows } from '../plugins/task-board/workflows.js'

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
const { phaseOf, activityOf } = plugin.__test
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
  const linked = { ...first, description: 'edited' }
  const [saved, stale] = await Promise.all([
    board.write({ action: 'save', task: linked }),
    board.write({ action: 'delete', task: first }),
  ])
  assert.equal(stale.status, 409)
  const current = saved.tasks[0]
  assert.deepEqual(createBoard(table).list(), [current])
  assert.equal((await board.write({ action: 'save', task: { ...current, workspaceId: 'other' } })).status, 400)
  await board.write({ action: 'create', task: { ...draft, sessionIds: ['a'] } })
  const result = await board.write({ action: 'delete', task: current })
  assert.equal(result.tasks.length, 1)
  assert.deepEqual(result.tasks[0].history, [{ sessionId: 'a', role: '' }])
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

test('task preview filters only pending items with original section counts and no Markdown mutation', () => {
  const { documentBlocks, taskSections } = plugin.__test
  const blocks = documentBlocks('# Tasks\n## One\n- [x] Done\n- [ ] Pending\n- note\n## Two\n- [X] Checked\n~~~\n- [ ] example\n~~~')
  const before = structuredClone(blocks)
  const [section, other] = taskSections(blocks, true)
  assert.equal(other, undefined)
  assert.equal(section.heading.text, 'One')
  assert.deepEqual([section.done, section.total], [1, 2])
  assert.deepEqual(section.blocks[0].items.map(i => i.text), ['Pending'])
  assert.equal(taskSections(blocks, false).length, 3)
  assert.deepEqual(blocks, before)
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

test('card activity highlights pending interactions, working managers and paused or stalled changes', () => {
  const rows = new Map(['active', 'working', 'snoozed', 'settled', 'archived'].map(state =>
    [state, { state, workspaceId: 'w' }]))
  rows.set('pending', { state: 'active', workspaceId: 'w', canSettle: false })
  rows.set('auto', { state: 'settled', workspaceId: 'w', autoSettled: true })
  const task = { ...draft, progress: { done: 1, total: 2 }, members: [{ sessionId: 'working', role: 'Reviewer' }] }
  const activity = (...sessionIds) => activityOf({ ...task, sessionIds }, rows)
  const mixed = activity('settled', 'archived', 'active', 'working', 'pending')
  assert.equal(mixed.hint, 'attention')
  assert.deepEqual(mixed.sessions.map(item => item.state), ['waiting', 'working', 'active', 'settled', 'archived'])
  assert.equal(mixed.sessions[1].role, 'Manager')
  assert.equal(activity().hint, undefined)
  assert.equal(activity('active', 'snoozed').hint, undefined)
  assert.equal(activity('archived').hint, undefined)
  assert.equal(activity('working', 'active').hint, 'executing')
  assert.equal(activity('snoozed', 'auto', 'archived').hint, 'paused')
  assert.equal(activity('settled', 'auto', 'archived').hint, 'stalled')
  task.progress = { done: 2, total: 2 }
  assert.equal(activity('working', 'settled').hint, 'executing')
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

test('new change goes straight to the Manager in one workspace and never guesses among projects', async () => {
  const actions = [], state = {}
  const items = [{ workspaceId: 'w', path: '/work', sessionIds: [] }]
  const { main, api, ctx } = checkPanelSources(observable({ phase: 'ready', items }), {
    useState: init => [typeof init === 'function' ? init() : init, next => { state.page = next }],
    useSyncExternalStore(_, read) {
      const snapshot = read()
      return snapshot?.tasks ? { ...snapshot, loaded: true, workspace: state.workspace } : snapshot
    },
  })
  api.useCatalog = () => ({ ready: true, rows: new Map(), workspaces: items })
  ctx.sessions.create = async opts => { actions.push(opts); return 'talk' }
  ctx.sessions.retain = id => ({ binding: { id }, release() {} })
  ctx.get = () => ({ input: { requestDraftInitialization({ id }, opts) {
    assert.equal(id, 'talk')
    actions.push(opts)
    return 'applied'
  } } })
  ctx.uiWorkspace = { openSession: id => actions.push(id) }
  const controls = () => main().children[0].children.at(-1).children
  await controls()[0].props.onClick()
  assert.deepEqual(actions, [{ workspaceId: 'w', agentPreset: 'spec-manager' },
    { prompt: '/opsx-explore ', whenDraftExists: 'keep' }, 'talk'])
  actions.length = 0
  items.push({ workspaceId: 'other', path: '/other', sessionIds: [] })
  controls()[0].props.onClick()
  assert.deepEqual(state.page, { mode: 'discuss' })
  assert.deepEqual(actions, [])
  state.workspace = 'other'
  await controls()[0].props.onClick()
  assert.equal(actions[0].workspaceId, 'other')
  controls()[1].props.onClick()
  assert.deepEqual(state.page, { mode: 'discuss' })
  for (const lang of [0, 1]) {
    const { exploreHelp } = plugin.__test.dictionary(lang)
    assert.match(exploreHelp, /确认后.*绑定会话|approval.*links the change/)
  }
})

test('exploration prepares a fresh Manager draft, releases the reference and never overwrites a draft', async () => {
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
        assert.deepEqual(options, { workspaceId: 'w', agentPreset: 'spec-manager' })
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

test('a double click creates just one discussion and returns to the target Changes tab', async () => {
  let created = 0, resolve
  const ready = new Promise(done => { resolve = done })
  const { explore, view } = plugin.__test.controller({
    get: () => ({ input: { requestDraftInitialization: () => 'applied' } }),
    sessions: { create() { created++; return ready }, retain: () => ({ binding: {}, release() {} }) },
    uiWorkspace: { openSession: id => assert.equal(id, 'talk') },
  }, assert.fail)
  view.set({ tab: 'archive', workspace: '' })
  const first = explore('w', 'Discuss', () => {})
  await explore('other', 'Duplicate', assert.fail)
  assert.equal(created, 1)
  resolve('talk')
  await first
  assert.equal(view.get().tab, 'change')
  assert.equal(view.get().workspace, 'w')
  assert.equal(view.get().busy, false)
})

test('board workflows draft the Manager shortcuts and recommend the correct lifecycle phase', () => {
  const { recommended, workflowPrompt, dictionary } = plugin.__test
  assert.deepEqual([[0, 0], [0, 2], [1, 2], [2, 2]].map(([done, total]) => recommended({ done, total })),
    ['updatePlan', 'startWork', 'continueWork', 'verifyWork'])
  const labels = ['exploreChange', 'proposeChange', 'updatePlan', 'startWork', 'continueWork',
    'verifyWork', 'syncSpecs', 'archiveChange', 'statusChange', 'strictCheck']
  const actions = labels.map(key => workflowPrompt(key))
  assert.deepEqual(actions, ['explore', 'propose', 'update', 'apply', 'apply', 'verify', 'sync', 'archive', 'status', 'validate']
    .map(name => '/opsx-' + name))
  assert.deepEqual(new Set(actions.slice(0, -2)), new Set(Object.keys(workflows).map(name => '/opsx-' + name)))
  for (const lang of [0, 1]) {
    const copy = dictionary(lang)
    for (const key of labels) assert.ok(copy[key])
    assert.match(copy.archiveHelp, /发送即授权归档|Sending authorizes archiving/)
    assert.match(copy.directHelp, /不调用模型|without a model call/)
  }
})

test('Manager skill hints follow empty arguments without changing drafts, commands or other composers', () => {
  const registry = slots()
  const styles = new Map()
  const style = {
    getPropertyValue: key => styles.get(key) || '',
    setProperty: (key, value) => styles.set(key, value),
    removeProperty: key => styles.delete(key),
  }
  const property = '--dsh-composer-hint'
  let effect, cleanup, copy = plugin.__test.dictionary(0)
  const anchor = { closest: selector => selector === '[data-composer-card]' ? { style } : null }
  const hooks = {
    createElement: (type, props) => ({ type, props }),
    useRef: () => ({ current: null }),
    useLayoutEffect(fn) { effect = fn },
  }
  files.get('@local/task-board')(() => hooks).apply({ slots: registry, threadShelves: {},
    effect() {}, locale: { bind: () => key => copy[key] } })
  const render = registry.entries.get('conversation.input.overlay').fn
  function update(draft, preset = 'spec-manager', phase = 'plain') {
    cleanup?.()
    const input = Object.freeze({ draft, phase })
    const marker = render({ sessionId: 'manager', useInput: select => select(input),
      useSessions: select => select({ byId: { manager: { projectionValues: { agentPreset: preset } } } }) })
    if (marker) {
      assert.equal(marker.props.hidden, true)
      marker.props.ref.current = anchor
    }
    cleanup = effect()
    return styles.get(property)
  }
  for (const language of [0, 1]) {
    copy = plugin.__test.dictionary(language)
    for (const action of Object.keys(workflows)) {
      const command = '/opsx-' + action
      const hint = copy['hint.' + action]
      assert.ok(hint?.length)
      assert.equal(update(command), JSON.stringify(' ' + hint))
      assert.equal(update(command + ' '), JSON.stringify(hint))
      assert.equal(update(command + ' 只做第一步'), undefined)
      assert.equal(update(command + '\u00a0'), JSON.stringify(hint))
      assert.equal(update(command + ' ', 'standard'), undefined)
    }
  }
  for (const text of ['', '/opsx-', '/opsx-status', '/opsx-validate', '/opsx-apply-later',
    '说明 /opsx-apply', '/opsx-apply\n', '/opsx-apply /opsx-sync', '/spec-swarm', '/goal ']) {
    assert.equal(update(text), undefined)
  }
  for (const phase of ['adjudicating', 'claimed', 'sending', 'submitting']) {
    assert.equal(update('/opsx-apply', 'spec-manager', phase), undefined)
  }
  update('/opsx-explore ')
  cleanup()
  assert.equal(styles.size, 0)
  styles.set(property, '"native"')
  assert.equal(update('/opsx-apply '), '"native"')
})

test('installed DSH exposes an inherited inline hint and suppresses it during IME composition',
  { skip: !process.env.DSH_INSTALL_DIR }, async () => {
    const ui = join(process.env.DSH_INSTALL_DIR, '../dsh-client-ui-conversation/src/client/skeleton')
    const input = await readFile(join(ui, 'InputBar.tsx'), 'utf8')
    assert.match(input, /data-composer-card[\s\S]*conversation\.input\.overlay[\s\S]*<DraftEditor/)
    const css = await readFile(join(ui, 'InputBar.module.css'), 'utf8')
    assert.match(css, /content: var\(--dsh-composer-hint\)/)
    assert.match(css, /\[data-composer-composing\][^{]+\{\s*content: none/)
  })

test('workflow drafts never send, replace existing input or touch a busy, missing or moved Manager', async () => {
  const events = []
  let outcome = 'preserved'
  const { prepare, view } = plugin.__test.controller({
    get: () => ({ input: { requestDraftInitialization(binding, options) {
      assert.equal(binding.id, 'm')
      assert.deepEqual(options, { prompt: 'Verify', whenDraftExists: 'keep' })
      events.push('draft')
      return outcome
    } } }),
    sessions: { retain: id => ({ binding: { id }, release: () => events.push('release') }) },
    uiWorkspace: { openSession: id => events.push(id) },
  }, assert.fail)
  const task = { ...draft, managerId: 'm' }
  const run = row => prepare(task, new Map([['m', row]]), 'Verify', () => events.push('close'))
  for (const state of ['working', 'active', 'snoozed', 'archived']) {
    await run({ workspaceId: 'w', state, canSettle: state === 'archived' })
  }
  await run(undefined)
  await run({ workspaceId: 'other', state: 'active', canSettle: true })
  assert.deepEqual(events, [])
  const idle = { workspaceId: 'w', state: 'active', canSettle: true }
  await run(idle)
  assert.equal(view.get().error, 'kept')
  assert.deepEqual(events, ['draft', 'release'])
  outcome = 'applied'
  await run(idle)
  assert.deepEqual(events.slice(2), ['draft', 'm', 'release', 'close'])
})

test('a fresh workflow drafts only after the Manager binding succeeds', async () => {
  const events = []
  const { prepare } = plugin.__test.controller({
    get: () => ({ input: { requestDraftInitialization() { events.push('draft'); return 'applied' } } }),
    sessions: { create: () => 'new', retain: () => ({ binding: {}, release() {} }) },
    uiWorkspace: { openSession: id => events.push(id) },
  }, async input => {
    events.push(input.action)
    assert.equal(input.task.managerId, 'new')
    return { tasks: [input.task], id: 'bound' }
  })
  await prepare(draft, new Map(), 'Explore', id => events.push(id))
  assert.deepEqual(events, ['manage', 'draft', 'new', 'bound'])
})

test('create a Manager on an existing change, link its role and preserve other assignments', async () => {
  let saved, opened
  const { save } = plugin.__test.controller({
    sessions: { create(options) {
      assert.deepEqual(options, { workspaceId: 'w', agentPreset: 'spec-manager' })
      return 'new-manager'
    } },
    uiWorkspace: { openSession: id => { opened = id } },
  }, async input => {
    saved = input.task
    return { tasks: [saved], id: saved.id }
  })
  await save('manage', collaboration, () => {}, true)
  assert.equal(opened, 'new-manager')
  assert.equal(saved.managerId, opened)
  assert.deepEqual(saved.members, collaboration.members)
  assert.equal(saved.sharedPrompt, collaboration.sharedPrompt)
})

test('failed save leaves the task unchanged and never opens an unrelated session', async () => {
  const { view, save } = plugin.__test.controller({
    sessions: { create: () => 'new-id' }, uiWorkspace: { openSession: assert.fail },
  }, async () => { throw new Error('conflict') })
  await save('manage', draft, assert.fail, true)
  assert.equal(view.get().error, 'linkError')
  assert.deepEqual(draft.sessionIds, [])
  await save('save', draft, assert.fail)
  assert.equal(view.get().error, 'conflict')
  assert.equal(view.get().busy, false)
})

test('Spec Board has no mandatory Thread Shelves dependency and tolerates an older service', () => {
  const board = files.get('@local/task-board')(() => ({}))
  assert.ok(!board.inject.includes('threadShelves'))
  const manifest = require('../plugins/task-board/package.json')
  assert.ok(!manifest.dsh.client.inject.includes('@local/thread-shelves'))
  const { sidebar, enable } = checkPanelSources(observable({ phase: 'ready',
    items: [{ workspaceId: 'a', title: 'Project', sessionIds: [] }] }), {}, false)
  enable({ useCatalog: assert.fail })
  assert.equal(sidebar().children[2][0].children[1].children[0], 'Project')
})

test('Spec Board registers a sidebar glyph for its main panel and the More menu', () => {
  const { ctx } = checkPanelSources(observable({ phase: 'ready', items: [] }))
  const { options, fn } = ctx.slots.entries.get('sidebar.panellist')
  assert.equal(options.id, 'local-task-board')
  assert.equal(options.id, ctx.slots.entries.get('main').options.key)
  for (const size of [22, 16]) {
    const icon = fn({ size, active: true })
    assert.equal(icon.type, 'svg')
    assert.equal(icon.props.width, size)
    assert.equal(icon.props.height, size)
  }
})

function checkPanelSources(workspace, overrides = {}, enabled = true) {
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
  files.get('@local/thread-shelves')(() => hooks).apply(ctx)
  let attach, dispose
  const enable = (api = ctx.threadShelves) => attach({ threadShelves: api, slots: ctx.slots,
    effect(fn) { dispose = fn() } })
  ctx.inject = (names, fn) => {
    if (names[0] !== 'threadShelves') return
    attach = fn
    if (enabled) enable()
  }
  files.get('@local/task-board')(() => hooks).apply(ctx)
  const render = name => () => {
    let node = ctx.slots.entries.get(name).fn()
    while (typeof node.type === 'function') node = node.type(node.props)
    return node
  }
  const sidebar = render('sidebarCompact.column'), main = render('main')
  const column = sidebar()
  assert.equal(column.type, 'nav')
  const panel = main()
  assert.equal(panel.type, 'section')
  assert.equal(panel.children[0].children.at(-1).children[0].children[0], '＋ new')
  return { sidebar, main, api: ctx.threadShelves, ctx, enable, disable: () => dispose() }
}

test('planning follows native discussions, filters settled sessions only while Shelves is enabled and never duplicates bindings', () => {
  records.clear()
  const ids = ['talk', 'done', 'old', 'later', 'bound', 'past', 'gone', 'blank', 'child', 'ordinary', 'archived']
  const workspace = observable({ phase: 'ready', archivedSessionIds: ['archived'],
    items: [{ workspaceId: 'w', sessionIds: ids, title: 'Project' }] })
  const tasks = [
    { kind: 'change', id: 'disk', workspaceId: 'w', managerId: 'bound', sessionIds: ['bound'], progress: { total: 0 } },
    { kind: 'archive', id: 'saved', workspaceId: 'w', managerId: 'past', history: [{ sessionId: 'gone' }] },
  ]
  const { main, sidebar, api, ctx, enable, disable } = checkPanelSources(workspace, {
    useSyncExternalStore(_, read) {
      const value = read()
      return value?.tasks ? { ...value, loaded: true, tasks } : value
    },
  }, false)
  const now = Date.now()
  ctx.sessions.list.value.byId = Object.fromEntries(ids.map((id, i) => [id, {
    displayTitle: id, updatedAt: id === 'old' ? 1 : now - i, blank: id === 'blank',
    origin: id === 'child' ? 'subagent' : 'user',
    projectionValues: { agentPreset: id === 'ordinary' ? 'other' : 'spec-manager' },
  }]))
  const cards = () => main().children.find(child => child?.props?.className === 'tb-lanes')
    .children[0][0].children[1].children[0]
  const check = (...keys) => {
    assert.deepEqual(cards().map(card => card.props.key), ['disk', ...keys.map(id => 'discussion:' + id)])
    assert.equal(sidebar().children[2][0].children[2].children[0], 1 + keys.length)
  }
  check('talk', 'done', 'later', 'old')
  const opened = []
  ctx.uiWorkspace = { openSession: id => opened.push(id) }
  cards()[1].children[1].children[1].props.onClick()
  assert.deepEqual(opened, ['talk'])
  enable()
  api.useCatalog().change('done', 'settle')
  api.useCatalog().change('bound', 'settle')
  api.useCatalog().change('later', 'snooze', 0)
  assert.equal(api.useCatalog().rows.get('later').state, 'snoozed')
  assert.equal(api.useCatalog().rows.get('old').autoSettled, true)
  check('talk', 'later')
  disable()
  check('talk', 'done', 'later', 'old')
  enable()
  check('talk', 'later')
  api.useCatalog().change('done', 'unsettle')
  check('talk', 'done', 'later')
  tasks[0].history = [{ sessionId: 'talk' }]
  check('done', 'later')
  assert.equal(tasks.length, 2)
  records.clear()
})

test('older host Manager entries without DSH preset metadata never create discussions', () => {
  const discussion = { id: 'talk', workspaceId: 'w', title: 'Discussion only', state: 'active' }
  const tasks = [
    { id: 'old', kind: 'archive', title: 'Old', workspaceId: 'w', sessionIds: [] },
    { id: 'missing', kind: 'missing', title: 'Missing', workspaceId: 'w', sessionIds: [] },
  ]
  let tab = 'change'
  const { main, api } = checkPanelSources(observable({ phase: 'ready', items: [] }), {
    useSyncExternalStore(_, read) {
      const value = read()
      return value?.tasks ? { ...value, loaded: true, tasks, tab, managers: [discussion] } : value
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
  const record = find('tb-records').children[0][0]
  const render = task => record.type({ ...record.props, task })
  const fallback = render(record.props.task)
  assert.equal(fallback.children[0].children[1].children[0], 'Old')
  assert.equal(fallback.children[0].children[0].children[1], undefined)
  let opened = ''
  const card = record.type({ ...record.props, open: () => { opened = 'detail' }, files: () => { opened = 'files' },
    task: { changeId: '2026-12-26-demo', title: 'Proposal', summary: 'Read CSV', managerId: 'm',
      artifacts: { specs: 7 }, progress: { done: 69, total: 69 } } })
  const [body, footer] = card.children
  assert.equal(body.children[0].children[1].props.dateTime, '2026-12-26')
  assert.equal(body.children[1].children[0], 'demo')
  assert.equal(body.children.at(-1).children[0], 'Read CSV')
  assert.equal(footer.children[0].children.at(-1), 'items 69/69')
  assert.equal(footer.children[1].children[0], 'specs 7')
  footer.children[2].props.onClick()
  assert.equal(opened, 'detail')
  footer.children[3].props.onClick()
  assert.equal(opened, 'files')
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
      environments: [],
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
    headers: [{ id: 'dev', agentPreset: 'spec-manager' }, { id: 'review', agentPreset: 'spec-manager' }, { id: 'test' }, { id: 'other' }],
    list() { return [this.get('w')] },
    environments: { mainDirectory(id) { assert.equal(id, 'env-w'); return path } },
    get(id) { return id === 'w' ? { id, defaultEnvironmentId: 'env-w', getSessionHeaders: () => this.headers } : undefined },
  }
}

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

test('session progress requires one current Manager binding, independent of Swarm', () => {
  const { sessionChange, swarmStats } = plugin.__test
  const members = ['working', 'working', 'waiting', 'stopped', 'paused', 'killed'].map(state => ({ state }))
  assert.equal(swarmStats(members, k => k), '2 runningCount · 1 waitingCount · 1 pausedCount · 1 stoppedCount')
  const link = { workspaceId: 'w', role: 'Manager', changeId: 'demo', progress: { done: 53, total: 69 } }
  assert.deepEqual(sessionChange([link], 'w'), { link, phase: 'implementing', percent: 77, remaining: 16 })
  for (const [done, total, phase, percent] of [
    [0, 0, 'planning', null], [0, 8, 'ready', 0], [999, 1000, 'implementing', 99], [8, 8, 'toArchive', 100],
  ]) {
    const summary = sessionChange([{ ...link, progress: { done, total } }], 'w')
    assert.equal(summary.phase, phase)
    assert.equal(summary.percent, percent)
    assert.equal(sessionChange([{ ...link, progress: { done, total }, archiveName: '2026-06-01-demo' }], 'w').phase, 'archived')
  }
  for (const links of [undefined, [], [link, link], [{ ...link, workspaceId: 'other' }],
    [{ ...link, role: 'Tester' }], [{ ...link, progress: undefined }], [{ ...link, progress: { done: 2, total: 1 } }]]) {
    assert.equal(sessionChange(links, 'w'), undefined)
  }
})

test('member reports ignore automatic notices, reset on reassignment and use independent timestamps', () => {
  const { latestReports, relativeAge } = plugin.__test
  const report = { from: 'dev', kind: 'post', body: 'Implemented', ts: 120000 }
  const posts = [report, { from: 'old', kind: 'post', body: 'Previous team' },
    { from: 'coordinator', kind: 'brief', to: ['old'], body: 'New role' },
    { from: 'dev', kind: 'status', body: 'Changed model' }, { from: 'dev', kind: 'system' }]
  assert.deepEqual([...latestReports(posts, 128)], [['dev', { post: report, seq: 124 }]])
  const now = 864000000
  const age = ts => relativeAge(ts, now, { format: (value, unit) => [value, unit] }, 'just now')
  for (const ts of [undefined, NaN, 0, now + 120000]) assert.equal(age(ts), '')
  assert.equal(age(now), 'just now')
  assert.deepEqual(age(now - 120000), [-2, 'minute'])
  assert.deepEqual(age(now - 3600000), [-1, 'hour'])
  assert.deepEqual(age(now - 86400000), [-1, 'day'])
})

test('archive summaries are scoped and on demand, without reading broken archives into the board', async t => {
  const workspace = await project(t)
  const name = '2026-12-26-add-import'
  const archive = join(workspace.environments.mainDirectory('env-w'), 'openspec', 'changes', 'archive')
  const dir = join(archive, name)
  await mkdir(join(dir, 'specs', 'import'), { recursive: true })
  await writeFile(join(dir, 'specs', 'import', 'spec.md'), 'Spec body')
  await writeFile(join(dir, 'proposal.md'), '# Change: Import\n\n## Why\n\nRead CSV')
  await writeFile(join(dir, 'tasks.md'), '- [x] Done\n- [ ] Remaining')
  await mkdir(join(archive, 'broken', 'tasks.md'), { recursive: true })
  const table = makeTable()
  const api = route({ async open() { return { table: () => table, close() {} } } }, undefined, workspace)
  await api.ready
  t.after(api.close)
  const { tasks } = await (await api.call()).json()
  assert.equal(tasks.length, 2)
  assert.ok(tasks.every(task => task.kind === 'archive' && !task.progress))
  const load = async workspaceId => (await (await api.call({ action: 'archiveSummaries', workspaceId })).json()).entries
  assert.deepEqual(await load('other'), [])
  assert.deepEqual(await load('w'), [{ workspaceId: 'w', changeId: name, title: 'Import', summary: 'Read CSV',
    progress: { done: 1, total: 2 }, artifacts: { proposal: true, design: false, tasks: true, specs: 1 } }])
  await writeFile(join(dir, 'tasks.md'), '- [x] Done\n- [x] Remaining')
  assert.equal((await load(''))[0].progress.done, 2)
  assert.equal(table.size, 0)
})

test('session metadata shares one read, follows assignments, and never opens the board or scans per row', async t => {
  const workspace = await project(t)
  const table = makeTable()
  const api = route({ async open() { return { table: () => table, close() {} } } }, undefined, workspace)
  await api.ready
  t.after(api.close)
  const { tasks: [change] } = await (await api.call(createChange({ ...draft, title: 'Import', sharedPrompt: 'Keep {{order}} literal' }))).json()
  const managed = await (await api.call({ action: 'manage', task: { ...change, managerId: 'dev' } })).json()
  const original = workspace.list
  let scans = 0
  workspace.list = function () { scans++; return original.call(this) }
  const load = async () => (await api.call({ action: 'sessionMeta' })).json()
  const first = await load()
  assert.deepEqual(first.links[0], { sessionId: 'dev', workspaceId: 'w', changeId: 'add-import', title: 'Import', role: 'Manager', progress: { done: 0, total: 0 } })
  assert.equal(first.links.length, 1)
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
    useState: init => [typeof init === 'function' ? init() : init, () => {}],
    useEffect() {},
  })).apply({ slots: registry, locale, effect() {}, threadShelves: { useWorkspaceList() {}, useCatalog() {} },
    inject(_, fn) { fn(this) }, sidebarRightTabs: { register() {} } })
  const entry = registry.entries.get('threadShelves.sessionMeta')
  assert.equal(entry.options.id, 'spec-board')
  assert.equal(entry.options.order, 10, 'Change and progress precede the optional manual role at 20')
  const row = (sessionId, workspaceId = 'w') => entry.fn({ sessionId, workspaceId })
  assert.equal(row('dev'), null)
  const dispose = subscribe(() => {})
  const panel = registry.entries.get('sidebar.right.pane.tab').fn
  const section = registry.entries.get('conversation.session.panel.section')
  const phase = registry.entries.get('conversation.session.panel.section.actions')
  assert.equal(section.options.label(), 'OpenSpec')
  assert.equal(section.options.order, 210)
  assert.equal(phase.options.key, section.options.id)
  function context(sessionId, workspaceId = 'w', archived = false) {
    const props = { sessionId, useWorkspaces: read => read({
      items: [{ workspaceId, sessionIds: [sessionId] }], archivedSessionIds: archived ? [sessionId] : [],
    }) }
    const body = section.fn(props)
    const label = phase.fn(props)
    if (!body) {
      assert.equal(label, null)
      return null
    }
    return { label: label.children[0], body: body.type(body.props) }
  }
  const shared = subscribe
  assert.equal(context('dev'), null)
  assert.equal(subscribe, shared)
  const other = subscribe(() => {})
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, [{ action: 'sessionMeta' }])
  assert.equal(row('dev').props.title, 'add-import · Import · Manager')
  assert.equal(context('dev').label, 'planning')
  assert.equal(context('dev').body.children[1], false)
  assert.equal(context('dev', 'moved'), null)
  assert.equal(context('dev', 'w', true), null)
  assert.equal(context('other'), null)
  assert.equal(row('test'), null)
  assert.equal(row('dev', 'moved'), null)
  assert.equal(row('unlinked'), null)
  response = { links: [...first.links, { ...first.links[0], changeId: 'second', title: 'Second', role: 'Tester' }] }
  await events.get('focus')()
  assert.equal(row('dev').props.title, 'add-import · Import · Manager\nsecond · Second · Tester')
  assert.deepEqual(row('dev').children[2].children, ['+1'])
  assert.equal(context('dev'), null)
  assert.equal(scans, 0)

  response = { links: [{ ...first.links[0], progress: { done: 20, total: 69 } }] }
  await events.get('focus')()
  assert.equal(row('dev').props.title, 'add-import · Import · Manager · 20/69')
  assert.deepEqual(row('dev').children.at(-1).children, ['20/69'])
  const { label, body } = context('dev')
  assert.equal(label, 'implementing')
  const [name, meter] = body.children
  assert.equal(name.props['aria-haspopup'], 'dialog')
  assert.equal(name.children[0].children[0], 'add-import')
  assert.equal(meter.props['aria-haspopup'], 'dialog')
  assert.equal(meter.children[1].children[0], '20/69 · 29%')
  assert.equal(meter.children[2].children[0], '49 remainingCount')
  for (const enabled of [true, false]) {
    const swarm = panel({ sessionId: 'dev', t: key => key, useProjection: () =>
      ({ enabled, title: 'Import team', members: { a: { state: 'working' } }, posts: [] }) })
    assert.doesNotMatch(JSON.stringify(swarm), /add-import|20\/69|tb-context-meter/)
    if (enabled) assert.match(JSON.stringify(swarm), /1 runningCount/)
    assert.equal(context('dev').label, 'implementing')
  }
  assert.equal(scans, 0)

  const archiveName = '2026-06-01-add-import'
  response = { links: [{ ...first.links[0], archiveName, progress: { done: 45, total: 45 } }] }
  await events.get('focus')()
  assert.equal(row('dev').children[1].children[0], 'add-import')
  assert.equal(row('dev').children.at(-1).children[0], 'archived')
  assert.equal(row('dev').props.title, archiveName + ' · Manager · 45/45 · archived')
  const archived = context('dev')
  assert.equal(archived.label, 'archived')
  assert.equal(archived.body.children[0].props.title, archiveName)
  assert.equal(archived.body.children[1].children[1].children[0], '45/45 · 100%')
  assert.equal(archived.body.children[1].children[2].children[0], '2026-06-01 · readOnly')
  assert.equal(scans, 0)

  const revised = { ...managed.tasks[0], managerId: null }
  assert.equal((await api.call({ action: 'manage', task: revised })).status, 200)
  response = await load()
  browser.hidden = true
  await events.get('timer')()
  assert.equal(calls.length, 4)
  browser.hidden = false
  await events.get('visibilitychange')()
  assert.equal(row('dev'), null)
  assert.equal(context('dev'), null)
  assert.equal(row('review'), null)
  dispose()
  assert.ok(events.has('timer'))
  other()
  assert.equal(events.size, 0)
})

test('the current panel rechecks on turn end, discards an older pending response and stops probing on unmount', async () => {
  const registry = slots(), events = new Map(), calls = []
  const browser = { setInterval(fn) { events.set('timer', fn); return 1 }, clearInterval() { events.delete('timer') },
    addEventListener(key, fn) { events.set(key, fn) }, removeEventListener(key) { events.delete(key) } }
  browser.document = browser
  let factory, subscribe, effect, finish
  browser.__ModuleLoader__ = { load(entry) { factory = entry.factory } }
  const code = await readFile(new URL('../plugins/task-board/client.js', import.meta.url), 'utf8')
  const link = { workspaceId: 'w', sessionId: 'm', changeId: 'demo', role: 'Manager' }
  const reply = done => Response.json({ links: [{ ...link, progress: { done, total: 69 } }] })
  new Function('window', 'fetch', code)(browser, async (_, init) => {
    calls.push(JSON.parse(init.body))
    if (calls.length === 1) return new Promise(resolve => { finish = () => resolve(reply(68)) })
    return reply(69)
  })
  factory(() => ({
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore(fn, read) { subscribe = fn; return read() },
    useEffect(fn, deps) { effect = { fn, deps } },
  })).apply({ slots: registry, locale, effect() {}, threadShelves: { useWorkspaceList() {}, useCatalog() {} } })
  const section = registry.entries.get('conversation.session.panel.section').fn
  const props = running => ({
    sessionId: 'm', useSessions: read => read({ byId: { m: { projectionValues: { agentPreset: 'spec-manager' } } } }),
    useSessionStatus: read => read(new Map([['m', { running }]])),
    useWorkspaces: read => read({ items: [{ workspaceId: 'w', sessionIds: ['m'] }] }),
  })
  assert.equal(section(props(true)), null)
  const notices = []
  const dispose = subscribe(() => notices.push(section(props(false))?.props.link.progress.done))
  const started = effect
  const stop = started.fn()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, [{ action: 'sessionMeta', watch: [{ sessionId: 'm', workspaceId: 'w' }] }])
  stop()
  section(props(false))
  assert.notDeepEqual(effect.deps, started.deps)
  const unmount = effect.fn()
  finish()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(notices, [69])
  assert.equal(calls.length, 2)
  unmount()
  await events.get('timer')()
  assert.deepEqual(calls.at(-1), { action: 'sessionMeta' })
  dispose()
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
  assert.equal((await api.call(createChange(draft))).status, 200)
  assert.equal(table.size, 1)
  await api.close()
  assert.equal(closes, 1)
  assert.equal((await api.call()).status, 503)
})

test('installed DSH workspace registry routes OpenSpec to the current main directory',
  { skip: !process.env.DSH_INSTALL_DIR }, async t => {
    const dsh = name => createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))('@deepseek-ai/' + name)
    const { Context } = dsh('cordis')
    const { WorkspaceRegistry } = dsh('dsh-workspace')
    const { DomainFacility } = dsh('dsh-storage-domain')
    const { JsonStorageBackend } = dsh('dsh-storage-json')
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'board-registry-')))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const backend = new JsonStorageBackend(dir)
    const ctx = new Context()
    ctx.provide('storageDomain', new DomainFacility({ storage: { backend: { get: () => backend } },
      emit() {}, logger: console }, { backend: 'json' }))
    ctx.provide('sessionPersistence', { list: async () => [] })
    const fiber = ctx.plugin(WorkspaceRegistry)
    try {
      await fiber.await()
      const registry = ctx.workspaceRegistry
      const folders = ['one', 'two'].map(name => ({ kind: 'dir', path: join(dir, name) }))
      for (const folder of folders) await mkdir(folder.path)
      const workspace = await registry.create(folders[0].path)
      const { request } = createCatalog(createBoard(makeTable()), registry)
      const result = await request(createChange({ workspaceId: workspace.id, title: 'Import' }))
      assert.equal(result.status, 200)
      assert.equal(result.tasks[0].changeId, 'add-import')
      await registry.environments.setResources(workspace.defaultEnvironmentId, [folders[1], folders[0]])
      assert.deepEqual((await request()).tasks, [])
      await registry.environments.setResources(workspace.defaultEnvironmentId, folders)
      assert.equal((await request()).tasks[0].changeId, 'add-import')
    } finally { await fiber.dispose() }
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
    const created = await api.call(createChange({ ...draft, title: 'Import', sharedPrompt: 'Keep {{order}} literal' }))
    assert.equal(created.status, 200)
    const { tasks: [change] } = await created.json()
    const { tasks } = await (await api.call({ action: 'manage', task: { ...change, managerId: 'dev' } })).json()
    await api.close()
    const restored = instance()
    await restored.ready
    assert.match(restored.context('dev'), /Keep {{order}} literal/)
    assert.doesNotMatch(restored.context('review'), /Request review after tests/)
    assert.deepEqual((await (await restored.call()).json()).tasks, tasks)
    await restored.close()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
