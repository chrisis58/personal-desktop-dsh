import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, writeFile, rm, readFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import * as library from '../plugins/role-library/index.js'
import * as board from '../plugins/task-board/index.js'

function storage() {
  const table = new Map()
  table.put = (id, value) => table.set(id, value)
  return table
}

const role = { name: 'Developer', role_prompt: 'Test imports', skills: [{ source: 'sample', name: 'csv' }] }

test('role registration preserves local edits, rejects stale saves and never publishes failed writes', async t => {
  const table = storage()
  const ctx = {
    agents: { list: () => [] }, systemPrompt: { context() {} }, on() {}, effect(fn) { t.after(fn()) },
  }
  const { api, request } = library.createLibrary(ctx, table, {})
  await api.registerRoles('custom', [role])
  const first = await request({})
  await api.registerRoles('board', [{ ...role, name: 'developer', role_prompt: 'override' }])
  assert.equal(api.hasRegistration('board'), true)
  assert.deepEqual(api.listRoles(), [role])
  await assert.rejects(request({ action: 'removeRole', id: role.name, revision: first.revision }), /conflict/)
  const revision = (await request({})).revision
  await assert.rejects(request({ action: 'saveRole', role, revision }), /duplicate/)
  table.put = () => { throw new Error('disk full') }
  await assert.rejects(request({ action: 'removeRole', id: role.name, revision }), /disk full/)
  assert.deepEqual(api.listRoles(), [role])
})

test('role template defaults survive edits and restart independently of user styles and Worker data', async t => {
  const table = storage()
  const ctx = { agents: { list: () => [] }, systemPrompt: { context() {} }, on() {}, effect(fn) { t.after(fn()) } }
  const start = () => library.createLibrary(ctx, table, {})
  const { api, request } = start()
  const defaultAppearance = { icon: 'shield-outline', color: 'green' }
  await api.registerRoles('example', [{ ...role, defaultAppearance }])
  const first = await request({})
  assert.deepEqual(first.roles[0].defaultAppearance, defaultAppearance)
  assert.equal(first.styles, undefined)
  const edited = { ...role, role_prompt: 'My instructions' }
  await request({ action: 'saveRole', revision: first.revision, edit: true, role: edited, appearance: { color: 'red' } })
  await api.registerRoles('example', [{ ...role, defaultAppearance: { icon: 'planner', color: 'pink' } }])
  const reopened = start()
  const next = await reopened.request({})
  assert.deepEqual(reopened.api.listRoles(), [edited])
  assert.deepEqual(next.roles, [{ ...edited, defaultAppearance }])
  assert.deepEqual(next.styles, [{ kind: 'role', id: role.name, color: 'red' }])
  const reset = await reopened.request({ action: 'saveAppearance', kind: 'role', id: role.name, revision: next.revision, appearance: {} })
  assert.equal(reset.styles, undefined)
  assert.deepEqual(reset.roles[0].defaultAppearance, defaultAppearance)
})

test('menu reads and quick assignments skip provider scans and respect revisions and archiving', async t => {
  const workspaceRegistry = { archivedSessionIds: [] }
  const ctx = { agents: { list: () => [] }, workspaceRegistry, systemPrompt: { context() {} }, on() {}, effect(fn) { t.after(fn()) } }
  const { api, request } = library.createLibrary(ctx, storage(), {})
  let scans = 0
  api.registerSkillSet('sample', 'CSV', () => ({ list() { scans++; return [] } }))
  const defaultAppearance = { icon: 'developer', color: 'blue' }
  await api.registerRoles('sample', [{ ...role, defaultAppearance }])
  const read = id => request({ action: 'roleMenu', id })
  const assign = { action: 'assign', id: 'other', role: role.name, compact: true, revision: (await read('other')).revision }
  const { revision } = await request(assign)
  assert.deepEqual(await read('other'), {
    revision, current: role.name, roles: [{ name: role.name, defaultAppearance, appearance: undefined }],
  })
  assert.equal((await read('active')).current, '')
  const badges = () => request({ action: 'sessionMeta' })
  const assignment = api.assign('other-source', () => [{ role: role.name }])
  assert.deepEqual(await badges(), { badges: [
    { sessionId: 'other', name: role.name, defaultAppearance, appearance: undefined },
  ] })
  assignment.dispose()
  await assert.rejects(request(assign), /conflict/)
  workspaceRegistry.archivedSessionIds.push('other')
  assert.deepEqual(await badges(), { badges: [] })
  await assert.rejects(request({ ...assign, revision }), /conflict/)
  assert.equal(scans, 0)
})

test('standalone roles and integrations release only their own assignments and restore after restart', async () => {
  const skills = { registerProvider(factory) {
    agent.provider = factory({ invalidate() {}, signal: new AbortController().signal })
    return () => { delete agent.provider }
  } }
  const agent = { id: 'a', ctx: { get: name => name === 'skills' ? skills : undefined } }
  const table = storage()
  for (const restarting of [false, true]) {
    const cleanup = []
    let prompt
    const ctx = {
      agents: { list: () => [agent] }, workspaceRegistry: { archivedSessionIds: [],
        list: () => [{ getSessionHeaders: () => [{ id: agent.id }] }] },
      systemPrompt: { context(value) { prompt = value } }, on() {}, effect(fn) { cleanup.push(fn()) },
    }
    const { api, request } = library.createLibrary(ctx, table, {})
    const remove = api.registerSkillSet('sample', 'CSV', () => ({ list: () => [] }))
    if (!restarting) {
      await api.registerRoles('sample', [role])
      await request({ action: 'assign', id: 'a', role: 'Developer', revision: (await request({})).revision })
    }
    assert.ok(agent.provider)
    const other = api.assign('example', () => [{ context: 'change', role: 'developer' }])
    assert.match(prompt.text({ session: agent }), /change/)
    other.dispose()
    assert.ok(agent.provider)
    assert.doesNotMatch(prompt.text({ session: agent }), /change/)
    assert.deepEqual(JSON.parse(prompt.text({ session: agent }).split('\n').at(-1)), [
      { source: 'manual', role: 'Developer', role_prompt: 'Test imports' },
    ])
    remove()
    assert.equal(agent.provider, undefined)
    for (const fn of cleanup.reverse()) await fn()
  }
})

test('a missing skill service identifies the Worker and retries on its next step', async t => {
  const warn = t.mock.method(console, 'warn', () => {})
  let skills, mounted = false
  const agent = { id: 'review-session', ctx: { get: name => name === 'skills' ? skills : undefined } }
  const handlers = {}
  const ctx = {
    agents: { list: () => [agent] }, workspaceRegistry: { archivedSessionIds: [] },
    systemPrompt: { context() {} }, on(name, fn) { handlers[name] = fn }, effect(fn) { t.after(fn()) },
  }
  const { api } = library.createLibrary(ctx, storage(), {})
  await api.registerRoles('board', [role])
  api.registerSkillSet('sample', 'CSV', () => ({ list: () => [] }))
  api.assign('board', () => [{ role: role.name }])
  assert.equal(warn.mock.callCount(), 1)
  const [, id, error] = warn.mock.calls[0].arguments
  assert.equal(id, agent.id)
  assert.match(error.message, /Skill registry unavailable/)

  skills = { registerProvider() { mounted = true; return () => { mounted = false } } }
  assert.equal(await handlers['agent/pre-step']({ agent }, () => 'continued'), 'continued')
  assert.equal(mounted, true)
  handlers['agent/disposed']({ agent })
  assert.equal(mounted, false)
})

