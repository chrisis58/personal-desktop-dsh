import { lstat, mkdir, open, readdir, realpath, writeFile } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'

// Roots come only from DSH's registry. Never take a project path from the client.
export function changeName(name) {
  return typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}$/.test(name)
    && !/[.]$/.test(name) && !/^(?:archive|con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(name)
}

function fail(code) {
  throw Object.assign(new Error(code), { boardCode: code })
}

async function stat(path) {
  try { return await lstat(path) } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function directory(parent, name, create = false) {
  const path = join(parent, name)
  let info = await stat(path)
  if (!info && create) {
    try { await mkdir(path) } catch (error) { if (error.code !== 'EEXIST') throw error }
    info = await lstat(path)
  }
  if (!info) return
  if (!info.isDirectory() || info.isSymbolicLink() || await realpath(path) !== path) fail('unsafe')
  return path
}

async function changeRoot(workspace, create = false) {
  if (!workspace?.path || !isAbsolute(workspace.path)) fail('unavailable')
  const root = await realpath(workspace.path)
  if (root !== resolve(workspace.path)) fail('unsafe')
  const spec = await directory(root, 'openspec', create)
  if (!spec) return
  const changes = await directory(spec, 'changes', create)
  if (create) {
    await directory(spec, 'specs', true)
    await directory(changes, 'archive', true)
  }
  return changes
}

async function read(dir, file) {
  const path = join(dir, file)
  const info = await stat(path)
  if (!info) return
  if (!info.isFile() || info.isSymbolicLink() || info.nlink > 1) fail('unsafe')
  if (info.size > 512 * 1024) fail('oversize')
  const handle = await open(path, 'r')
  try {
    const actual = await handle.stat()
    if (!actual.isFile() || actual.dev !== info.dev || actual.ino !== info.ino) fail('unsafe')
    return (await handle.readFile('utf8')).replace(/^\uFEFF/, '')
  } finally { await handle.close() }
}

export function progress(text = '') {
  let done = 0, total = 0
  for (const line of text.split(/\r?\n/)) {
    const item = /^\s*(?:[-*+]|\d{1,9}[.)])\s*\[\s*([^\]\s]?)\s*\](?![([])/.exec(line)
    if (!item) continue
    total++
    if (/^x$/i.test(item[1])) done++
  }
  return { done, total }
}

async function summary(root, name) {
  const dir = await directory(root, name)
  if (!dir) return
  const proposal = await read(dir, 'proposal.md')
  const tasks = await read(dir, 'tasks.md')
  if (proposal === undefined && tasks === undefined && !(await stat(join(dir, '.openspec.yaml')))
    && !(await stat(join(dir, 'design.md'))) && !(await stat(join(dir, 'specs')))) return
  const title = proposal?.match(/^#[ \t]+(.+)$/m)?.[1].trim().replace(/^Change:\s*/i, '') || name
  const intro = proposal?.split(/\r?\n/).find(line => line.trim() && !/^\s*(?:#|<!--|---)/.test(line))
  return { title: title.slice(0, 160), summary: intro?.trim().slice(0, 240) || '', progress: progress(tasks) }
}

export async function discover(workspace) {
  const root = await changeRoot(workspace)
  const result = { active: [], archives: [], initialized: !!root, warnings: [] }
  if (!root) return result
  const archive = await directory(root, 'archive')
  if (archive) {
    for (const entry of await readdir(archive, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.isSymbolicLink() && changeName(entry.name)) result.archives.push(entry.name)
    }
    result.archives.sort().reverse()
  }
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!changeName(entry.name)) continue
    if (entry.isSymbolicLink()) { result.warnings.push(entry.name); continue }
    if (!entry.isDirectory()) continue
    try {
      const data = await summary(root, entry.name)
      if (data) result.active.push({ changeId: entry.name, ...data })
    } catch {
      result.warnings.push(entry.name)
    }
  }
  return result
}

// Load the full text only when the user opens a document. No Markdown HTML is executed.
export async function documents(workspace, changeId, archived) {
  if (!changeName(changeId)) fail('invalidChange')
  const root = await changeRoot(workspace)
  const parent = root && (archived ? await directory(root, 'archive') : root)
  const dir = parent && await directory(parent, changeId)
  if (!dir) fail('unavailable')
  const files = []
  let size = 0, visited = 0
  async function append(folder, name, prefix = '') {
    const text = await read(folder, name)
    if (text === undefined) return
    size += text.length
    if (size > 2 * 1024 * 1024) fail('oversize')
    files.push({ name: prefix + name, text })
  }
  async function specs(folder, prefix, depth) {
    if (!folder) return
    if (++visited > 128 || depth > 12) fail('oversize')
    await append(folder, 'spec.md', prefix)
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.isSymbolicLink() && !entry.name.startsWith('.')) {
        await specs(await directory(folder, entry.name), prefix + entry.name + '/', depth + 1)
      }
    }
  }
  for (const file of ['tasks.md', 'proposal.md', 'design.md']) await append(dir, file)
  await specs(await directory(dir, 'specs'), 'specs/', 0)
  return files
}

// Explicit user action only. Never update a proposal or archive on the user's behalf.
export async function scaffold(workspace, { changeId, title, goal }) {
  if (!changeName(changeId) || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(changeId)
    || typeof title !== 'string' || !title.trim() || title.length > 160 || /[\r\n]/.test(title)
    || typeof goal !== 'string' || goal.length > 8000) fail('invalidChange')
  const root = await changeRoot(workspace, true)
  const path = join(root, changeId)
  try { await mkdir(path) } catch (error) {
    if (error.code === 'EEXIST') fail('duplicate')
    throw error
  }
  const folder = await directory(root, changeId)
  const date = new Date().toISOString().slice(0, 10)
  await writeFile(join(folder, '.openspec.yaml'), 'schema: spec-driven\ncreated: ' + date + '\n', { flag: 'wx' })
  await writeFile(join(folder, 'proposal.md'), '# ' + title.trim() + '\n\n## Why\n\n' + goal.trim() + '\n', { flag: 'wx' })
}
