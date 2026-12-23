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
import { iconFile, imageUrl, npmIcon } from './package-icon.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const catalog = join(here, '..', '..', 'catalog')
const outputPath = join(catalog, 'plugin-index.json')
const config = JSON.parse(await readFile(join(catalog, 'plugins.json'), 'utf8'))
const check = process.argv.includes('--check')
const gitOnly = process.argv.includes('--git-only')
const refreshIcons = process.argv.includes('--refresh-icons')
const reuseNpm = process.argv.includes('--reuse-npm') || refreshIcons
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
    ? readFile(join(here, '..', '..', path, file))
    : execFileSync('git', ['show', commit + ':' + path + '/' + file], {
        cwd: join(here, '..', '..'), windowsHide: true,
      })
  const manifest = JSON.parse(await readPackageFile('package.json'))
  if (manifest.name !== entry.name || manifest.private !== true) throw new Error('Unexpected manifest: ' + path)
  const file = iconFile(manifest)
  const icon = file ? imageUrl(file, await readPackageFile(file)) : undefined
  return {
    ...metadata(entry),
    ...(icon ? { icon } : {}),
    versions: [{
      version: manifest.version,
      publishTimestamp: Number(timestamp),
      source: { type: 'git', url: repositoryUrl, commit, path },
      ...(manifest.engines?.dsh ? { engines: { dsh: manifest.engines.dsh } } : {}),
    }],
    repository: { url: repositoryUrl, directory: path },
  }
}

async function updateArtwork(plugin, manifest) {
  if (manifest?.name !== plugin.name || manifest.version !== plugin.versions[0].version) {
    throw new Error('Missing or mismatched package manifest for ' + plugin.name)
  }
  const icon = await npmIcon(manifest)
  if (icon) plugin.icon = icon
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
  await updateArtwork(plugin, latest)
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
    const plugin = {
      ...metadata(entry), versions,
      ...(repository ? { repository } : {}),
      ...(homepage ? { homepage } : {}),
    }
    if (refreshIcons && !check && !gitOnly) {
      // Refresh artwork without changing the version pins.
      const { versions: releases } = await fetchPackument(entry.name)
      await updateArtwork(plugin, releases[versions[0].version])
    } else if (item.icon) {
      plugin.icon = item.icon
    }
    plugins.push(plugin)
  } else {
    plugins.push(await npmPlugin(entry))
  }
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
