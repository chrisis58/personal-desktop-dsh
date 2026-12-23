import { createHash } from 'node:crypto'
import nodeFs from 'node:fs'
import { createRequire } from 'node:module'
import { release } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { micaPatches } from './mica-patch-data.js'

// The desktop Host is Electron in Node mode. The regular fs treats app.asar as a directory.
const fs = process.versions.electron ? createRequire(import.meta.url)('original-fs') : nodeFs
const { constants, createReadStream } = fs
const { copyFile, link, lstat, mkdtemp, open, realpath, rename, rm } = fs.promises

const result = (status, patch) => ({ status, supportedVersion: patch?.version })
const releaseOf = status => micaPatches.find(patch => patch.version === status.supportedVersion)
const digest = (data) => createHash('sha256').update(data).digest('hex')
const pendingPath = (archive, patch) => `${archive}.sidebar-compact-${patch.version}.pending`
const backupPath = (archive, patch) => `${archive}.sidebar-compact-${patch.version}.bak`
const isLocked = (error) => ['EACCES', 'EPERM', 'EBUSY'].includes(error.code)

export function desktopExecutableArchive() {
  if (process.platform !== 'win32' || Number(release().split('.')[2]) < 22621 || !process.versions.electron ||
      process.env.ELECTRON_RUN_AS_NODE !== '1' || basename(process.execPath).toLowerCase() !== 'deepseek harness.exe') return null
  return join(dirname(process.execPath), 'resources', 'app.asar')
}

export function desktopHostArchive() {
  const path = desktopExecutableArchive()
  if (!path) return null
  const host = join(path, 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'index.js')
  if (typeof process.argv[1] !== 'string' || resolve(process.argv[1]).toLowerCase() !== host.toLowerCase()) return null
  return path
}

async function fileDigest(path) {
  const hash = createHash('sha256')
  for await (const part of createReadStream(path)) hash.update(part)
  return hash.digest('hex')
}

async function inspectArchive(archive, releases = micaPatches) {
  if (!archive) return result('unavailable')
  try {
    const file = await lstat(archive)
    const candidates = releases.filter(patch => file.size === patch.originalSize || file.size === patch.patchedSize)
    if (!file.isFile() || !candidates.length) return result('unsupported')
    const hash = await fileDigest(archive)
    for (const patch of candidates) {
      if (hash === patch.originalArchiveHash) return result('ready', patch)
      if (hash === patch.patchedArchiveHash) return result('installed', patch)
    }
    return result('unsupported')
  } catch (error) {
    if (error.code === 'ENOENT') return result('unavailable')
    return result('error')
  }
}

export async function inspectMica(archive) {
  const current = await inspectArchive(archive)
  if (current.status !== 'ready') return current
  const patch = releaseOf(current)
  if ((await inspectArchive(pendingPath(archive, patch), [patch])).status === 'installed') return result('pending', patch)
  return current
}

async function readAt(handle, length, offset) {
  const data = Buffer.alloc(length)
  const { bytesRead } = await handle.read(data, 0, length, offset)
  if (bytesRead !== length) throw new Error('Incomplete archive read')
  return data
}

async function writeAt(handle, data, offset) {
  const { bytesWritten } = await handle.write(data, 0, data.length, offset)
  if (bytesWritten !== data.length) throw new Error('Incomplete archive write')
}

