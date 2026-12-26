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

// Share the reader's traversal limits. Polling needs names only, never spec contents.
async function visitSpecs(dir, visit) {
  let visited = 0
  async function walk(folder, prefix, depth) {
    if (!folder) return
    if (++visited > 128 || depth > 12) fail('oversize')
    const entries = await readdir(folder, { withFileTypes: true })
    if (entries.some(e => e.name === 'spec.md')) await visit(folder, prefix)
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.isSymbolicLink() && !entry.name.startsWith('.')) {
        await walk(await directory(folder, entry.name), prefix + entry.name + '/', depth + 1)
      }
    }
  }
  await walk(await directory(dir, 'specs'), 'specs/', 0)
}

async function summary(root, name, includeArtifacts) {
  const dir = await directory(root, name)
  if (!dir) return
  const proposal = await read(dir, 'proposal.md')
  const tasks = await read(dir, 'tasks.md')
  const needsMarker = proposal === undefined && tasks === undefined
  const design = (includeArtifacts || needsMarker) && await stat(join(dir, 'design.md'))
  if (needsMarker && !(await stat(join(dir, '.openspec.yaml'))) && !design && !(await stat(join(dir, 'specs')))) return
  const heading = proposal?.match(/^#[ \t]+(.+)$/m)?.[1].trim().replace(/^Change:\s*/i, '')
  const title = heading && !/^(?:proposal|change proposal|提案|变更提案)$/i.test(heading) ? heading : name
  const intro = proposal?.split(/\r?\n/).find(line => line.trim() && !/^\s*(?:#|<!--|---)/.test(line))
  const result = { title: title.slice(0, 160), summary: intro?.trim().slice(0, 240) || '', progress: progress(tasks) }
  if (!includeArtifacts) return result
  const artifacts = { proposal: proposal !== undefined, design: !!design?.isFile() && design.nlink === 1,
    tasks: tasks !== undefined, specs: 0 }
  try {
    await visitSpecs(dir, async folder => {
      const file = await stat(join(folder, 'spec.md'))
      if (!file?.isFile() || file.nlink !== 1) fail('unsafe')
      artifacts.specs++
    })
  } catch {
    // A broken or unusually large spec tree must not hide an otherwise readable Change.
    artifacts.specs = null
  }
  return { ...result, artifacts }
}

async function archiveNames(archive) {
  if (!archive) return []
  return (await readdir(archive, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && !entry.isSymbolicLink() && changeName(entry.name))
    .map(entry => entry.name).sort().reverse()
}

export const archiveSlug = name => name.replace(/^\d{4}-\d{2}-\d{2}-/, '')

// Newest first. The first archive after the binding belongs to this Manager.
// An empty result means still active. A missing baseline is ambiguous.
export function boundArchive(history, archiveBase) {
  const baseline = archiveBase ? history.indexOf(archiveBase) : history.length
  if (baseline < 0) return null
  return baseline ? history[baseline - 1] : ''
}

async function bindingLocation(workspace, { changeId, archiveBase }) {
  if (!changeName(changeId)) fail('invalidChange')
  const root = await changeRoot(workspace)
  if (!root) return null
  const archive = await directory(root, 'archive')
  const history = (await archiveNames(archive)).filter(name => archiveSlug(name) === changeId)
  const archiveName = boundArchive(history, archiveBase)
  if (archiveName === null) return null
  return { root, archive, archiveName }
}

// Commands resolve one current binding, independently of the panel's cached progress.
export async function inspectBinding(workspace, record, includeArtifacts) {
  const location = await bindingLocation(workspace, record)
  if (!location || location.archiveName) return
  const data = await summary(location.root, record.changeId, includeArtifacts)
  if (data) return { changeId: record.changeId, ...data }
}

// Read only the selected checklist, even after its original slug has been reused.
export async function sessionProgress(workspace, record) {
  const location = await bindingLocation(workspace, record)
  if (!location) return null
  const { root, archive, archiveName } = location
  const { changeId } = record
  const dir = archiveName ? await directory(archive, archiveName) : await directory(root, changeId)
  if (!dir) return null
  try {
    return { archiveName, progress: progress(await read(dir, 'tasks.md')) }
  } catch (error) {
    if (!archiveName) throw error
    return { archiveName, progress: progress(), stale: true }
  }
}

// Only the archive tab requests these. Never traverse historical specs on an agent step.
export async function archiveSummaries(workspace) {
  const root = await changeRoot(workspace)
  const archive = root && await directory(root, 'archive')
  const entries = []
  for (const changeId of await archiveNames(archive)) {
    try {
      const data = await summary(archive, changeId, true)
      if (data) entries.push({ workspaceId: workspace.id, changeId, ...data })
    } catch {
      // The directory entry remains usable even if one document cannot be read.
    }
  }
  return entries
}

export async function discover(workspace, { includeArtifacts = true } = {}) {
  const root = await changeRoot(workspace)
  const result = { active: [], archives: [], initialized: !!root, warnings: [] }
  if (!root) return result
  result.archives = await archiveNames(await directory(root, 'archive'))
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!changeName(entry.name)) continue
    if (entry.isSymbolicLink()) { result.warnings.push(entry.name); continue }
    if (!entry.isDirectory()) continue
    try {
      const data = await summary(root, entry.name, includeArtifacts)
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
  let size = 0
  async function append(folder, name, prefix = '') {
    const text = await read(folder, name)
    if (text === undefined) return
    size += text.length
    if (size > 2 * 1024 * 1024) fail('oversize')
    files.push({ name: prefix + name, text })
  }
  for (const file of ['tasks.md', 'proposal.md', 'design.md']) await append(dir, file)
  await visitSpecs(dir, (folder, prefix) => append(folder, 'spec.md', prefix))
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
