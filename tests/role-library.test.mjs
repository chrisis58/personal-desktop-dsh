import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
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

test('role navigation, native session action, keyboard form submit and reload share the same settings', async () => {
  const client = await readFile(new URL('../plugins/role-library/client.js', import.meta.url), 'utf8')
  let factory, menu, selected, cursor, tree, css
  const collections = [{ id: 'spec-board', label: 'OpenSpec', skills: [
    { name: 'openspec-explore', description: 'Long skill description '.repeat(32) },
    { name: 'openspec-verify-change', description: 'Verify' },
  ] }]
  const data = { revision: '1', roles: [], collections, manual: [] }
  const calls = []
  async function fetch(url, options) {
    assert.equal(url, '/api/local-role-library/settings')
    assert.equal(options.headers['x-role-library'], '1')
    if (options.body) {
      const body = JSON.parse(options.body)
      if (body.action === 'models') return Response.json({ models: [
        { provider: 'a', providerName: 'A', model: 'one', name: 'One', efforts: [{ id: 'high', name: 'High' }] },
        { provider: 'b', providerName: 'B', model: 'two', name: 'Two', efforts: [] },
      ] })
      calls.push(body)
      assert.equal(data.revision, body.revision)
      if (body.action === 'saveRole') data.roles.push(body.role)
      if (body.action === 'assign') data.manual.push({ id: body.id, role: body.role })
      data.revision += '1'
    }
    return Response.json(data)
  }
  new Function('window', 'document', 'fetch', client)({
    __ModuleLoader__: { load(entry) { factory = entry.factory } },
  }, { createElement: () => ({}), head: { appendChild(style) { css = style.textContent } } }, fetch)
  const states = [], slots = new Map()
  const SegmentedTabs = Symbol('SegmentedTabs')
  const plugin = factory(name => name === '@deepseek-ai/dsh-client-ui-primitives/client' ? { SegmentedTabs } : ({
    useId: () => 'library',
    createElement(type, props, ...children) { return { type, props, children: children.flat(Infinity) } },
    useState(initial) {
      const index = cursor++
      if (!(index in states)) states[index] = initial
      return [states[index], value => { states[index] = value }]
    },
    useEffect(fn, deps) {
      const index = cursor++
      if (!states[index] || deps.some((value, i) => value !== states[index].deps[i])) {
        states[index]?.cleanup?.()
        states[index] = { deps, cleanup: fn() }
      }
    },
    useSyncExternalStore(_subscribe, read) { return read() },
  }))
  plugin.apply({
    locale: { register() {}, bind: () => key => key }, layout: { selectPanel(id) { selected = id } },
    slots: { inject(name, fn) { fn() }, register(options, component) { slots.set(options.name, { options, component }) } },
    workspaces: { list: { getSnapshot: () => ({ archivedSessionIds: ['old'] }) } },
    contextMenus: { register(input) { menu = input } }, effect(fn) { fn() },
  })
  function render() { cursor = 0; tree = slots.get('main').component() }
  function find(type, label, node = tree) {
    if (node?.type === type && (!label || node.children.includes(label))) return node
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
  await mount()
  const tabs = () => find(SegmentedTabs).props
  function checkTab(value) {
    assert.equal(tabs().size, 'sm')
    assert.equal(tabs().label, 'title')
    assert.equal(tabs().value, value)
    const item = tabs().items.find(item => item.value === value)
    const panel = find('div', undefined, tree).children.find(node => node?.props?.role === 'tabpanel')
    assert.equal(panel.props.id, item.panelId)
    assert.equal(panel.props['aria-labelledby'], item.id)
  }
  assert.deepEqual(tabs().items.map(item => item.label), ['roles', 'sets'])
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
  assert.ok(find('h3', 'OpenSpec'))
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
  find('input').props.onChange({ target: { value: 'QA' } })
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
  assert.ok(find('h3', 'QA'))
  const remove = find('article').children.find(child => child?.props?.['aria-label'] === 'remove QA')
  remove.props.onClick()
  render()
  assert.equal(find('button', 'confirm').props.type, 'submit')
  find('button', 'cancel').props.onClick()
  render()
  assert.equal(calls.length, 1)
  const edit = find('button', undefined, find('article'))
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
  assert.deepEqual(menu.resolve({ sessionId: 'old' }), [])
  menu.resolve({ sessionId: 's' })[0].run()
  assert.equal(selected, slots.get('sidebar.panellist').options.id)
  render()
  await find('button', 'QA').props.onClick()
  assert.deepEqual(data.manual, [{ id: 's', role: 'QA' }])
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
      await fibers.get(board).dispose()
      assert.ok(ctx.roleLibrary.listRoles().length)
      assert.deepEqual([...routes.keys()], ['/api/local-role-library/settings'])
    } finally {
      for (const fiber of fibers.values()) await fiber.dispose()
    }
  }
})
