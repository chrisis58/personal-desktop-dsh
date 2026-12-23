import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'

const types = new Map([
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'], ['.webp', 'image/webp'],
])
const limit = 32 * 1024

// Match DSH's package-root lookup. Never resolve a manifest path against the host.
export function iconFile(manifest) {
  const file = manifest.icon ?? manifest.exports?.['./icon']
  if (typeof file !== 'string') return null
  const relative = file.replace(/^\.\//, '')
  if (!types.has(extname(relative).toLowerCase())) return null
  if (!relative.split('/').every(part => /^[a-zA-Z0-9_-][a-zA-Z0-9_. -]*$/.test(part))) return null
  return relative
}

export function imageUrl(file, bytes) {
  const type = types.get(extname(file).toLowerCase())
  if (!type || !bytes.length || bytes.length > limit) return undefined
  if (type === 'image/svg+xml') {
    const svg = bytes.toString('utf8')
    if (!/<svg\b/i.test(svg) || /<(?:script|foreignObject|image)\b|\bhref\s*=\s*["'](?!#)|url\((?!#)/i.test(svg)) return undefined
  }
  return `data:${type};base64,${bytes.toString('base64')}`
}

// Read one regular image from the integrity-checked public release, without
// extracting the archive to disk or running any package code.
export async function npmIcon(manifest) {
  const file = iconFile(manifest)
  if (!file) return
  const url = new URL(manifest.dist.tarball)
  if (url.origin !== 'https://registry.npmjs.org' || url.username || url.password) {
    throw new Error('Unexpected package origin for ' + manifest.name)
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Archive unavailable for ' + manifest.name)
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 32 * 1024 * 1024) return
    chunks.push(chunk)
  }
  const archive = Buffer.concat(chunks)
  if ('sha512-' + createHash('sha512').update(archive).digest('base64') !== manifest.dist.integrity) {
    throw new Error('Unexpected package integrity for ' + manifest.name)
  }
  try {
    const bytes = execFileSync('tar', ['-xOzf', '-', 'package/' + file], {
      input: archive, maxBuffer: limit, timeout: 10000, windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    return imageUrl(file, bytes)
  } catch (error) {
    if (error.code === 'ENOENT') throw error
    console.warn('Cannot read package icon for ' + manifest.name)
  }
}