test('plugin paths follow each listing without registering directories or exposing opaque locators', async t => {
  const table = storage()
  const ctx = { agents: { list: () => [] }, systemPrompt: { context() {} }, on() {}, effect(fn) { t.after(fn()) } }
  const { api, request } = library.createLibrary(ctx, table, {})
  let root = join(tmpdir(), 'spec-board-first', '.agents', 'skills')
  const skill = name => ({ name, description: 'Fixture', path: join(root, name, 'SKILL.md'), locator: 'internal' })
  api.registerSkillSet('spec-board', 'OpenSpec', () => ({ list: () => [skill('explore'), skill('verify')] }))
  api.registerSkillSet('mixed', 'Mixed', () => ({ list: () => ({ candidates: [
    skill('local'), { name: 'flat', path: join(tmpdir(), 'elsewhere', 'flat.md') },
    { name: 'virtual', path: 'relative.md', locator: 'internal' },
    { ...skill('remote'), resourceBase: { kind: 'directory', host: 'remote' } },
  ] }) }))
  const { collections: [plugin, mixed] } = await request({})
  assert.equal(plugin.rootPath, root)
  assert.equal(plugin.temporary, true)
  assert.equal(plugin.path, undefined)
  assert.deepEqual(plugin.skills[0], { name: 'explore', description: 'Fixture', path: skill('explore').path })
  assert.equal(mixed.rootPath, undefined)
  assert.deepEqual(mixed.skills.map(s => s.path), [skill('local').path, join(tmpdir(), 'elsewhere', 'flat.md'), undefined, undefined])
  root = join(tmpdir(), 'spec-board-second', '.agents', 'skills')
  const refreshed = await request({ action: 'refresh' })
  assert.equal(refreshed.collections[0].rootPath, root)
  assert.deepEqual(refreshed.directories, [])
  assert.equal(table.size, 0)
})

test('stored appearance survives reload, follows changed plugin defaults and never touches Worker assignments', async t => {
  const table = storage()
  let scans = 0
  const ctx = { agents: { list: () => { scans++; return [] } }, systemPrompt: { context() {} }, on() {}, effect(fn) { t.after(fn()) } }
  const provider = () => ({ list: () => [] })
  const start = () => library.createLibrary(ctx, table, { FileSystemSkillProvider: class { list() { return [] } } })
  const first = start()
  const defaults = { icon: 'deliver-doc', color: 'violet' }
  const dispose = first.api.registerSkillSet(role.name, 'Plugin', provider, defaults)
  let state = await first.request({})
  const save = async (lib, body) => { state = await lib.request({ ...body, revision: state.revision }) }
  const plugin = { action: 'saveAppearance', kind: 'set', id: role.name }
  assert.deepEqual(state.collections[0].defaultAppearance, defaults)
  await save(first, { action: 'saveRole', role, appearance: { icon: 'tester' } })
  const before = scans
  await save(first, { ...plugin, appearance: { color: 'green' } })
  await save(first, { ...plugin, kind: 'role', appearance: { icon: 'designer', color: 'foreground' } })
  assert.equal(scans, before)
  assert.deepEqual(first.api.listRoles(), [role])
  dispose()
  await assert.rejects(save(first, plugin), /conflict/)
  const next = start()
  next.api.registerSkillSet(role.name, 'Reinstalled', provider, { icon: 'shield-outline', color: 'red' })
  state = await next.request({})
  assert.deepEqual(state.styles, [
    { kind: 'set', id: role.name, color: 'green' },
    { kind: 'role', id: role.name, icon: 'designer', color: 'foreground' },
  ])
  assert.deepEqual(state.collections[0].defaultAppearance, { icon: 'shield-outline', color: 'red' })
  await save(next, { ...plugin, appearance: {} })
  assert.equal(state.styles.length, 1)
  await save(next, { action: 'addDirectory', path: tmpdir(), label: 'Local', appearance: { icon: 'goal-outline', color: 'pink' } })
  const id = state.directories[0].id
  await save(next, { action: 'toggleDirectory', id })
  await save(next, { ...plugin, id, appearance: { color: 'blue' } })
  assert.deepEqual(state.styles.at(-1), { id, kind: 'set', color: 'blue' })
  await save(next, { action: 'removeDirectory', id })
  await save(next, { action: 'removeRole', id: role.name })
  assert.equal(state.styles, undefined)
})

