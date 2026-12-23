const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')

// Exercise the shipped single-file client's pure helpers without a browser or
// loading the editor chunk. No test API is exported by the installed plugin.
const source = readFileSync(require.resolve('../plugins/file-browser/client.js'), 'utf8')
const helpers = source.slice(source.indexOf('    const createTabs ='), source.indexOf('    const CSS ='))
const { createTabs, textViewer, viewerStore } = vm.runInNewContext(
  helpers + '\n;({ createTabs, textViewer, viewerStore })',
)
const root = { sessionId: 'conversation', cwd: 'C:\\workspace' }
const dirty = { dirty: true, saveState: 'idle' }

test('the same file is focused, with distinct tab groups per workspace and session', () => {
  const tabs = createTabs()
  let changes = 0
  const unsubscribe = tabs.subscribe(() => changes++)
  tabs.open(root, 'a.md')
  const [first] = tabs.snapshot()
  tabs.report(first, dirty)
  tabs.open(root, 'b.js')
  tabs.open({ ...root }, 'a.md')
  tabs.open({ ...root, cwd: 'D:\\other' }, 'a.md')
  tabs.open({ ...root, sessionId: 'another' }, 'a.md')
  const pages = tabs.snapshot()
  assert.equal(pages.length, 4)
  assert.equal(pages[0].status.dirty, true)
  assert.equal(pages[1].active, false)
  assert.equal(pages.filter(tab => tab.active).length, 3)
  assert.equal(changes, 6)
  unsubscribe()
  tabs.change(first, 'close', true)
  assert.equal(changes, 6)
  assert.equal(tabs.snapshot()[0].active, true)
  assert.equal(tabs.snapshot()[0].path, 'b.js')
  assert.equal(pages.length, 4)
})

test('dirty close and reload require confirmation, and saves lock both actions', () => {
  const tabs = createTabs()
  tabs.open(root, 'a')
  const [a] = tabs.snapshot()
  tabs.report(a, dirty)
  tabs.open(root, 'b')
  tabs.change(a, 'close')
  assert.equal(tabs.snapshot().length, 2)
  assert.equal(tabs.snapshot()[0].pending, 'close')
  assert.ok(tabs.snapshot()[0].active)
  tabs.change(a, 'keep')
  assert.equal(tabs.snapshot()[0].pending, null)
  tabs.change(a, 'reload')
  assert.equal(tabs.snapshot()[0].revision, 0)
  assert.equal(tabs.snapshot()[0].pending, 'reload')
  tabs.report(a, { dirty: true, saveState: 'saving' })
  tabs.change(a, 'close', true)
  tabs.change(a, 'reload', true)
  assert.equal(tabs.snapshot()[0].revision, 0)
  assert.equal(tabs.snapshot().length, 2)
  tabs.report(a, { dirty: true, saveState: 'failed' })
  tabs.change(a, 'reload', true)
  assert.equal(tabs.snapshot()[0].revision, 1)
  assert.equal(tabs.snapshot()[0].status, null)
  tabs.report(a, dirty)
  assert.equal(tabs.snapshot()[0].status, null)
})

test('tab menu uses the clicked tab, preserves other groups and selects a surviving neighbour', () => {
  for (const [command, remaining, active] of [
    ['left', 'bcd', 'd'], ['right', 'ab', 'b'], ['others', 'b', 'b'], ['all', '', undefined],
  ]) {
    const tabs = createTabs()
    for (const path of 'abcd') tabs.open(root, path)
    tabs.open({ ...root, cwd: 'D:\\other' }, 'a')
    tabs.open({ ...root, sessionId: 'other' }, 'a')
    const anchor = tabs.snapshot()[1]
    const actions = tabs.menu(anchor.id, key => key, assert.fail)
    const before = tabs.snapshot()
    let updates = 0
    tabs.subscribe(() => updates++)
    actions.find(action => action.id === command).run()
    assert.equal(updates, 1)
    const current = tabs.snapshot().filter(item => item.group === anchor.group)
    assert.equal(current.map(item => item.path).join(''), remaining)
    assert.equal(current.find(item => item.active)?.path, active)
    assert.equal(tabs.snapshot().at(-2), before[4])
    assert.equal(tabs.snapshot().at(-1), before[5])
  }
})

