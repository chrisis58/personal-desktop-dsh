import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import { iconFile, imageUrl, npmIcon } from '../tools/plugin-index/package-icon.mjs'

const root = new URL('../', import.meta.url)
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))

test('local bundles are private, self-contained packages', async () => {
  const dirs = await readdir(new URL('plugins/', root), { withFileTypes: true })
  for (const dir of dirs.filter(entry => entry.isDirectory())) {
    const folder = 'plugins/' + dir.name + '/'
    const pkg = await json(folder + 'package.json')
    assert.equal(pkg.name, '@local/' + dir.name)
    assert.equal(pkg.private, true, pkg.name)
    assert.equal(pkg.engines.dsh, '^0.4.0-rc.1', pkg.name)
    const entries = [pkg.dsh.bundle.patch, ...Object.values(pkg.exports)]
    for (const entry of entries) {
      if (entry.includes('*')) {
        for (const lang of ['en', 'zh']) await json(folder + entry.replace('*', lang))
      } else {
        await access(new URL(folder + entry, root))
      }
    }
  }
})

test('icon resolution follows the manifest before the exported resource', async () => {
  const exports = { './icon': './icon.svg' }
  assert.equal(iconFile({ icon: 'assets/icon-180.png', exports }), 'assets/icon-180.png')
  assert.equal(iconFile({ exports }), 'icon.svg')
  assert.equal(iconFile({ icon: './assets/logo.webp' }), 'assets/logo.webp')
  assert.equal(iconFile({ icon: './assets/logo.jpg' }), 'assets/logo.jpg')
  assert.equal(iconFile({ files: ['icon.svg', 'assets/toast-icon.png'] }), null)
  assert.equal(await npmIcon({ name: 'example' }), undefined)
  for (const icon of ['../icon.svg', 'assets/../../icon.png', '/icon.png', 'https://example.org/i.svg', 'icon.js']) {
    assert.equal(iconFile({ icon, exports }), null)
  }
})

test('Discover artwork preserves the source bytes and respects the DSH size limit', async () => {
  assert.equal(imageUrl('icon.png', Buffer.alloc(32769)), undefined)
  assert.equal(imageUrl('icon.svg', Buffer.from('<svg><script/></svg>')), undefined)
  const { plugins } = await json('catalog/plugin-index.json')
  for (const { name, icon, versions } of plugins) {
    if (icon !== undefined) {
      assert.match(icon, /^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/, name)
      assert.ok(Buffer.from(icon.split(',')[1], 'base64').length <= 32768, name)
    }
    const { source } = versions[0]
    if (source.type !== 'git') continue
    const file = iconFile(await json(source.path + '/package.json'))
    const expected = file ? imageUrl(file, await readFile(new URL(source.path + '/' + file, root))) : undefined
    assert.equal(icon, expected, name)
  }
})

test('Discover covers all local packages and the curated npm releases', async () => {
  const config = await json('catalog/plugins.json')
  const index = await json('catalog/plugin-index.json')
  assert.equal(index.format, 1)
  assert.deepEqual(index.title, config.index.title)
  assert.deepEqual(index.description, config.index.description)
  assert.deepEqual(index.metadata, config.metadata)
  assert.deepEqual(index.plugins.map(p => p.name), config.plugins.map(p => p.name))
  assert.equal(new Set(index.plugins.map(p => p.name)).size, config.plugins.length)
  const dirs = await readdir(new URL('plugins/', root), { withFileTypes: true })
  const local = dirs.filter(d => d.isDirectory()).map(d => '@local/' + d.name)
  assert.deepEqual(index.plugins.map(p => p.name).filter(n => n.startsWith('@local/')).sort(), local.sort())
  for (const [i, plugin] of index.plugins.entries()) {
    const entry = config.plugins[i]
    assert.ok(Object.hasOwn(config.metadata.categories, entry.category))
    assert.equal(plugin.metadata.category, entry.category)
    assert.deepEqual(plugin.title, entry.title)
    assert.deepEqual(plugin.description, entry.description)
    assert.ok(plugin.versions.length)
    if (plugin.name.startsWith('@local/')) {
      const path = 'plugins/' + plugin.name.slice('@local/'.length)
      const pkg = await json(path + '/package.json')
      const url = 'https://github.com/chrisis58/personal-desktop-dsh'
      assert.equal(plugin.versions.length, 1)
      assert.equal(plugin.versions[0].version, pkg.version)
      assert.deepEqual(plugin.versions[0].engines, pkg.engines)
      const { commit } = plugin.versions[0].source
      assert.match(commit, /^[a-f0-9]{40}$/)
      assert.deepEqual(plugin.versions[0].source, { type: 'git', url, commit, path })
      assert.deepEqual(plugin.repository, { url, directory: path })
      continue
    }
    for (const release of plugin.versions) {
      assert.deepEqual(release.source, { type: 'npm' })
      assert.match(release.version, /^\d+\.\d+\.\d+$/)
    }
  }
})