async function libraryPanel({ compact = true, picker = true, load, refresh, clipboard, menuError = false, sessionMeta } = {}) {
  const client = await readFile(new URL('../plugins/role-library/client.js', import.meta.url), 'utf8')
  let factory, menu, cursor, tree, css, subscribe, main, column, target = null, toggles = 0, subscribeColumn
  const visits = []
  const events = new Map()
  const eventTarget = {
    addEventListener(name, fn) { events.set(name, fn) },
    removeEventListener(name, fn) { assert.equal(events.get(name), fn); events.delete(name) },
  }
  const collections = [{ id: 'spec-board', label: 'OpenSpec', skills: [
    { name: 'openspec-explore', description: 'Long skill description '.repeat(32) },
    { name: 'openspec-verify-change', description: 'Verify' },
  ] }]
  const data = { revision: '1', roles: [], collections, manual: [] }
  const notices = []
  const calls = []
  async function fetch(url, options) {
    assert.equal(url, '/api/local-role-library/settings')
    assert.equal(options.headers['x-role-library'], '1')
    if (!options.body && load) return load(data)
    if (options.body) {
      const body = JSON.parse(options.body)
      if (body.action === 'sessionMeta') return sessionMeta(data, options.signal)
      if (body.action === 'roleMenu') {
        if (menuError) return Response.json({ error: 'error' }, { status: 500 })
        return Response.json({ revision: data.revision, roles: data.roles,
          current: data.manual.find(item => item.id === body.id)?.role ?? '' })
      }
      if (body.action === 'models') return Response.json({ models: [
        { provider: 'a', providerName: 'A', model: 'one', name: 'One', efforts: [{ id: 'high', name: 'High' }] },
        { provider: 'b', providerName: 'B', model: 'two', name: 'Two', efforts: [] },
      ] })
      calls.push(body)
      assert.equal(data.revision, body.revision)
      if (body.action === 'refresh') return refresh ? refresh(data) : Response.json(data)
      if (body.action === 'saveRole') {
        const index = data.roles.findIndex(role => role.name === body.role.name)
        if (index >= 0) data.roles[index] = body.role
        else data.roles.push(body.role)
      }
      if (body.action === 'removeRole') data.roles = data.roles.filter(role => role.name !== body.id)
      if (body.action === 'addDirectory') {
        data.collections.unshift({ id: 'dir-test', label: body.label, path: body.path, enabled: true, skills: [] })
      }
      if (body.action === 'removeDirectory') data.collections = data.collections.filter(set => set.id !== body.id)
      if (body.action === 'toggleDirectory') {
        const set = data.collections.find(item => item.id === body.id)
        set.enabled = !set.enabled
      }
      if (body.action === 'assign') {
        data.manual = data.manual.filter(entry => entry.id !== body.id)
        if (body.role) data.manual.push({ id: body.id, role: body.role })
      }
      data.revision += '1'
    }
    return Response.json(data)
  }
  new Function('window', 'document', 'fetch', 'navigator', client)({
    ...eventTarget,
    __ModuleLoader__: { load(entry) { factory = entry.factory } },
  }, { ...eventTarget, createElement: () => ({}), head: { appendChild(style) { css = style.textContent } } }, fetch, { clipboard })
  const states = [], slots = new Map()
  const React = {
    useId: () => 'library',
    useRef(initial) {
      const index = cursor++
      return states[index] ??= { current: initial }
    },
    createElement(type, props, ...children) { return { type, props, children: children.flat(Infinity) } },
    useState(initial) {
      const index = cursor++
      if (!(index in states)) states[index] = initial
      return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value }]
    },
    useEffect(fn, deps) {
      const index = cursor++
      if (!states[index] || deps.some((value, i) => value !== states[index].deps[i])) {
        states[index]?.cleanup?.()
        states[index] = { deps, cleanup: fn() }
      }
    },
    useSyncExternalStore(fn, read) {
      subscribe = fn
      const snapshot = read()
      if (snapshot === target) subscribeColumn = fn
      return snapshot
    },
  }
  const plugin = factory(name => {
    if (name === 'react-dom') return { createPortal(children, node) {
      assert.equal(node, target)
      assert.equal(column, undefined, 'there can only be one navigation list')
      column = children
      return null
    } }
    assert.equal(name, 'react')
    return React
  })
  plugin.apply({
    locale: { register() {}, bind: () => key => key },
    layout: { selectPanel(id) { visits.push(id) }, toggleSidebar() { toggles++ } },
    slots: { inject(name, fn) { fn() }, register(options, component) { slots.set(options.name, { options, component }) },
      entries: name => picker && name === 'workspace.picker.directoryFlow' ? [{}] : [] },
    workspaces: { list: { getSnapshot: () => ({ archivedSessionIds: ['old'] }) } },
    contextMenus: { register(input) { menu = input }, notify(...args) { notices.push(args) } }, effect(fn) { fn() },
  })
  function setColumn(present) {
    const outlet = slots.get('sidebarCompact.column').component({})
    target = present ? {} : null
    outlet.props.ref(target)
  }
  if (compact) setColumn(true)
  function render() {
    cursor = 0
    column = undefined
    main = slots.get('main').component({ renderFactorySlot: (type, props) => ({ type, props, children: [] }) })
    tree = { children: [column, main] }
  }
  function find(type, label, node = tree) {
    if (node?.type === type && (!label || node.children.includes(label) || node.props?.['aria-label'] === label)) return node
    for (const child of node?.children ?? []) {
      if (child == null) continue
      const match = find(type, label, child)
      if (match) return match
    }
  }
  async function mount() {
    states.length = 0
    render()
    await new Promise(resolve => setImmediate(resolve))
    render()
  }
  const tabs = () => {
    const list = find('div', 'title')
    assert.equal(list.props.role, 'tablist')
    return {
      list,
      value: list.children.find(node => node.props['aria-selected']).children[0],
      onChange: name => find('button', name, list).props.onClick(),
    }
  }
  return { mount, tabs, render, find, calls, css, menu, notices, slots, data, events, visits, setColumn,
    watchColumn: callback => subscribeColumn(callback),
    get column() { return column }, get main() { return main }, get toggles() { return toggles },
    get subscribe() { return subscribe }, get selected() { return visits.at(-1) } }
}

test('Role Library registers a sidebar glyph for its main panel and the More menu', async () => {
  const { slots } = await libraryPanel()
  const { options, component } = slots.get('sidebar.panellist')
  assert.equal(options.id, 'local-role-library')
  assert.equal(options.id, slots.get('main').options.key)
  assert.equal(options.id, slots.get('sidebarCompact.page').options.id)
  assert.equal(options.id, slots.get('sidebarCompact.column').options.key)
  assert.equal(slots.get('sidebarCompact.page').component({}), null)
  assert.ok(!slots.has('sidebar.workspaces'), 'only sidebar-compact routes the session column')
  for (const size of [22, 16]) {
    const icon = component({ size, active: true })
    assert.equal(icon.type, 'svg')
    assert.equal(icon.props.width, size)
    assert.equal(icon.props.height, size)
  }
})

test('one metadata read serves all working rows, after Spec Board, and stale reads cannot undo a manual change', async () => {
  const tick = () => new Promise(resolve => setImmediate(resolve))
  let reads = 0, finish, firstSignal
  const panel = await libraryPanel({ sessionMeta(data, signal) {
    const response = Response.json({ badges: data.manual.map(({ id, role }) => ({
      sessionId: id, ...data.roles.find(item => item.name === role),
    })) })
    if (++reads > 1) return response
    firstSignal = signal
    return new Promise(resolve => { finish = () => resolve(response) })
  } })
  const { slots, data, menu, events } = panel
  data.roles.push(role, { ...role, name: 'QA', defaultAppearance: { icon: 'tester', color: 'blue' }, appearance: { color: 'teal' } })
  data.manual.push({ id: 'regular', role: 'Developer' })
  const entry = slots.get('threadShelves.sessionMeta')
  assert.equal(entry.options.id, 'role-library')
  assert.equal(entry.options.order, 20)
  const row = (sessionId, extra) => entry.component({ sessionId, workspaceId: 'w', shelf: 'working', compact: false, ...extra })
  assert.equal(row('manager'), null)
  const stop = panel.subscribe(() => {})
  const stopOther = panel.subscribe(() => {})
  await tick()
  assert.equal(reads, 1)
  const pick = async id => {
    const [entry] = await menu.resolve({ sessionId: 'manager' })
    await entry.children.find(item => item.id === id).run()
    await tick()
  }
  await pick('role-QA')
  assert.equal(firstSignal.aborted, true)
  finish()
  await tick()
  const badge = row('manager')
  assert.equal(badge.type, 'span')
  assert.equal(badge.props.title, 'manualRole · QA')
  assert.equal(badge.props.style['--rl-ink'], '#3fb8b0')
  assert.equal(badge.props.style.maxWidth, '45%', 'preserve room for the Change in older shared rows')
  assert.equal(row('manager', { row: 20 }).props.style.maxWidth, '100%')
  assert.equal(badge.children[0].props.width, 12)
  assert.equal(badge.children[1].children[0], 'QA')
  assert.equal(row('regular').children[1].children[0], 'Developer')
  assert.equal(row('manager', { compact: true }), null)
  assert.equal(row('unassigned'), null)
  assert.equal(reads, 2)
  data.roles[1].appearance = { color: 'pink' }
  await events.get('focus')()
  assert.equal(row('manager').props.style['--rl-ink'], '#e879b9')
  await pick('clear')
  assert.equal(row('manager'), null)
  assert.ok(row('regular'))
  stop()
  stopOther()
  assert.equal(events.size, 0)
  assert.equal(row('regular'), null)
})

