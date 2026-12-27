// Run from the workspace with node --test tests/sidebar-compact.test.cjs
const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')

const source = readFileSync(join(__dirname, '../plugins/sidebar-compact/client.js'), 'utf8')

// DSH notifies on *all* layout changes and rejects unknown main keys.
// The workspace outlet is a single slot, lowest priority wins.
function mount({ desktop = true, width = 1200, collapsed = false, height = 120, active = null } = {}) {
  const effects = [], entries = [], frames = new Map(), subscriptions = new Map()
  const state = { width, collapsed, height, active, toggles: 0, styles: 0 }
  const missing = new Set()
  const subscribe = (name, fn) => {
    if (!subscriptions.has(name)) subscriptions.set(name, new Set())
    const set = subscriptions.get(name)
    set.add(fn)
    return () => set.delete(fn)
  }
  const emit = name => { for (const fn of subscriptions.get(name) || []) fn() }
  const list = name => entries.filter(x => x.options.name === name)
    .sort((a, b) => (a.options.priority ?? 0) - (b.options.priority ?? 0))
  function register(options, component) {
    const row = { options, component }
    if (options.name === 'sidebar.workspaces') {
      assert.ok(!list(options.name).some(x => x.options.priority === options.priority))
    }
    entries.push(row)
    emit(options.name)
    return () => {
      if (!entries.includes(row)) return
      entries.splice(entries.indexOf(row), 1)
      emit(options.name)
    }
  }
  const effect = fn => effects.push(fn())
  function selectPanel(id) {
    if (missing.has(id)) throw new Error('unregistered')
    state.active = id
    emit('layout')
  }
  function toggleSidebar() {
    state.collapsed = !state.collapsed
    state.toggles++
    emit('layout')
  }
  const ctx = {
    effect,
    locale: { register: () => () => {} },
    slots: { subscribe, entriesOfSlot: list, register, inject: (_, fn) => effect(fn) },
    layout: {
      selectPanel, toggleSidebar,
      panelInfo: {
        getSnapshot: () => ({ activePanelId: state.active }),
        subscribe: fn => subscribe('layout', fn),
      },
    },
  }
  const frame = {
    hasAttribute: name => name === 'data-sidebar-collapsed' && state.collapsed,
    getBoundingClientRect: () => ({ width: state.width }),
    querySelector: selector => selector.includes('workspaces')
      ? { children: [{ getBoundingClientRect: () => ({ height: state.height }) }] }
      : {},
  }
  const document = {
    documentElement: { hasAttribute: name => desktop && name === 'data-windows-titlebar' },
    querySelectorAll: () => [],
    querySelector: selector => selector === '[data-shell-overlay]' ? { parentElement: frame } : null,
    createElement: () => ({ setAttribute() {}, remove() { state.styles-- } }),
    head: { append() { state.styles++ } },
  }
  const react = {
    Component: class {},
    createElement: (type, props, ...children) => ({ type, props, children: children.flat(Infinity) }),
    useState: init => [typeof init === 'function' ? init() : init, () => {}],
    useEffect() {},
    useSyncExternalStore: (_, read) => read(),
  }
  let definition, sequence = 0
  const window = {
    __ModuleLoader__: { load: entry => { definition = entry } },
    requestAnimationFrame(fn) { frames.set(++sequence, fn); return sequence },
    cancelAnimationFrame(id) { frames.delete(id) },
  }
  vm.runInNewContext(source, { window, document, console: { warn() {}, error() {} } })
  assert.equal(definition.id, '@local/sidebar-compact')
  register({ name: 'sidebar.workspaces', priority: -1000 }, () => 'sessions')
  definition.factory(() => react).apply(ctx)
  const paint = () => {
    for (const [id, fn] of [...frames]) {
      frames.delete(id)
      fn()
    }
  }
  const overlay = id => list('shell.overlay').find(x => x.options.id === 'sidebar-compact.' + id).component({})
  const rail = () => overlay('rail')
  return {
    state, missing, register, paint, rail, toggleSidebar, selectPanel,
    visit(id) { selectPanel(id); paint() },
    home() { rail().children[0].children[0].props.onClick(); paint() },
    history: () => overlay('history').children.map(button => button.props),
    column: () => list('sidebar.workspaces')[0].component({}),
    dispose() {
      for (const release of effects.reverse()) release()
      assert.equal(state.styles, 0)
      assert.equal(frames.size, 0)
      for (const [key, listeners] of subscriptions) assert.equal(listeners.size, 0, key)
      assert.equal(list('sidebar.workspaces').length, 1)
      assert.equal(list('shell.overlay').length, 0)
    },
  }
}

