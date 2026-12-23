const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const test = require('node:test')
const vm = require('node:vm')
const catalog = require('../catalog/plugins.json')

// Run the shipped client with the detail slot contract and an isolated clipboard.
function harness(clipboard) {
  let action, messages, status
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useEffect() {},
    useState: initial => [initial, value => { status = value }],
  }
  const modules = {
    react,
    '@deepseek-ai/dsh-client-ui-primitives/client': { Button: 'button' },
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
    return action({ subject: { kind, pkg: { name, installed: true, ...extra } }, t: id => messages.zh[id] })
  }
  return { detail, status: () => status }
}

test('only installed, non-official bundles with package names offer the action', () => {
  const { detail } = harness()
  for (const kind of ['row', 'item']) assert.equal(detail('example', {}, kind), null)
  assert.equal(detail('example', { installed: false }), null)
  assert.equal(detail('example', { official: true }), null)
  for (const name of [undefined, '', 'file:relative', '../bundle', 'org/pkg', '@local/bad.slug', 'a@1', 'https://example.org']) {
    assert.equal(detail(name), null)
  }
})

test('only name and category are copied, and available categories match the catalog', async () => {
  const writes = []
  const { detail, status } = harness({ writeText: text => writes.push(JSON.parse(text)) })
  for (const name of ['dsh-context', '@scope/example', '@local/example']) {
    const view = detail(name, { enabled: false, version: '1.2.3', rows: [{ rowId: 'private' }], path: 'private' })
    const [select, button] = view.type(view.props).children
    if (name.startsWith('@local/')) {
      assert.equal(select, false)
    } else {
      const options = Array.from(select.children[0], option => option.props.value)
      assert.deepEqual(options.sort(), Object.keys(catalog.metadata.categories).filter(id => id !== 'local').sort())
    }
    await button.props.onClick()
    assert.equal(status(), 'copied')
    assert.deepEqual(writes.pop(), { name, category: select ? 'workflow' : 'local' })
  }
})

test('missing or denied clipboard offers manual copy', async () => {
  for (const clipboard of [undefined, { async writeText() { throw Error('denied') } }]) {
    const { detail, status } = harness(clipboard)
    const view = detail('example')
    await view.type(view.props).children[1].props.onClick()
    assert.equal(status(), 'manual')
  }
})