test('role navigation, native session action, keyboard form submit and reload share the same settings', async () => {
  const panel = await libraryPanel()
  const { mount, tabs, render, find, calls, css, menu, slots, data } = panel
  await mount()
  function checkTab(value) {
    assert.equal(tabs().value, value)
    const item = find('button', value, tabs().list).props
    assert.equal(item.role, 'tab')
    assert.equal(item.tabIndex, 0)
    const panel = find('nav').children.find(node => node?.props?.role === 'tabpanel')
    assert.equal(panel.props.id, item['aria-controls'])
    assert.equal(panel.props['aria-labelledby'], item.id)
  }
  assert.deepEqual(tabs().list.children.map(item => item.children[0]), ['roles', 'sets'])
  checkTab('roles')
  tabs().onChange('sets')
  render()
  checkTab('sets')
  assert.ok(find('button', 'newSet'))
  const filter = value => {
    find('input').props.onChange({ target: { value } })
    render()
  }
  filter('spec')
  assert.ok(find('h2', 'OpenSpec'))
  filter('not-here')
  assert.ok(find('p', 'noResults'))
  tabs().onChange('sets')
  render()
  assert.equal(find('input').props.value, 'not-here')
  tabs().onChange('roles')
  render()
  checkTab('roles')
  assert.equal(find('input').props.value, '')
  find('button', 'add').props.onClick()
  render()
  await new Promise(resolve => setImmediate(resolve))
  render()
  const picker = name => find('select', undefined, find('label', name))
  const change = (name, value) => { picker(name).props.onChange({ target: { value } }); render() }
  assert.equal(picker('effort').props.disabled, true)
  const firstModel = find('option', 'A · One').props.value
  change('model', firstModel)
  change('effort', 'high')
  change('model', find('option', 'B · Two').props.value)
  assert.equal(picker('effort').props.disabled, true)
  assert.equal(picker('effort').props.value, '')
  change('model', firstModel)
  change('effort', 'high')
  find('input', undefined, find('label', 'name')).props.onChange({ target: { value: 'QA' } })
  render()
  assert.ok(find('label', 'rolePrompt'))
  assert.equal(find('textarea').props['aria-describedby'], find('small', 'promptHint').props.id)
  find('textarea').props.onChange({ target: { value: '检查边界条件。\n给出复现步骤。' } })
  render()
  const rule = css.match(/\.rl-check > input\[type=checkbox\] \{([^}]+)\}/)?.[1]
  assert.match(rule, /flex: none/)
  assert.match(rule, /width: 18px; height: 18px/)
  const skill = find('span', 'openspec-explore')
  assert.ok(skill)
  const row = find('label', skill)
  assert.equal(row.props.className, 'rl-check')
  assert.equal(row.children[0].props.type, 'checkbox')
  row.children[0].props.onChange({ target: { checked: true } })
  render()
  find('button', 'selected').props.onClick()
  render()
  assert.equal(find('button', 'selected').props['aria-pressed'], true)
  assert.equal(find('span', 'openspec-verify-change'), undefined)
  assert.equal(find('label', find('span', 'openspec-explore')).children[0].props.checked, true)
  assert.equal(calls.length, 0)
  assert.equal(find('button', 'save').props.type, 'submit')
  find('form').props.onSubmit({ preventDefault() {} })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls[0].role.name, 'QA')
  assert.deepEqual(calls[0].role.default_model, { provider: 'a', model: 'one', reasoning_effort: 'high' })
  assert.equal(calls[0].role.role_prompt, '检查边界条件。\n给出复现步骤。')
  assert.deepEqual(calls[0].role.skills, [{ source: 'spec-board', name: 'openspec-explore' }])
  await mount()
  filter('openspec-verify')
  assert.equal(find('article'), undefined)
  filter('EXPLORE')
  assert.ok(find('h2', 'QA'))
  const remove = find('button', 'remove QA', find('article'))
  remove.props.onClick()
  render()
  assert.equal(find('button', 'confirm').props.type, 'submit')
  find('button', 'cancel').props.onClick()
  render()
  assert.equal(calls.length, 1)
  const edit = find('button', 'edit QA')
  assert.equal(edit.props['aria-label'], 'edit QA')
  edit.props.onClick()
  render()
  await new Promise(resolve => setImmediate(resolve))
  render()
  assert.equal(picker('effort').props.value, 'high')
  assert.equal(find('button', 'selected').props['aria-pressed'], false)
  assert.ok(find('span', 'openspec-verify-change'))
  change('model', '')
  assert.equal(picker('effort').props.value, '')
  assert.equal(find('textarea').props.value, calls[0].role.role_prompt)
  find('button', 'cancel').props.onClick()
  render()
  assert.deepEqual(await menu.resolve({ sessionId: 'old' }), [])
  const visitsBeforeMenu = panel.visits.length
  const [entry] = await menu.resolve({ sessionId: 's' })
  await entry.children.find(item => item.label === 'QA').run()
  assert.deepEqual(data.manual, [{ id: 's', role: 'QA' }])
  assert.equal(panel.visits.length, visitsBeforeMenu)
  entry.children.find(item => item.id === 'manage').run()
  assert.equal(panel.visits.length, visitsBeforeMenu + 1)
  assert.equal(panel.selected, slots.get('sidebar.panellist').options.id)
})

