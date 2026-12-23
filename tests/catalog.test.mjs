import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))

test('local bundles are private, self-contained packages', async () => {
  const dirs = await readdir(new URL('plugins/', root), { withFileTypes: true })
  for (const dir of dirs.filter(entry => entry.isDirectory())) {
    const folder = 'plugins/' + dir.name + '/'
    const pkg = await json(folder + 'package.json')
    assert.equal(pkg.name, '@local/' + dir.name)
    assert.equal(pkg.private, true, pkg.name)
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

test('Discover icons are distinct, self-contained SVGs within the DSH size limit', async () => {
  const { plugins } = await json('catalog/plugin-index.json')
  const seen = new Set()
  for (const { name, icon } of plugins) {
    assert.match(icon, /^data:image\/svg\+xml;base64,[a-zA-Z0-9+/]+=*$/, name)
    const bytes = Buffer.from(icon.split(',')[1], 'base64')
    assert.ok(bytes.length <= 32 * 1024, name)
    const svg = bytes.toString('utf8')
    assert.match(svg, /^<svg\b[^>]*\bviewBox="[^"]+"[^>]*>[\s\S]*<\/svg>$/, name)
    assert.doesNotMatch(svg, /<(?:script|foreignObject|image)\b|\bhref\s*=\s*["'](?!#)|url\((?!#)/i, name)
    assert.ok(!seen.has(svg), 'Duplicate icon for ' + name)
    seen.add(svg)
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
