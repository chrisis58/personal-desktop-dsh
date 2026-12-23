#!/usr/bin/env node
/**
 * Build a format-1 index from a pinned Git tree and curated npm releases.
 * --check validates offline. --git-only requires existing npm snapshots.
 * --reuse-npm fetches only newly listed packages on ordinary pushes.
 */
import { execFileSync } from 'node:child_process'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const catalog = join(here, '..', '..', 'catalog')
const outputPath = join(catalog, 'plugin-index.json')
const config = JSON.parse(await readFile(join(catalog, 'plugins.json'), 'utf8'))
const check = process.argv.includes('--check')
const gitOnly = process.argv.includes('--git-only')
const reuseNpm = process.argv.includes('--reuse-npm')
const installDir = process.env.DSH_INSTALL_DIR
const { parseMarketIndex, marketInstallTarget } = installDir
  ? await import(pathToFileURL(join(installDir, '..', 'dsh-plugin-market-index', 'lib', 'index.js')).href)
  : await import('@deepseek-ai/dsh-plugin-market-index')
const repositoryUrl = 'https://github.com/chrisis58/personal-desktop-dsh'
const indexUrl = 'https://raw.githubusercontent.com/chrisis58/personal-desktop-dsh/main/catalog/plugin-index.json'
const keepVersions = Number(process.env.INDEX_VERSIONS ?? 3)
if (!Number.isSafeInteger(keepVersions) || keepVersions < 1) throw new Error('Invalid INDEX_VERSIONS')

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
    signal: AbortSignal.timeout(30000),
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

function metadata(entry) {
  return {
    name: entry.name,
    ...(entry.title === undefined ? {} : { title: entry.title }),
    ...(entry.description === undefined ? {} : { description: entry.description }),
    ...(entry.author === undefined ? {} : { author: entry.author }),
    metadata: { category: entry.category, keywords: entry.keywords ?? [] },
  }
}

// Discover reads the index before packages are installed. Inline artwork keeps
// the cards usable offline and avoids sending requests to third-party hosts.
function inlineIcon(svg) {
  return 'data:image/svg+xml;base64,' + Buffer.from(svg.trim().replaceAll('\r\n', '\n')).toString('base64')
}

async function catalogIcon(name) {
  if (!/^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/iu.test(name)) {
    throw new Error('Invalid icon package name: ' + name)
  }
  try {
    return inlineIcon(await readFile(join(here, 'icons', name + '.svg'), 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  // New entries need only name and category, even before artwork is added.
  const words = name.split('/').pop().replace(/^dsh-/iu, '').match(/[a-z0-9]+/giu) ?? []
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2) ?? '?').toUpperCase()
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)
  return inlineIcon(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">
  <rect x="2" y="2" width="32" height="32" rx="8" fill="hsl(${hue},55%,36%)"/>
  <text x="18" y="23.5" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="700" fill="white">${initials}</text>
</svg>`)
}

function git(...args) {
  return execFileSync('git', args, { cwd: join(here, '..', '..'), encoding: 'utf8', windowsHide: true }).trim()
}

function releaseFor(path, saved) {
  const previous = saved?.versions[0]
  const pin = previous?.source.commit
  if (check) return [pin, previous?.publishTimestamp]
  // Preserve a valid published pin when the directory has not changed.
  if (/^[0-9a-f]{40}$/.test(pin) && git('rev-parse', pin + ':' + path) === git('rev-parse', 'HEAD:' + path)) {
    return [pin, git('show', '-s', '--format=%ct', pin)]
  }
  return git('log', '-1', '--format=%H %ct', 'HEAD', '--', path).split(' ')
}

async function gitPlugin(entry, saved) {
  const slug = entry.name.slice('@local/'.length)
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error('Invalid local package: ' + entry.name)
  const path = 'plugins/' + slug
  // Pin each plugin independently. A catalog-only commit must never advance
  // the source revision, or the next build would produce another commit.
  const [commit, timestamp] = releaseFor(path, saved)
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Missing release for ' + path)
  // Use the release tree, never an uncommitted manifest, for the published version.
  const readPackageFile = async file => check
    ? readFile(join(here, '..', '..', path, file), 'utf8')
    : git('show', commit + ':' + path + '/' + file)
  const manifest = JSON.parse(await readPackageFile('package.json'))
  if (manifest.name !== entry.name || manifest.private !== true) throw new Error('Unexpected manifest: ' + path)
  return {
    ...metadata(entry),
    ...(manifest.exports?.['./icon'] === './icon.svg' ? { icon: inlineIcon(await readPackageFile('icon.svg')) } : {}),
    versions: [{
      version: manifest.version,
      publishTimestamp: Number(timestamp),
      source: { type: 'git', url: repositoryUrl, commit, path },
      ...(manifest.engines?.dsh ? { engines: { dsh: manifest.engines.dsh } } : {}),
    }],
    repository: { url: repositoryUrl, directory: path },
  }
}

async function npmPlugin(entry) {
  const packument = await fetchPackument(entry.name)
  const stable = Object.keys(packument.versions)
    .filter(version => /^\d+\.\d+\.\d+$/u.test(version))
    .sort(compareSemver)
    .reverse()
    .slice(0, entry.versions ?? keepVersions)
  if (stable.length === 0) throw new Error(`${entry.name}: no stable version published`)

  const latest = packument.versions[stable[0]]
  const plugin = {
    ...metadata(entry),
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

const saved = JSON.parse(await readFile(outputPath, 'utf8'))
const previous = new Map(saved?.plugins.map(item => [item.name, item]))
const plugins = []
for (const entry of config.plugins) {
  const item = previous.get(entry.name)
  if (entry.name.startsWith('@local/')) {
    plugins.push(await gitPlugin(entry, item))
  } else if (check || gitOnly || (reuseNpm && item)) {
    if (!item || item.versions.some(v => v.source.type !== 'npm')) {
      throw new Error('Missing npm snapshot for ' + entry.name + '. Run a full build.')
    }
    const { versions, repository, homepage } = item
    plugins.push({
      ...metadata(entry), versions,
      ...(repository ? { repository } : {}),
      ...(homepage ? { homepage } : {}),
    })
  } else {
    plugins.push(await npmPlugin(entry))
  }
}

for (const plugin of plugins) {
  plugin.icon ??= await catalogIcon(plugin.name)
}

const document = {
  format: 1,
  title: config.index.title,
  ...(config.index.description === undefined ? {} : { description: config.index.description }),
  metadata: { categories: config.metadata.categories },
  plugins,
}

const parsed = parseMarketIndex(document, indexUrl)
for (const plugin of parsed.plugins) {
  for (const release of plugin.versions) {
    if (release.source.type !== 'git') continue
    const target = marketInstallTarget(plugin.name, release)
    if (target.spec !== `git+${repositoryUrl}.git#${release.source.commit}&path:/${release.source.path}`) {
      throw new Error('Invalid Git install target: ' + plugin.name)
    }
  }
}
if (check) {
  if (!isDeepStrictEqual(saved, document)) throw new Error('Catalog differs from the manifest or package metadata')
} else {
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