test('sidebar-compact can attach, detach and reconnect without a duplicate list, losing drafts or reloading', async () => {
  let reads = 0
  const panel = await libraryPanel({ compact: false, load(data) { reads++; return Response.json(data) } })
  const { mount, render, find, setColumn, data, css, calls } = panel
  data.roles.push(role, { ...role, name: 'QA' })
  await mount()
  assert.ok(find('nav', undefined, panel.main))
  assert.equal(panel.column, undefined)
  find('input', 'findRole').props.onChange({ target: { value: 'csv' } })
  render()
  const unsubscribe = panel.watchColumn(render)
  setColumn(true)
  assert.ok(find('nav', undefined, panel.column))
  assert.equal(find('nav', undefined, panel.main), undefined)
  assert.equal(find('article', undefined, panel.column), undefined)
  assert.equal(find('input', 'findRole', panel.column).props.value, 'csv')
  assert.ok(find('h2', 'Developer', panel.main))
  assert.ok(find('small', role.role_prompt, panel.column))
  assert.equal(panel.toggles, 0, 'column placement is owned by the shell')
  find('button', find('span', 'QA', panel.column), panel.column).props.onClick()
  render()
  assert.ok(find('h2', 'QA', panel.main))
  assert.equal(panel.selected, panel.slots.get('main').options.key)
  assert.match(css, /\[data-sidebar-collapsed\] \.rl-root \.rl-when-folded/)
  assert.match(css, /@container scroll-state\(scrollable: bottom\)\s*\{\s*\.rl-column \.rl-list/)
  find('button', 'expand', panel.main).props.onClick()
  assert.equal(panel.toggles, 1)
  find('button', 'edit QA', panel.main).props.onClick()
  render()
  find('textarea').props.onChange({ target: { value: 'Changes in progress' } })
  render()
  setColumn(false)
  assert.equal(panel.column, undefined)
  assert.equal(find('textarea', undefined, panel.main).props.value, 'Changes in progress')
  setColumn(true)
  assert.equal(find('textarea', undefined, panel.main).props.value, 'Changes in progress')
  assert.ok(find('input', 'findRole', panel.column).props.disabled)
  find('button', 'cancel').props.onClick()
  render()
  assert.equal(find('input', 'findRole', panel.column).props.value, 'csv')
  assert.ok(find('h2', 'QA', panel.main))
  setColumn(false)
  assert.ok(find('button', 'back', panel.main))
  assert.ok(find('h2', 'QA', panel.main))
  unsubscribe()
  setColumn(true)
  assert.equal(panel.column, undefined, 'a disposed main panel is not notified')
  assert.equal(reads, 1)
  assert.deepEqual(calls, [])
})

test('sidebar-compact selects one detail, remembers each tab, and follows skill and role links', async () => {
  const { data, mount, tabs, find, render, calls } = await libraryPanel()
  data.roles.push(role, {
    name: 'QA', role_prompt: 'Verify the tests.\nReport failures.',
    skills: [{ source: 'spec-board', name: 'openspec-verify-change' }],
    default_model: { provider: 'a', model: 'one', reasoning_effort: 'high' },
  })
  data.collections.push({ id: 'sample', label: 'Samples', skills: [{ name: 'csv' }] })
  data.styles = [{ kind: 'role', id: 'QA', icon: 'tester', color: 'red' }]
  await mount()
  const entry = name => find('button', find('span', name, find('nav')), find('nav'))
  const click = node => { node.props.onClick(); render() }
  const filter = value => { find('input', 'findRole').props.onChange({ target: { value } }); render() }
  assert.equal(entry('Developer').props['aria-current'], 'page')
  assert.equal(entry('QA').children[0].props['data-color'], 'red')
  assert.equal(entry('QA').children[0].props['data-kind'], 'tester')
  assert.ok(find('h2', 'Developer'))
  assert.equal(find('h2', 'QA'), undefined)
  click(entry('QA'))
  assert.equal(entry('QA').props['aria-current'], 'page')
  assert.equal(entry('Developer').props['aria-current'], undefined)
  assert.equal(find('form'), undefined)
  assert.ok(find('p', data.roles[1].role_prompt))
  assert.ok(find('dd', 'one'))
  assert.ok(find('dd', 'high'))
  assert.ok(find('h4', 'openspec-verify-change'))
  filter('csv')
  assert.ok(find('h2', 'Developer'))
  filter('no-such-skill')
  assert.equal(find('article'), undefined)
  click(find('button', 'clearSearch'))
  assert.equal(find('input', 'findRole').props.value, '')
  assert.ok(find('h2', 'QA'))
  await find('button', 'refresh').props.onClick()
  render()
  assert.ok(find('h2', 'QA'))
  click(find('button', 'OpenSpec', find('article')))
  assert.equal(tabs().value, 'sets')
  assert.equal(entry('OpenSpec').props['aria-current'], 'page')
  assert.ok(find('details').props.open)
  click(find('button', 'QA', find('details')))
  assert.ok(find('h2', 'QA'))
  click(find('button', 'edit QA'))
  assert.ok(find('nav'))
  assert.ok(entry('Developer').props.disabled)
  assert.ok(find('input', 'findRole').props.disabled)
  assert.ok(find('button', 'sets').props.disabled)
  click(find('button', 'cancel'))
  assert.ok(find('h2', 'QA'))
  assert.deepEqual(calls.map(call => call.action), ['refresh'])
})

test('without a sidebar-compact outlet the list and details take turns in main and preserve the filter', async () => {
  const panel = await libraryPanel({ compact: false })
  const { mount, render, tabs, find } = panel
  await mount()
  let focus
  const navigate = key => {
    const { list } = tabs()
    list.props.onKeyDown({ key, preventDefault() {}, currentTarget: {
      querySelectorAll: () => list.children.map(node => ({ focus: () => { focus = node.children[0] } })),
    } })
    render()
    assert.equal(focus, tabs().value)
  }
  navigate('ArrowRight')
  assert.equal(tabs().value, 'sets')
  assert.ok(find('nav', undefined, panel.main))
  assert.equal(find('article'), undefined)
  find('input', 'findSet').props.onChange({ target: { value: 'spec' } })
  render()
  const selected = find('button', find('span', 'OpenSpec'), find('nav'))
  selected.props.onClick()
  render()
  assert.equal(find('nav'), undefined)
  assert.ok(find('h2', 'OpenSpec'))
  let restored = false
  selected.props.ref.current = {
    focus() { restored = true }, scrollIntoView() {},
  }
  assert.equal(find('button', 'back').props.autoFocus, true)
  find('button', 'back').props.onClick()
  render()
  assert.equal(restored, true)
  assert.ok(find('nav'))
  assert.equal(find('article'), undefined)
  assert.equal(find('input', 'findSet').props.value, 'spec')
  navigate('Home')
  assert.equal(tabs().value, 'roles')
  navigate('End')
  assert.equal(find('input', 'findSet').props.value, 'spec')
  assert.deepEqual(panel.visits, [])
})

test('new items become current, removing or disabling them never leaves stale detail actions', async () => {
  const { data, mount, render, tabs, find } = await libraryPanel()
  data.roles.push(role)
  await mount()
  const click = label => { find('button', label).props.onClick(); render() }
  const submit = async () => {
    find('form').props.onSubmit({ preventDefault() {} })
    await new Promise(resolve => setImmediate(resolve))
    render()
  }
  const field = (name, value) => {
    find('input', undefined, find('label', name)).props.onChange({ target: { value } })
    render()
  }
  click('add')
  assert.equal(find('input', undefined, find('label', 'name')).props.autoFocus, true)
  field('name', 'New role')
  await submit()
  assert.ok(find('h2', 'New role'))
  click('remove New role')
  assert.equal(find('button', 'cancel').props.autoFocus, true)
  await submit()
  assert.ok(find('h2', 'Developer'))
  tabs().onChange('sets')
  render()
  click('newSet')
  assert.equal(find('input', undefined, find('label', 'path')).props.autoFocus, true)
  field('path', '/skills')
  field('name', 'Local')
  await submit()
  assert.ok(find('h2', 'Local'))
  await find('button', 'disable').props.onClick()
  render()
  assert.ok(find('button', 'enable'))
  click('remove Local')
  await submit()
  assert.ok(find('h2', 'OpenSpec'))
  assert.equal(find('button', 'remove Local'), undefined)
})

test('editing under a search preserves it unless the saved role no longer matches', async () => {
  const { data, mount, render, find } = await libraryPanel()
  data.roles.push(role)
  await mount()
  const filter = () => find('input', 'findRole').props
  filter().onChange({ target: { value: 'CSV' } })
  render()
  const edit = () => { find('button', 'edit Developer').props.onClick(); render() }
  const save = async () => {
    find('form').props.onSubmit({ preventDefault() {} })
    await new Promise(resolve => setImmediate(resolve))
    render()
    assert.ok(find('h2', 'Developer'))
  }
  edit()
  assert.equal(find('textarea').props.autoFocus, true)
  find('textarea').props.onChange({ target: { value: 'Revised prompt' } })
  render()
  await save()
  assert.ok(find('p', 'Revised prompt'))
  assert.equal(filter().value, 'CSV')
  edit()
  find('input', undefined, find('label', find('span', 'csv'))).props.onChange({ target: { checked: false } })
  render()
  await save()
  assert.equal(filter().value, '')
  assert.ok(find('p', 'noSkills'))
})

test('load and refresh errors stay visible above both panes until retry, including on narrow screens', async () => {
  let fail = true
  const get = data => fail ? Response.json({ error: 'error' }, { status: 503 }) : Response.json(data)
  const panel = await libraryPanel({ load: get, refresh: get })
  const { tabs, find, render } = panel
  render()
  assert.ok(find('p', 'loading', panel.main))
  assert.ok(find('p', 'loading', panel.column))
  await new Promise(resolve => setImmediate(resolve))
  render()
  const alert = () => find('p', 'error', find('header'))
  const retry = async () => { await find('button', 'refresh').props.onClick(); render() }
  assert.equal(alert().props.role, 'alert')
  assert.equal(find('p', 'error', panel.main).props.role, 'alert')
  tabs().onChange('sets')
  render()
  assert.ok(alert())
  fail = false
  await retry()
  assert.equal(alert(), undefined)
  assert.ok(find('h2', 'OpenSpec'))
  fail = true
  await retry()
  assert.ok(alert())
  assert.ok(find('span', 'OpenSpec', find('nav')))
  fail = false
  await retry()
  assert.equal(alert(), undefined)
})

test('session submenu switches and clears the clicked session without disrupting the active editor', async () => {
  const panel = await libraryPanel()
  const { data, menu, mount, render, find, notices, calls } = panel
  data.roles.push(role, { ...role, name: 'QA', defaultAppearance: { icon: 'tester', color: 'blue' }, appearance: { color: 'green' } })
  data.manual.push({ id: 'active', role: 'QA' }, { id: 'other', role: role.name })
  await mount()
  find('button', 'add').props.onClick()
  render()
  find('input', undefined, find('label', 'name')).props.onChange({ target: { value: 'Draft' } })
  render()
  const beforeMenu = panel.visits.length
  const entries = async () => (await menu.resolve({ sessionId: 'other' }))[0].children
  const items = await entries()
  assert.equal(items[0].disabled, true)
  assert.match(items[0].label, /Developer.*✓/)
  assert.deepEqual(items[1].icon.appearance, { icon: 'tester', color: 'green' })
  await items[1].run()
  assert.equal(data.manual.find(item => item.id === 'other').role, 'QA')
  await (await entries()).find(item => item.id === 'clear').run()
  assert.deepEqual(data.manual, [{ id: 'active', role: 'QA' }])
  assert.equal((await entries()).some(item => item.id === 'clear'), false)
  assert.deepEqual(notices, [['assigned · QA', true], ['cleared', true]])
  assert.equal(panel.visits.length, beforeMenu)
  render()
  find('form').props.onSubmit({ preventDefault() {} })
  assert.equal(calls.at(-1).role.name, 'Draft')
  assert.equal(calls.at(-1).revision, '111')
})

test('empty and unavailable role menus retain the explicit management entry', async () => {
  for (const menuError of [false, true]) {
    const panel = await libraryPanel({ menuError })
    const [entry] = await panel.menu.resolve({ sessionId: 's' })
    assert.equal(entry.children[0].id, menuError ? 'unavailable' : 'empty')
    assert.equal(entry.children[0].disabled, true)
    assert.equal(entry.children[1].id, 'manage')
    assert.equal(panel.selected, undefined)
  }
})

test('the icon picker previews plugin defaults, supports keyboard selection, cancellation and reset', async () => {
  const { mount, tabs, render, find, calls, data } = await libraryPanel()
  data.collections[0].defaultAppearance = { icon: 'deliver-doc', color: 'teal' }
  data.styles = [{ kind: 'set', id: 'spec-board', color: 'red' }]
  await mount()
  tabs().onChange('sets')
  render()
  const trigger = () => find('button', 'appearance · OpenSpec').props
  const click = label => { find('button', label).props.onClick({ currentTarget: { focus() {} } }); render() }
  assert.equal(trigger()['data-kind'], 'deliver-doc')
  assert.equal(trigger()['data-color'], 'red')
  click('appearance · OpenSpec')
  const radios = label => find('div', label).children.filter(item => item.props?.role === 'radio')
  assert.equal(radios('icon').length, 21)
  assert.equal(radios('color').length, 10)
  assert.equal(radios('color').filter(item => item.props.tabIndex === 0).length, 1)
  click('shield-outline')
  click('foreground')
  assert.equal(trigger()['data-kind'], 'shield-outline')
  let focus
  find('div', 'color').props.onKeyDown({ key: 'ArrowRight', preventDefault() {},
    currentTarget: { querySelectorAll: () => radios('color').map(item => ({ focus: () => { focus = item.props.title } })) } })
  render()
  assert.equal(focus, 'blue')
  assert.equal(trigger()['data-color'], 'blue')
  trigger().onKeyDown({ key: 'Escape', stopPropagation() {} })
  render()
  assert.equal(trigger()['data-color'], 'red')
  assert.equal(trigger()['aria-expanded'], false)
  assert.deepEqual(calls, [])
  click('appearance · OpenSpec')
  click('reset')
  assert.equal(trigger()['data-color'], 'teal')
  await find('button', 'save').props.onClick()
  assert.deepEqual(calls[0], { action: 'saveAppearance', kind: 'set', id: 'spec-board', appearance: {}, revision: '1' })
})

test('the role row and editor both fall back to the registered appearance before the name', async () => {
  const { data, mount, find, render } = await libraryPanel()
  data.roles.push({ ...role, defaultAppearance: { icon: 'shield-outline', color: 'green' } })
  data.styles = [{ kind: 'role', id: role.name, color: 'red' }]
  await mount()
  const tile = find('button', 'appearance · Developer').props
  assert.equal(tile['data-kind'], 'shield-outline')
  assert.equal(tile['data-color'], 'red')
  find('button', 'edit Developer').props.onClick()
  render()
  find('button', 'reset').props.onClick()
  render()
  assert.equal(find('button', 'shield-outline').props['aria-checked'], true)
  assert.equal(find('button', 'green').props['aria-checked'], true)
})

test('role and local folder forms preview choices and save them with the form', async () => {
  for (const type of ['role', 'set']) {
    const { mount, tabs, render, find, calls } = await libraryPanel()
    await mount()
    const click = label => { find('button', label).props.onClick(); render() }
    if (type === 'set') { tabs().onChange('sets'); render(); click('newSet') }
    else click('add')
    const field = key => find('input', undefined, find('label', key)).props
    field('name').onChange({ target: { value: 'Developer' } })
    render()
    assert.equal(find('button', type === 'role' ? 'developer' : 'folder-open-outline').props['aria-checked'], true)
    if (type === 'set') { field('path').onChange({ target: { value: '/skills' } }); render() }
    click('globe-outline')
    click('amber')
    assert.equal(calls.length, 0)
    find('form').props.onSubmit({ preventDefault() {} })
    assert.deepEqual(calls[0].appearance, { icon: 'globe-outline', color: 'amber' })
  }
})

test('skill details expose copyable directory and file paths but no plugin management actions', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const copied = []
  const { mount, tabs, render, find, calls, data, css } = await libraryPanel({ clipboard: { writeText: path => copied.push(path) } })
  assert.match(css, /\.rl-path code\s*\{[^}]*font-family:\s*var\(--ds-font-family-code\b/)
  const root = join(tmpdir(), 'spec board', 'skills')
  const path = join(root, 'explore', 'SKILL.md')
  const set = data.collections[0]
  Object.assign(set, { rootPath: root, temporary: true })
  set.skills[0].path = path
  set.skills[1].path = join(root, 'verify', 'SKILL.md')
  await mount()
  tabs().onChange('sets')
  render()
  assert.ok(find('code', root))
  assert.ok(find('small', 'temporary'))
  assert.ok(find('summary', 'details · 2'))
  assert.ok(find('code', path, find('details')))
  assert.equal(find('button', 'disable'), undefined)
  assert.equal(find('button', 'remove'), undefined)
  await find('button', 'copyPath').props.onClick()
  await find('button', 'copyPath', find('details')).props.onClick()
  assert.deepEqual(copied, [root, path])
  assert.deepEqual(calls, [])
  find('input').props.onChange({ target: { value: path } })
  render()
  assert.ok(find('h2', 'OpenSpec'))
  assert.ok(find('span', 'copied'))
  t.mock.timers.tick(3000)
  render()
  assert.equal(find('span', 'copied'), undefined)
})

test('a virtual plugin still exposes skill details without a misleading copy action', async () => {
  const { mount, tabs, render, find } = await libraryPanel()
  await mount()
  tabs().onChange('sets')
  render()
  assert.ok(find('small', 'noPath'))
  assert.ok(find('h4', 'openspec-explore', find('details')))
  assert.equal(find('button', 'copyPath'), undefined)
})

test('adding a skill directory uses the DSH folder chooser and saves only on submit', async () => {
  const { mount, tabs, render, find, calls } = await libraryPanel()
  await mount()
  tabs().onChange('sets')
  render()
  find('button', 'newSet').props.onClick()
  render()
  const field = key => find('input', undefined, find('label', key)).props
  function choose() {
    const browse = find('button', 'browse')
    assert.equal(browse.props.type, 'button')
    browse.props.onClick()
    render()
    const flow = find('directory.browser').props
    assert.equal(flow.open, true)
    return flow
  }
  choose().onPicked('C:\\my skills\\工具\\')
  render()
  assert.equal(field('name').value, '工具')
  assert.equal(field('path').value, 'C:\\my skills\\工具\\')
  assert.equal(find('directory.browser'), undefined)
  choose().onPicked('/home/me/project/skills')
  render()
  assert.equal(field('name').value, 'skills')
  field('name').onChange({ target: { value: 'My skills' } })
  render()
  choose().onCancel()
  render()
  assert.equal(field('path').value, '/home/me/project/skills')
  choose().onError('picker unavailable')
  render()
  assert.ok(find('p', 'pickFailed'))
  choose().onPicked('/data/review')
  render()
  assert.equal(field('name').value, 'My skills')
  assert.equal(find('p', 'pickFailed'), undefined)
  assert.equal(calls.length, 0)
  find('form').props.onSubmit({ preventDefault() {} })
  assert.deepEqual(calls, [{ action: 'addDirectory', label: 'My skills', path: '/data/review', revision: '1' }])
})

test('a missing directory picker leaves the path editable', async () => {
  const { mount, tabs, render, find, calls } = await libraryPanel({ picker: false })
  await mount()
  tabs().onChange('sets')
  render()
  find('button', 'newSet').props.onClick()
  render()
  assert.equal(find('button', 'browse'), undefined)
  for (const [key, value] of [['path', '/data/skills'], ['name', 'Local']]) {
    find('input', undefined, find('label', key)).props.onChange({ target: { value } })
    render()
  }
  find('form').props.onSubmit({ preventDefault() {} })
  assert.equal(calls[0].path, '/data/skills')
})

test('refresh leaves the tabs, filters and list in place and never closes an editor opened meanwhile', async () => {
  let finish
  const { tabs, render, find, calls } = await libraryPanel({
    refresh: data => new Promise(resolve => { finish = () => resolve(Response.json(data)) }),
  })
  render()
  const list = () => find('nav').children.find(node => node?.props?.role === 'tabpanel')
  assert.equal(tabs().value, 'roles')
  assert.ok(find('p', 'loading', list()))
  await new Promise(resolve => setImmediate(resolve))
  render()
  tabs().onChange('sets')
  render()
  find('input').props.onChange({ target: { value: 'spec' } })
  render()
  const refresh = () => find('button', 'refresh', find('header')).props
  const pending = refresh().onClick()
  render()
  assert.equal(refresh()['aria-busy'], true)
  assert.equal(find('fieldset').props.disabled, false)
  assert.equal(find('p', 'loading'), undefined)
  assert.equal(tabs().value, 'sets')
  assert.equal(find('input').props.value, 'spec')
  assert.ok(find('span', 'OpenSpec', list()))
  assert.ok(find('h2', 'OpenSpec'))
  await refresh().onClick()
  assert.equal(calls.length, 1)
  find('button', 'newSet').props.onClick()
  render()
  const pathField = () => find('input', undefined, find('label', 'path')).props
  pathField().onChange({ target: { value: '/my/skills' } })
  finish()
  await pending
  render()
  assert.equal(pathField().value, '/my/skills')
})

const installed = { skip: !process.env.DSH_INSTALL_DIR }
const dsh = name => createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))('@deepseek-ai/' + name)