async function patchCopy(path, micaPatch) {
  const file = await open(path, 'r+')
  try {
    const prefix = await readAt(file, 16, 0)
    const headerLength = prefix.readUInt32LE(4)
    const indexLength = prefix.readUInt32LE(12)
    if (prefix.readUInt32LE(0) !== 4 || prefix.readUInt32LE(8) + 4 !== headerLength || indexLength > headerLength - 8) {
      throw new Error('Unexpected archive header')
    }
    const dataStart = 8 + headerLength
    let indexText = (await readAt(file, indexLength, 16)).toString('utf8')
    const index = JSON.parse(indexText)
    let appendAt = micaPatch.originalSize

    for (const [name, patch] of Object.entries(micaPatch.entries)) {
      const entry = index.files.lib.files[name]
      const original = await readAt(file, entry.size, dataStart + Number(entry.offset))
      if (digest(original) !== patch.originalHash) throw new Error(`Unexpected contents of ${name}`)

      const parts = []
      let cursor = 0
      for (const { start, end, text } of patch.edits) {
        parts.push(original.subarray(cursor, start), Buffer.from(text))
        cursor = end
      }
      parts.push(original.subarray(cursor))
      const updated = Buffer.concat(parts)
      if (digest(updated) !== patch.patchedHash) throw new Error(`Patch verification failed for ${name}`)

      const blockSize = entry.integrity.blockSize
      const blocks = []
      for (let i = 0; i < updated.length; i += blockSize) blocks.push(digest(updated.subarray(i, i + blockSize)))
      const replacement = {
        ...entry,
        size: updated.length,
        offset: String(appendAt - dataStart),
        integrity: { ...entry.integrity, hash: patch.patchedHash, blocks },
      }
      const originalEntry = JSON.stringify(entry)
      const indexOffset = indexText.indexOf(originalEntry)
      if (indexOffset < 0 || indexOffset !== indexText.lastIndexOf(originalEntry)) throw new Error(`Ambiguous archive entry ${name}`)
      indexText = indexText.slice(0, indexOffset) + JSON.stringify(replacement) + indexText.slice(indexOffset + originalEntry.length)
      await writeAt(file, updated, appendAt)
      appendAt += updated.length
    }

    const updatedIndex = Buffer.from(indexText)
    if (updatedIndex.length !== indexLength || appendAt !== micaPatch.patchedSize) throw new Error('Unexpected archive layout after patch')
    await writeAt(file, updatedIndex, 16)
    await file.sync()
  } finally {
    await file.close()
  }
}

async function publish(source, destination, expectedHash) {
  try {
    await link(source, destination)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const file = await lstat(destination)
  if (!file.isFile() || await fileDigest(destination) !== expectedHash) throw new Error('An existing file does not match this release')
}

function sameFile(first, second) {
  return second.isFile() && first.size === second.size && first.ino === second.ino && first.mtimeMs === second.mtimeMs
}

export async function commitMica(archive, waitMs = 0) {
  const currentFile = await lstat(archive)
  const current = await inspectArchive(archive)
  if (current.status === 'installed') return current
  if (current.status !== 'ready') return result('changed')

  const patch = releaseOf(current)
  const candidate = pendingPath(archive, patch)
  const candidateFile = await lstat(candidate)
  const backup = backupPath(archive, patch)
  const backupFile = await lstat(backup)
  if ((await inspectArchive(candidate, [patch])).status !== 'installed') return result('error', patch)
  if ((await inspectArchive(backup, [patch])).status !== 'ready') return result('error', patch)
  const deadline = Date.now() + waitMs
  do {
    if (!sameFile(currentFile, await lstat(archive)) || !sameFile(candidateFile, await lstat(candidate)) ||
        !sameFile(backupFile, await lstat(backup))) return result('changed', patch)
    try {
      // The old payload stays in place for readers still holding the previous index.
      await rename(candidate, archive)
      return result('installed', patch)
    } catch (error) {
      if (!isLocked(error)) throw error
      if (Date.now() >= deadline) break
      await delay(250)
    }
  } while (Date.now() < deadline)
  return result('pending', patch)
}

export async function applyMica(archive) {
  const current = await inspectMica(archive)
  if (current.status !== 'ready' && current.status !== 'pending') return current
  const micaPatch = releaseOf(current)
  let staging
  try {
    const destination = await realpath(archive)
    if (current.status === 'pending') return await commitMica(destination)
    staging = await mkdtemp(join(dirname(destination), '.sidebar-compact-mica-'))
    const original = join(staging, 'stock.asar')
    const candidate = join(staging, 'patched.asar')
    await copyFile(destination, original, constants.COPYFILE_EXCL)
    if (await fileDigest(original) !== micaPatch.originalArchiveHash) return result('changed')
    await copyFile(original, candidate, constants.COPYFILE_EXCL)
    await patchCopy(candidate, micaPatch)
    if (await fileDigest(candidate) !== micaPatch.patchedArchiveHash) throw new Error('The patched archive did not match the verified build')
    await publish(original, backupPath(destination, micaPatch), micaPatch.originalArchiveHash)
    await publish(candidate, pendingPath(destination, micaPatch), micaPatch.patchedArchiveHash)
    return await commitMica(destination)
  } catch (error) {
    if (isLocked(error)) return result('locked')
    return result('error')
  } finally {
    if (staging) await rm(staging, { recursive: true, force: true }).catch(() => {})
  }
}