test('default, A, B, hot replacement, failed column and fallback', () => {
  const app = mount()
  const add = id => app.register({ name: 'sidebarCompact.column', key: id }, () => id)
  add('a')
  const remove = add('b')
  assert.equal(app.column(), 'sessions')
  app.visit('a')
  assert.equal(app.column().children[0].props.panelId, 'a')
  app.visit('b')
  assert.equal(app.column().children[0].props.panelId, 'b')
  remove()
  assert.equal(app.column(), 'sessions')
  add('b')
  const boundary = app.column()
  boundary.type.prototype.componentDidCatch.call({ props: boundary.props }, new Error('bad column'))
  assert.equal(app.column(), 'sessions')
  app.visit('a')
  assert.equal(app.column().children[0].props.panelId, 'a')
  app.dispose()
})

test('manual changes survive notifications and same-frame navigation is coalesced', () => {
  const app = mount()
  app.visit('plugins')
  assert.equal(app.state.collapsed, true)
  app.toggleSidebar()
  app.paint()
  app.visit('plugins')
  assert.equal(app.state.collapsed, false)
  app.selectPanel(null)
  app.visit('plugins')
  assert.equal(app.state.toggles, 2)
  app.dispose()
})

test('frame breakpoint and late page declarations, including web at 1024px', () => {
  for (const desktop of [false, true]) {
    const app = mount({ desktop, width: 1024 })
    app.visit('files')
    assert.ok(app.state.collapsed)
    const remove = app.register({ name: 'sidebarCompact.page', id: 'files' }, () => null)
    app.paint()
    assert.ok(!app.state.collapsed)
    remove()
    app.paint()
    assert.ok(app.state.collapsed)
    app.state.width = 1023
    app.visit(null)
    assert.ok(app.state.collapsed)
    if (!desktop) assert.equal(app.rail(), null)
    app.dispose()
  }
})

test('cold Home, empty workspace and independent page content', () => {
  const app = mount({ collapsed: true, height: 0 })
  app.home()
  assert.ok(!app.state.collapsed)
  app.visit('plugins')
  app.home()
  assert.ok(app.state.collapsed)
  app.register({ name: 'sidebarCompact.page', id: 'files' }, () => null)
  app.visit('files')
  assert.ok(app.state.collapsed)
  app.register({ name: 'sidebarCompact.column', key: 'files' }, () => 'tree')
  app.paint()
  assert.ok(!app.state.collapsed)
  app.dispose()
})

test('startup on a panel and a Home request superseded within one frame', () => {
  const app = mount({ active: 'plugins' })
  app.paint()
  assert.ok(app.state.collapsed)
  app.rail().children[0].children[0].props.onClick()
  app.visit('automation')
  assert.ok(app.state.collapsed)
  assert.equal(app.state.toggles, 1)
  app.dispose()
})

test('history skips removed pages, keeps forward, and branches on new navigation', () => {
  const app = mount()
  app.visit('a')
  app.visit('b')
  app.missing.add('a')
  app.history()[0].onClick()
  assert.equal(app.state.active, null)
  assert.equal(app.history()[0].disabled, true)
  app.history()[1].onClick()
  assert.equal(app.state.active, 'b')
  app.history()[0].onClick()
  app.visit('c')
  assert.equal(app.history()[1].disabled, true)
  app.history()[0].onClick()
  assert.equal(app.state.active, null)
  app.dispose()
})

test('DSH 0.4 admits every local bundle before client registration',
  { skip: !process.env.DSH_INSTALL_DIR }, () => {
    const { evaluatePluginCompatibility } = require(join(process.env.DSH_INSTALL_DIR, '../dsh-app-boot/lib/index.js'))
    for (const entry of readdirSync(join(__dirname, '../plugins'), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const pkg = require('../plugins/' + entry.name + '/package.json')
      for (const version of ['0.4.0-rc.1', '0.4.0']) {
        assert.equal(evaluatePluginCompatibility(pkg, {}, version), undefined, pkg.name + ' on ' + version)
      }
    }
  })

test('Home and actions survive an empty panel list and throwing labels', () => {
  const app = mount()
  app.register({ name: 'sidebarCompact.railAction', id: 'files' }, () => 'files')
  const items = () => app.rail().children[0].children[1].children.filter(Boolean)
  assert.equal(items()[0].props['data-rail-key'], 'action:files')
  app.register({ name: 'sidebar.panellist', id: 'bad', label() { throw Error() } }, () => null)
  assert.equal(items()[0].props['aria-label'], 'bad')
  assert.equal(items().length, 2)
  app.dispose()
})

test('unload cancels scheduled work and releases only a plugin-owned fold', () => {
  const pending = mount()
  pending.selectPanel('plugins')
  pending.dispose()
  pending.paint()
  assert.equal(pending.state.toggles, 0)
  const app = mount()
  app.visit('plugins')
  app.dispose()
  assert.ok(!app.state.collapsed)
  const manual = mount({ collapsed: true })
  manual.visit('plugins')
  manual.dispose()
  assert.ok(manual.state.collapsed)
})
