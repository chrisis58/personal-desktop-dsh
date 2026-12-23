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

test('the Discover index contains only the curated third-party npm packages', async () => {
  const config = await json('catalog/plugins.json')
  const index = await json('catalog/plugin-index.json')
  assert.equal(index.format, 1)
  assert.deepEqual(index.title, config.index.title)
  assert.deepEqual(index.description, config.index.description)
  assert.deepEqual(index.metadata, config.metadata)
  assert.deepEqual(index.plugins.map(p => p.name), config.plugins.map(p => p.name))
  assert.equal(new Set(index.plugins.map(p => p.name)).size, config.plugins.length)
  for (const [i, plugin] of index.plugins.entries()) {
    const entry = config.plugins[i]
    assert.ok(!plugin.name.startsWith('@local/'))
    assert.ok(Object.hasOwn(config.metadata.categories, entry.category))
    assert.equal(plugin.metadata.category, entry.category)
    assert.deepEqual(plugin.title, entry.title)
    assert.deepEqual(plugin.description, entry.description)
    assert.ok(plugin.versions.length)
    for (const release of plugin.versions) {
      assert.deepEqual(release.source, { type: 'npm' })
      assert.match(release.version, /^\d+\.\d+\.\d+$/)
    }
  }
})