function legacySettings() {
  return {
    revision: 'original', registrations: ['spec-board'],
    directories: [{ id: 'dir-abc', path: tmpdir(), label: 'Local', enabled: false }],
    manual: [{ id: 'dev', role: 'Developer' }],
    roles: [
      { name: role.name, focus: role.role_prompt, skills: role.skills },
      { name: 'Planner', focus: '我的提示词\n{{unchanged}}', skills: [] },
      { name: 'Reviewer', focus: 'old', role_prompt: '', skills: [] },
      { name: 'QA', role_prompt: 'QA custom', skills: [] },
    ],
  }
}

test('failed prompt upgrade leaves the old settings intact and closes the domain', async () => {
  const table = storage()
  table.set('global', legacySettings())
  table.put = () => { throw new Error('disk full') }
  let closed = false
  await assert.rejects(library.openSettings({ async open() {
    return { table: () => table, close() { closed = true } }
  } }), /disk full/)
  assert.equal(closed, true)
  assert.deepEqual(table.get('global'), legacySettings())
})

test('DSH rewrites v1 role prompts once and can reopen them without legacy fields', installed, async t => {
  const { DomainFacility, defineDomain } = dsh('dsh-storage-domain')
  const { JsonStorageBackend } = dsh('dsh-storage-json')
  const dir = await mkdtemp(join(tmpdir(), 'role-migration-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  function storageDomain() {
    const backend = new JsonStorageBackend(dir)
    const facility = new DomainFacility({ storage: { backend: { get: () => backend } },
      emit() {}, logger: console }, { backend: 'json' })
    return { open: spec => facility.open(defineDomain(spec)) }
  }
  const raw = version => storageDomain().open({ name: 'local_role_library', version,
    tables: { settings: { valueSchema: { parse: value => value } } } })
  const old = await raw(1)
  await old.table('settings').put('global', legacySettings())
  await old.close()
  const migrated = await library.openSettings(storageDomain())
  const saved = migrated.table('settings').get('global')
  await migrated.close()
  assert.notEqual(saved.revision, 'original')
  assert.deepEqual(saved, { ...legacySettings(), revision: saved.revision, roles: [
    role, { name: 'Planner', role_prompt: '我的提示词\n{{unchanged}}', skills: [] },
    { name: 'Reviewer', role_prompt: '', skills: [] }, { name: 'QA', role_prompt: 'QA custom', skills: [] },
  ] })
  const disk = await raw(2)
  assert.deepEqual(disk.table('settings').get('global'), saved)
  await disk.close()
  const reopened = await library.openSettings(storageDomain())
  assert.deepEqual(reopened.table('settings').get('global'), saved)
  await reopened.close()
})

test('DSH directory skills are opt-in, preserve project and parent priority, and support refresh and detach',
  installed, async t => {
    const root = await mkdtemp(join(tmpdir(), 'role-library-'))
    t.after(() => rm(root, { recursive: true, force: true }))
    const dir = join(root, 'extra'), cwd = join(root, 'project')
    async function write(path, name, content) {
      await writeFile(path, '---\nname: ' + name + '\ndescription: fixture\n---\n' + content)
    }
    await mkdir(join(dir, 'csv'), { recursive: true })
    await mkdir(join(cwd, '.dsh', 'skills'), { recursive: true })
    await write(join(dir, 'csv', 'SKILL.md'), 'csv', 'from collection')
    await write(join(dir, 'sql.md'), 'sql', 'scoped only')
    await write(join(dir, 'more.md'), 'more', 'not selected')
    await write(join(cwd, '.dsh', 'skills', 'csv.md'), 'csv', 'from project')
    const ctx = new (dsh('cordis').Context)()
    new (dsh('dsh-skill').SkillRegistry)(ctx)
    const { createScope, FileSystemSkillProvider } = library.hostModules()
    const parent = {}, agent = { id: 'dev' }
    const inherited = createScope(ctx, parent)
    const scope = createScope(ctx, agent, { parent })
    agent.ctx = scope.ctx
    ctx.provide('agents', { list: () => [agent] })
    ctx.provide('workspaceRegistry', { archivedSessionIds: [] })
    ctx.provide('systemPrompt', { context() {} })
    const host = ctx.plugin(() => {})
    await host.await()
    t.after(async () => {
      await host.dispose()
      await scope.dispose()
      await inherited.dispose()
    })
    inherited.ctx.skills.registerProvider(control => new FileSystemSkillProvider(ctx, control, {
      dshHome: join(root, 'user'), agentsHome: join(root, 'agents'), bundledSkillDir: join(root, 'bundled'), watch: false,
    }))
    const { request, api } = library.createLibrary(host.ctx, storage(), library.hostModules())
    const send = async body => request({ ...body, revision: (await request({})).revision })
    const { collections: [set] } = await send({ action: 'addDirectory', label: 'Data', path: dir })
    assert.equal(set.rootPath, dir)
    assert.equal(set.skills.find(s => s.name === 'csv').path, await realpath(join(dir, 'csv', 'SKILL.md')))
    assert.equal(set.skills.find(s => s.name === 'sql').path, await realpath(join(dir, 'sql.md')))
    assert.deepEqual(set.skills.map(s => s.name).sort(), ['csv', 'more', 'sql'])
    const get = async (name, path = cwd, scope = agent) => (await ctx.skills.get(name, { scope, cwd: path }))?.content
    assert.equal(await get('sql'), undefined)
    const skills = ['sql', 'csv'].map(name => ({ source: set.id, name }))
    await send({ action: 'saveRole', role: { ...role, skills } })
    const linked = api.assign('example', () => [{ role: 'Developer' }])
    assert.equal(await get('csv'), 'from project')
    assert.equal(await get('csv', root), 'from collection')
    assert.equal(await get('sql'), 'scoped only')
    assert.equal(await get('sql', cwd, parent), undefined)
    assert.equal(await get('more'), undefined)
    await send({ action: 'toggleDirectory', id: set.id })
    assert.equal(await get('sql'), undefined)
    await send({ action: 'toggleDirectory', id: set.id })
    assert.equal(await get('sql'), 'scoped only')
    await write(join(dir, 'fourth.md'), 'fourth', 'new skill')
    const refreshed = await send({ action: 'refresh' })
    assert.equal(refreshed.collections[0].skills.length, 4)
    assert.equal(await get('fourth'), undefined)
    await send({ action: 'removeDirectory', id: set.id })
    assert.equal(await get('sql'), undefined)
    assert.match(await readFile(join(dir, 'sql.md'), 'utf8'), /scoped only/)
    linked.dispose()
  })

test('installed Cordis connects both load orders and disconnects on Role Library unload', installed, async () => {
  for (const order of [[board, library], [library, board]]) {
    const ctx = new (dsh('cordis').Context)()
    new (dsh('dsh-skill').SkillRegistry)(ctx)
    const routes = new Map()
    const tables = new Map()
    ctx.provide('agents', { list: () => [] })
    ctx.provide('agentPresets', { composedPreset: () => 'standard' })
    ctx.provide('workspaceRegistry', { list: () => [], archivedSessionIds: [] })
    ctx.provide('storageDomain', { async open(spec) {
      if (!tables.has(spec.name)) tables.set(spec.name, storage())
      return { table: () => tables.get(spec.name), close() {} }
    } })
    ctx.provide('systemPrompt', { context() {} })
    ctx.provide('connection', { fetch: { register(route) {
      routes.set(route.path, route.fetch)
      return () => routes.delete(route.path)
    } } })
    const call = async action => {
      const path = '/api/local-task-board/tasks'
      const res = await routes.get(path)(new Request('http://localhost' + path, {
        headers: { 'x-task-board': '1' }, method: action ? 'POST' : 'GET', body: action && JSON.stringify({ action }),
      }))
      assert.equal(res.status, 200)
      return (await res.json()).roleLibrary
    }
    const fibers = new Map()
    const start = async mod => {
      const fiber = ctx.plugin(mod)
      fibers.set(mod, fiber)
      await fiber.await()
      await new Promise(resolve => setImmediate(resolve))
    }
    try {
      await start(order[0])
      if (order[0] === board) assert.equal((await call()).available, false)
      await start(order[1])
      assert.equal((await call()).available, true)
      assert.equal((await call()).registered, false)
      assert.ok((await call('registerRoles')).names.includes('Developer'))
      await fibers.get(library).dispose()
      assert.equal((await call()).available, false)
      await start(library)
      assert.equal((await call()).registered, true)
      assert.deepEqual(tables.get('local_role_library').get('global').roles[0].defaultAppearance,
        { icon: 'developer', color: 'blue' })
      await fibers.get(board).dispose()
      assert.ok(ctx.roleLibrary.listRoles().length)
      assert.deepEqual([...routes.keys()], ['/api/local-role-library/settings'])
    } finally {
      for (const fiber of fibers.values()) await fiber.dispose()
    }
  }
})
