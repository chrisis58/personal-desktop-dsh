const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const test = require('node:test')
const vm = require('node:vm')
const catalog = require('../catalog/plugins.json')

// Run the shipped client with the detail slot contract and an isolated clipboard.
function harness(clipboard) {
  let action, messages, state
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useEffect() {},
    useState: initial => [state ?? initial, value => { state = value }],
  }
  const modules = {
    react,
    '@deepseek-ai/dsh-client-ui-primitives/client': { Button: 'button', Menu: 'menu' },
  }
  const ctx = {
    effect: fn => fn(),
    locale: { register: (_, dict) => { messages = dict } },
    slots: {
      inject: (name, fn) => {
        assert.equal(name, 'plugins.detail.actions')
        fn()
      },
      register: (slot, component) => {
        assert.equal(slot.name, 'plugins.detail.actions')
        action = component
      },
    },
  }
  const loader = { load: mod => mod.factory(id => modules[id]).apply(ctx) }
  vm.runInNewContext(readFileSync(require.resolve('../plugins/catalog-entry-copy/client.js'), 'utf8'), {
    window: { __ModuleLoader__: loader }, navigator: { clipboard },
    document: { createElement: () => ({}), head: { append() {} } },
  })
  function detail(name, extra = {}, kind = 'bundle') {
    state = undefined
    return action({ subject: { kind, pkg: { name, installed: true, ...extra } }, t: id => messages.zh[id] })
  }
  return { detail, status: () => state?.status }
}

const menu = view => view.type(view.props).children[0].props

test('only installed, non-official bundles with package names offer the action', () => {
  const { detail } = harness()
  for (const kind of ['row', 'item']) assert.equal(detail('example', {}, kind), null)
  assert.equal(detail('example', { installed: false }), null)
  assert.equal(detail('example', { official: true }), null)
  for (const name of [undefined, '', 'file:relative', '../bundle', 'org/pkg', '@local/bad.slug', 'a@1', 'https://example.org']) {
    assert.equal(detail(name), null)
  }
})

test('opening and dismissing the menu leaves the clipboard untouched', async () => {
  const writes = []
  const { detail } = harness({ writeText: text => writes.push(text) })
  const view = detail('example')
  assert.equal(menu(view).open, false)
  menu(view).anchor.props.onClick()
  assert.equal(menu(view).open, true)
  await menu(view).onSelect('local')
  menu(view).onClose()
  assert.equal(menu(view).open, false)
  await menu(view).onSelect('ui')
  assert.deepEqual(writes, [])
})

test('every package gets the same functional categories and only the chosen entry is copied', async () => {
  const writes = []
  const { detail, status } = harness({ writeText: text => writes.push(JSON.parse(text)) })
  for (const name of ['dsh-context', '@scope/example', '@local/example']) {
    const view = detail(name, { enabled: false, version: '1.2.3', rows: [{ rowId: 'private' }], path: 'private' })
    const options = Array.from(menu(view).items.filter(item => !item.type), item => item.id)
    assert.deepEqual(options, Object.keys(catalog.metadata.categories))
    assert.ok(!options.includes('local'))
    for (const category of options) {
      menu(view).anchor.props.onClick()
      await menu(view).onSelect(category)
      assert.equal(status(), 'copied')
      assert.equal(menu(view).open, false)
      assert.deepEqual(writes.splice(0), [{ name, category }])
    }
  }
})

test('missing or denied clipboard offers manual copy', async () => {
  for (const clipboard of [undefined, { async writeText() { throw Error('denied') } }]) {
    const { detail, status } = harness(clipboard)
    const view = detail('example')
    menu(view).anchor.props.onClick()
    await menu(view).onSelect('sessions')
    assert.equal(status(), 'manual')
    const fallback = view.type(view.props).children[1]
    assert.deepEqual(JSON.parse(fallback.props.text), { name: 'example', category: 'sessions' })
  }
})