test('bulk close protects new drafts, pending saves and tabs opened after the menu', () => {
  const tabs = createTabs()
  for (const path of 'abcd') tabs.open(root, path)
  const [a, b, c, d] = tabs.snapshot()
  const messages = []
  const actions = tabs.menu(a.id, key => key, msg => messages.push(msg))
  assert.ok(actions.find(action => action.id === 'left').disabled)
  tabs.report(b, dirty)
  tabs.report(c, { dirty: false, saveState: 'saving' })
  tabs.change(d, 'close')
  tabs.open(root, 'd')
  tabs.open(root, 'e')
  actions.find(action => action.id === 'all').run()
  assert.equal(tabs.snapshot().map(item => item.path).join(''), 'bcde')
  assert.ok(tabs.snapshot().at(-1).active)
  assert.deepEqual(messages, ['tabs.kept'])
})

test('single menu close requests confirmation and old menus cannot target a reopened tab', () => {
  const tabs = createTabs()
  tabs.open(root, 'a')
  tabs.open(root, 'b')
  const [a] = tabs.snapshot()
  const actions = tabs.menu(a.id, key => key, assert.fail)
  tabs.report(a, dirty)
  actions.find(action => action.id === 'close').run()
  assert.equal(tabs.snapshot()[0].pending, 'close')
  tabs.change(a, 'close', true)
  tabs.open(root, 'a')
  actions.find(action => action.id === 'others').run()
  assert.equal(tabs.snapshot().length, 2)
  assert.equal(tabs.menu(a.id, key => key, assert.fail).length, 0)
})

test('leaving the page drops temporary locks and invalidates stale viewer actions', () => {
  const tabs = createTabs()
  tabs.open(root, 'example.ts')
  const [previous] = tabs.snapshot()
  tabs.report(previous, { ...dirty, saveState: 'saving' })
  tabs.detach()
  tabs.report(previous, dirty)
  const [current] = tabs.snapshot()
  assert.equal(current.status, null)
  assert.equal(current.active, true)
  tabs.change(current, 'close')
  assert.equal(tabs.snapshot().length, 0)
})

test('a late save callback cannot affect a reopened document with the same path', () => {
  const tabs = createTabs()
  tabs.open(root, 'test.js')
  const [old] = tabs.snapshot()
  tabs.change(old, 'close')
  tabs.open(root, 'test.js')
  tabs.report(old, dirty)
  tabs.change(old, 'reload')
  assert.equal(tabs.snapshot()[0].status, null)
  assert.equal(tabs.snapshot()[0].revision, 0)
})

test('refresh only the saved Markdown preview, keeping source and live edits mounted', () => {
  const saved = { saveState: 'saved', dirty: false, modes: true, mode: 'preview' }
  for (const status of [saved, { ...saved, modes: false }, { ...saved, dirty: true },
    { ...saved, mode: 'edit' }, { ...saved, mode: 'live' }]) {
    const tabs = createTabs()
    tabs.open(root, 'readme.md')
    const [tab] = tabs.snapshot()
    tabs.report(tab, { ...dirty, saveState: 'saving' })
    tabs.report(tab, status)
    tabs.report(tab, status)
    assert.equal(tabs.snapshot()[0].revision, status === saved ? 1 : 0)
  }
})

test('only enabled fsRead viewers handle text, including the Markdown source fallback', () => {
  const descriptors = ['html', 'code', 'markdown'].map(id => ({
    id, fetchStrategy: 'fsRead', component() {},
  }))
  const disabled = new Set()
  const service = {
    getFileViewers: () => descriptors, getSnapshot() {}, subscribeState() {},
    isViewerEnabled: id => !disabled.has(id),
  }
  for (const path of ['index.html', 'main.js', 'notes.txt']) assert.equal(textViewer(service, path).id, 'code')
  for (const path of ['README.MD', 'guide.mdx', 'doc.markdown']) assert.equal(textViewer(service, path).id, 'markdown')
  disabled.add('markdown')
  assert.equal(textViewer(service, 'guide.md').id, 'code')
  descriptors[1].fetchStrategy = 'custom'
  assert.equal(textViewer(service, 'guide.md'), null)
  assert.equal(textViewer(undefined, 'guide.md'), null)
})

test('viewer store forwards live preferences and subscriptions without copying settings', () => {
  let prefs = { editorGitGutter: true, pluginSettings: {} }
  const events = new Set()
  const store = viewerStore({
    getSnapshot: () => ({ prefs }),
    subscribeState(listener) { events.add(listener); return () => events.delete(listener) },
  })
  let seen
  const dispose = store.subscribe(() => { seen = store.getPrefs() })
  prefs = { ...prefs, editorGitGutter: false }
  for (const listener of events) listener()
  assert.equal(seen, prefs)
  assert.equal(store.getSnapshot().prefs, prefs)
  dispose()
  assert.equal(events.size, 0)
})
