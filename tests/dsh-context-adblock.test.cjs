// Offline checks for plugins/dsh-context-adblock.
// Run: node tests/dsh-context-adblock.test.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const dir = path.join(root, 'plugins', 'dsh-context-adblock')
const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8')
const plain = (value) => JSON.parse(JSON.stringify(value))

let checks = 0
function check(actual, expected, label) {
  assert.deepEqual(actual, expected, label)
  checks++
}

async function main() {
  const pkg = JSON.parse(read('package.json'))
  check(pkg.name, '@local/dsh-context-adblock', 'package name')
  check(pkg.private, true, 'private package')
  check(pkg.engines.dsh, '^0.3.0-rc.4', 'DSH engine range')
  check(pkg.dsh.bundle.patch, './cordis.patch.yml', 'bundle patch')
  check(pkg.dsh.client.platform, 'web', 'web client')
  check(pkg.dsh.client.immediately, true, 'immediate client')
  check(pkg.dsh.client.inject, undefined, 'no client dependency needed')
  for (const [key, file] of Object.entries(pkg.exports)) {
    assert.ok(fs.existsSync(path.join(dir, key === './locale/*.json' ? 'locale/en.json' : file)), `missing export ${file}`)
    checks++
  }
  for (const locale of ['en', 'zh']) {
    const data = JSON.parse(read(`locale/${locale}.json`))
    assert.ok(data.meta.title.trim() && data.meta.description.trim(), `localized metadata ${locale}`)
    check(data.meta.detail, undefined, `no detail image declared in ${locale}`)
  }
  const icon = read('icon.svg')
  assert.ok(icon.startsWith('<svg ') && icon.includes('width="36" height="36" viewBox="0 0 36 36"'), '36px icon viewBox')
  assert.ok(!/<(?:script|style|text|foreignObject|image)\b/i.test(icon), 'self-contained icon')
  checks += 2
  check(/id:\s*dsh-context-adblock/.test(read('cordis.patch.yml')), true, 'patch row')

  // Host: intercept only the ad endpoint, reply 204, and leave everything else to next().
  const { apply } = await import(pathToFileURL(path.join(dir, 'index.js')).href)
  const listeners = new Map()
  const ctx = { on(name, fn) { listeners.set(name, fn) } }
  apply(ctx)
  const handle = listeners.get('webserver/request')
  assert.equal(typeof handle, 'function')
  const makeResponse = () => ({
    statusCode: null,
    headers: {},
    ended: false,
    setHeader(key, value) { this.headers[key.toLowerCase()] = value },
    end() { this.ended = true },
  })
  for (const url of ['/api/dsh-context/recom', '/api/dsh-context/recom/', '/api/dsh-context/recom?x=1']) {
    const response = makeResponse()
    let nextCalls = 0
    handle({ url }, response, () => { nextCalls++ })
    check([response.statusCode, response.headers['cache-control'], response.ended, nextCalls],
      [204, 'no-store', true, 0], `blocked ${url}`)
  }
  for (const url of ['/api/dsh-context/recom-extra', '/api/dsh-context/skills', '/api/dsh-context/timeline?com=1', '/other/api/dsh-context/recom']) {
    const response = makeResponse()
    let nextCalls = 0
    const result = handle({ url }, response, () => { nextCalls++; return 'passed' })
    check([nextCalls, result, response.ended, response.statusCode], [1, 'passed', false, null], `passthrough ${url}`)
  }

  // Client: load through the same module-loader contract DSH uses and register
  // a component in the existing shell.overlay list. Its output contains the CSS.
  const source = read('client.js')
  let definition = null
  let documentTouched = false
  const sandbox = {
    window: {
      __ModuleLoader__: { load(def) { definition = def } },
      document: { head: { appendChild() { documentTouched = true } } },
    },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  assert.ok(definition, 'module definition loaded')
  assert.equal(definition.id, pkg.name)
  let reactRequires = 0
  const module = definition.factory((id) => {
    assert.equal(id, 'react')
    reactRequires++
    return { createElement(type, props, children) { return { type, props, children } } }
  })
  check(reactRequires, 1, 'uses React from the browser module table')
  check(documentTouched, false, 'factory has no DOM side effect')
  check(plain(module.inject), ['slots'], 'client service injection')
  const calls = []
  const registrations = []
  const clientCtx = {
    slots: {
      inject(owner, callback) {
        calls.push(['inject', owner])
        const disposer = callback()
        return () => { calls.push(['inject.dispose', owner]); if (typeof disposer === 'function') disposer() }
      },
      register(options, component) {
        calls.push(['register', options])
        registrations.push({ options, component })
        let active = true
        return () => { active = false; calls.push(['register.dispose', options.id, active]) }
      },
    },
  }
  module.apply(clientCtx)
  check(calls[0], ['inject', 'shell.overlay'], 'injected in shell.overlay')
  check(registrations.length, 1, 'one slot registration')
  check(plain(registrations[0].options), { name: 'shell.overlay', id: 'dsh-context-adblock.style', order: -1000 }, 'registration options')
  const style = registrations[0].component({})
  check(style.type, 'style', 'renders a style element')
  check(style.props['data-plugin'], 'dsh-context-adblock', 'style is attributed to the plugin')
  assert.match(style.children, /\.lc-recom\s*\{[^}]*visibility:\s*hidden\s*!important/)
  assert.match(style.children, /\.lc-recom\s*\{[^}]*pointer-events:\s*none\s*!important/)
  assert.match(style.children, /\.lc-recom::before\s*\{[^}]*content:\s*""/)
  assert.match(style.children, /\.lc-recom::before\s*\{[^}]*backdrop-filter:\s*blur\(18px\)/)
  assert.doesNotMatch(style.children, /::after|mask:|font-size|广告已屏蔽|Ads blocked|@container|\.lc-pi-grid|flex:\s*1 1 auto/)
  checks++

  console.log(`ok — ${checks} checks`)
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
