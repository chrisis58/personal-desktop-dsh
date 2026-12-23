#!/usr/bin/env node
/**
 * Build a format-1 DSH plugin market index from plugins.json and npm registry metadata,
 * then validate it with the same parser the running DSH install uses.
 *
 * Run build.ps1 with -Check for offline validation or without it to refresh npm versions.
 */
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const catalog = join(here, '..', '..', 'catalog')
const outputPath = join(catalog, 'plugin-index.json')
const config = JSON.parse(await readFile(join(catalog, 'plugins.json'), 'utf8'))
const check = process.argv.includes('--check')
const installDir = process.env.DSH_INSTALL_DIR
if (!installDir) throw new Error('Use tools/plugin-index/build.ps1 to load the DSH parser')
const parserPath = join(installDir, '..', 'dsh-plugin-market-index', 'lib', 'index.js')
const { parseMarketIndex } = await import(pathToFileURL(parserPath).href)
const indexUrl = 'https://raw.githubusercontent.com/chrisis58/personal-desktop-dsh/main/catalog/plugin-index.json'
const keepVersions = Number(process.env.INDEX_VERSIONS ?? 3)

const compareSemver = (left, right) => {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index]
  }
  return 0
}

const fetchPackument = async (name) => {
  const response = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`, {
    headers: { accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`${name}: registry answered HTTP ${response.status}`)
  return response.json()
}

const normalizeRepository = (raw) => {
  if (raw === undefined || raw === null) return undefined
  const url = typeof raw === 'string' ? raw : raw.url
  if (typeof url !== 'string') return undefined
  const normalized = url.replace(/^git\+/u, '').replace(/^git:\/\//u, 'https://').replace(/\.git$/u, '')
  if (!/^https?:\/\//u.test(normalized)) return undefined
  const directory = typeof raw === 'object' ? raw.directory : undefined
  return { url: normalized, ...(typeof directory === 'string' && directory !== '' ? { directory } : {}) }
}

async function buildPlugin(entry) {
  const packument = await fetchPackument(entry.name)
  const stable = Object.keys(packument.versions)
    .filter(version => /^\d+\.\d+\.\d+$/u.test(version))
    .sort(compareSemver)
    .reverse()
    .slice(0, entry.versions ?? keepVersions)
  if (stable.length === 0) throw new Error(`${entry.name}: no stable version published`)

  const latest = packument.versions[stable[0]]
  const plugin = {
    name: entry.name,
    ...(entry.title === undefined ? {} : { title: entry.title }),
    ...(entry.description === undefined ? {} : { description: entry.description }),
    ...(entry.author === undefined ? {} : { author: entry.author }),
    metadata: {
      category: entry.category,
      keywords: entry.keywords ?? [],
    },
    versions: stable.map((version) => {
      const manifest = packument.versions[version]
      const published = Date.parse(packument.time[version])
      if (!Number.isFinite(published)) throw new Error(`${entry.name}@${version}: no publish time`)
      const dshRange = manifest.engines?.dsh
      return {
        version,
        publishTimestamp: Math.floor(published / 1000),
        source: { type: 'npm' },
        ...(typeof dshRange === 'string' && dshRange !== '' ? { engines: { dsh: dshRange } } : {}),
      }
    }),
  }
  const repository = normalizeRepository(latest.repository ?? packument.repository)
  if (repository !== undefined) plugin.repository = repository
  if (typeof latest.homepage === 'string' && URL.canParse(latest.homepage)) plugin.homepage = latest.homepage
  return plugin
}

const plugins = []
if (!check) {
  for (const entry of config.plugins) plugins.push(await buildPlugin(entry))
}

const document = {
  format: 1,
  title: config.index.title,
  ...(config.index.description === undefined ? {} : { description: config.index.description }),
  metadata: { categories: config.metadata.categories },
  plugins,
}

if (check) {
  const saved = JSON.parse(await readFile(outputPath, 'utf8'))
  parseMarketIndex(saved, indexUrl)
  const { plugins: snapshot, ...header } = saved
  const { plugins: unused, ...expected } = document
  if (!isDeepStrictEqual(header, expected) || snapshot.length !== config.plugins.length) {
    throw new Error('Catalog header or entry count differs from plugins.json')
  }
  for (const [i, entry] of config.plugins.entries()) {
    const item = snapshot[i]
    if (item.name !== entry.name || item.metadata.category !== entry.category ||
        !isDeepStrictEqual(item.metadata.keywords, entry.keywords ?? []) ||
        !['title', 'description', 'author'].every(key => isDeepStrictEqual(item[key], entry[key])) ||
        item.versions.some(v => v.source.type !== 'npm')) {
      throw new Error('Catalog entry differs from plugins.json: ' + entry.name)
    }
  }
  plugins.push(...snapshot)
} else {
  parseMarketIndex(document, indexUrl)
  const tmp = outputPath + '.' + process.pid + '.tmp'
  try {
    await writeFile(tmp, JSON.stringify(document, null, 2) + '\n')
    await rename(tmp, outputPath)
  } finally {
    await rm(tmp, { force: true })
  }
}
console.log('Validated %d plugins, %d versions', plugins.length,
  plugins.reduce((total, plugin) => total + plugin.versions.length, 0))
