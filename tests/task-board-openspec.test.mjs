import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, mkdir, writeFile, readFile, rename, symlink, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBoard, createCatalog } from '../plugins/task-board/index.js'
import { progress, discover } from '../plugins/task-board/openspec.js'

const draft = { workspaceId: 'a', title: 'Import', changeId: 'add-import', goal: 'Support CSV' }
const settings = { sessionIds: ['dev', 'review'], sharedPrompt: 'Run tests', description: 'Private',
  members: [{ sessionId: 'dev', role: 'Developer', contacts: ['review'], instructions: 'Ask for review' },
    { sessionId: 'review', role: 'Reviewer', contacts: [], instructions: 'Check tests' }] }

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'board-openspec-')))
  t.after(() => rm(root, { force: true, recursive: true }))
  const projects = ['a', 'b'].map(id => ({ id, defaultEnvironmentId: 'env-' + id,
    getSessionHeaders: () => [{ id, agentPreset: 'spec-manager' }] }))
  const roots = new Map(projects.map(item => [item.defaultEnvironmentId, join(root, item.id)]))
  for (const path of roots.values()) await mkdir(path)
  const registry = { archivedSessionIds: [], get: id => projects.find(item => item.id === id), list: () => projects,
    environments: { mainDirectory(id) {
      if (!roots.has(id)) throw new Error('Unknown environment')
      return roots.get(id)
    } } }
  const table = new Map()
  table.put = (id, value) => table.set(id, value)
  const board = createBoard(table)
  const catalog = createCatalog(board, registry)
  const { request } = catalog
  const changes = join(root, 'a', 'openspec', 'changes')
  return { root, roots, table, board, registry, changes, dir: join(changes, draft.changeId), request, catalog,
    context: () => board.context('dev', registry),
    create: extra => request({ action: 'scaffold', task: { ...draft, ...extra } }) }
}

test('changing or losing the default environment never reuses a previous directory', async t => {
  const { root, roots, registry, request, create } = await fixture(t)
  assert.equal((await create()).status, 200)
  const original = roots.get('env-a')
  registry.get('a').path = original
  const replacement = join(root, 'replacement')
  await mkdir(replacement)
  roots.set('env-a', replacement)
  assert.deepEqual((await request()).tasks, [])
  assert.equal((await create({ changeId: 'second' })).status, 200)
  roots.delete('env-a')
  const { projects, tasks } = await request()
  assert.deepEqual(projects.filter(p => p.error).map(p => p.workspaceId), ['a'])
  assert.deepEqual(tasks, [])
  assert.deepEqual((await readdir(join(original, 'openspec', 'changes'))).sort(), ['add-import', 'archive'])
  assert.deepEqual((await readdir(join(replacement, 'openspec', 'changes'))).sort(), ['archive', 'second'])
})

test('manager refresh retires missing changes without clearing other workspaces', async t => {
  const { catalog, board, create, dir, request } = await fixture(t)
  for (const workspaceId of ['a', 'b']) {
    const { tasks } = await create({ workspaceId })
    const change = tasks.find(task => task.workspaceId === workspaceId)
    assert.equal((await request({ action: 'manage', task: { ...change, managerId: workspaceId } })).status, 200)
  }
  assert.equal(board.sessionMeta().length, 2)
  await rm(dir, { recursive: true })
  await catalog.refreshWorkspaces(new Set(['a']))
  assert.deepEqual(board.sessionMeta().map(link => link.workspaceId), ['b'])
})

test('external changes refresh independently by workspace, including checklists and plain text specs', async t => {
  const { root, dir, table, request, create } = await fixture(t)
  assert.deepEqual((await request()).tasks, [])
  assert.deepEqual(await readdir(join(root, 'a')), [])
  await mkdir(join(dir, 'specs', 'upload'), { recursive: true })
  await writeFile(join(dir, 'specs', 'upload', 'spec.md'), '<example>')
  await writeFile(join(dir, 'proposal.md'), '# Change: Import\n\n## Why\n\nRead CSV')
  await writeFile(join(dir, 'tasks.md'), '\uFEFF- [X] First\r\n  * [ ] Second')
  await create({ workspaceId: 'b' })
  const { tasks: [a, b] } = await request()
  assert.equal(a.title, 'Import')
  assert.equal(a.summary, 'Read CSV')
  assert.equal(a.changeId, b.changeId)
  assert.notEqual(a.id, b.id)
  assert.deepEqual(a.progress, { done: 1, total: 2 })
  assert.deepEqual(a.artifacts, { proposal: true, design: false, tasks: true, specs: 1 })
  assert.deepEqual(b.artifacts, { proposal: true, design: false, tasks: false, specs: 0 })
  assert.deepEqual(b.progress, { done: 0, total: 0 })
  assert.equal(table.size, 0)
  const { files } = await request({ action: 'documents', ...draft })
  assert.deepEqual(files.at(-1), { name: 'specs/upload/spec.md', text: '<example>' })
  await writeFile(join(dir, 'tasks.md'), '- [x] First\n- [x] Second')
  const [updated] = (await request()).tasks
  assert.deepEqual(updated.progress, { done: 2, total: 2 })
  const workspace = { path: join(root, 'a') }
  const light = await discover(workspace, { includeArtifacts: false })
  assert.equal(light.active[0].artifacts, undefined)
  assert.deepEqual(light.active[0].progress, updated.progress)
  await writeFile(join(dir, 'design.md'), '# Design')
  await mkdir(join(dir, 'specs', 'nested', 'feature'), { recursive: true })
  await writeFile(join(dir, 'specs', 'nested', 'feature', 'spec.md'), '# New spec')
  assert.deepEqual((await discover(workspace)).active[0].artifacts,
    { proposal: true, design: true, tasks: true, specs: 2 })
  assert.equal(updated.kind, 'change')
  assert.equal(updated.state, undefined)
  assert.deepEqual(progress('1. [x] One\n+ [ ] Two\n- [x](link)'), { done: 1, total: 2 })
})

test('old records bind explicitly, keep collaboration, and never write notes to OpenSpec', async t => {
  const { table, board, request, create, context, dir } = await fixture(t)
  const { id } = await board.write({ action: 'create', task: { workspaceId: 'a', title: 'Old', ...settings } })
  const { tasks: [change, legacy] } = await create()
  assert.equal(legacy.kind, 'legacy')
  assert.equal(change.revision, null)
  assert.equal(table.size, 1)
  const bind = { action: 'bind', task: { ...legacy, changeId: draft.changeId } }
  const { tasks: [bound] } = await request(bind)
  assert.equal(bound.id, id)
  assert.equal(bound.kind, 'change')
  assert.deepEqual(bound.history, settings.members)
  assert.equal(bound.previousPrompt, settings.sharedPrompt)
  assert.equal(bound.description, settings.description)
  assert.equal((await request(bind)).status, 409)
  assert.equal(context(), '')
  assert.doesNotMatch(context(), /Private|Support CSV|Check tests/)
  const saved = await request({ action: 'save', task: { ...bound, description: 'Updated notes' } })
  assert.equal(saved.status, 200)
  assert.equal((await request()).tasks[0].description, 'Updated notes')
  assert.equal((await readFile(join(dir, 'proposal.md'), 'utf8')), '# Import\n\n## Why\n\nSupport CSV\n')
  await rename(dir, join(dir, '..', 'renamed'))
  const { tasks } = await request()
  assert.equal(tasks.find(task => task.id === id).kind, 'missing')
  assert.equal(context(), '')
  assert.equal((await request({ action: 'bind', task: { ...saved.tasks[0], changeId: 'renamed' } })).id, id)
  assert.equal(context(), '')
})

test('serialized first edits reject stale updates and preserve settings across repeated archives', async t => {
  const { create, changes, dir, request, context, table, registry } = await fixture(t)
  const { tasks: [task] } = await create()
  const save = { action: 'save', task: { ...task, ...settings } }
  const [one, two] = await Promise.all([request(save), request(save)])
  assert.equal(one.status, 200)
  assert.equal(two.status, 409)
  assert.equal(table.size, 1)
  for (const day of ['01', '02']) {
    const name = '2026-06-' + day + '-add-import'
    await rename(dir, join(changes, 'archive', name))
    const archived = (await request()).tasks.find(item => item.changeId === name)
    assert.equal(archived.kind, 'archive')
    assert.equal(context(), '')
    assert.equal((await request({ action: 'save', task: archived })).status, 409)
    const docs = await request({ action: 'documents', workspaceId: 'a', archived: true, changeId: name })
    assert.equal(docs.files[0].name, 'proposal.md')
    const { tasks: [fresh] } = await create()
    assert.deepEqual(fresh.sessionIds, [])
    assert.equal(fresh.sharedPrompt, '')
    assert.equal((await request(save)).status, 409)
    if (day === '01') await request({ action: 'save', task: { ...fresh, ...settings, sharedPrompt: 'Second' } })
  }
  const reopened = createCatalog(createBoard(table), registry)
  const { tasks } = await reopened.request()
  assert.deepEqual(tasks.map(task => task.sharedPrompt), ['', 'Second', 'Run tests'])
})

test('archive links survive restart and each Manager reads its own checklist after repeated slug reuse', async t => {
  const { create, changes, dir, request, table, registry } = await fixture(t)
  const ids = ['one', 'two']
  registry.get('a').getSessionHeaders = () => ids.map(id => ({ id, agentPreset: 'spec-manager' }))
  const names = ['2026-06-01-add-import', '2026-06-02-add-import']
  for (const [i, managerId] of ids.entries()) {
    const task = (await create()).tasks.find(task => task.kind === 'change')
    await writeFile(join(dir, 'tasks.md'), '- [x] ' + managerId + (i ? '\n- [ ] Pending' : ''))
    assert.equal((await request({ action: 'manage', task: { ...task, managerId } })).status, 200)
    await rename(dir, join(changes, 'archive', names[i]))
  }
  await create()
  await writeFile(join(dir, 'tasks.md'), '- [ ] New change')
  const board = createBoard(table), catalog = createCatalog(board, registry)
  const before = [...table.entries()]
  await catalog.request()
  const watch = ids.map(sessionId => ({ sessionId, workspaceId: 'a' }))
  for (const [i, id] of ids.entries()) {
    const link = board.sessionMeta().find(item => item.sessionId === id)
    assert.equal(link.changeId, draft.changeId)
    assert.equal(link.archiveName, names[i])
    assert.equal(board.context(id, registry), '')
    assert.equal(board.swarmContext(id, registry), undefined)
    const { files } = await catalog.request({ action: 'documents', workspaceId: 'a', changeId: link.archiveName, archived: true })
    assert.ok(files.find(file => file.name === 'tasks.md').text.includes(id))
  }
  const { links, unbound } = await catalog.sessionPanel(watch)
  assert.deepEqual(unbound, [])
  assert.deepEqual(ids.map(id => links.find(link => link.sessionId === id).progress),
    [{ done: 1, total: 1 }, { done: 1, total: 2 }])
  await catalog.refreshWorkspaces(new Set(['b']))
  assert.deepEqual(board.sessionMeta(), links)
  await catalog.refreshWorkspaces(new Set(['a']))
  assert.deepEqual(board.sessionMeta(), links)
  const broken = join(changes, 'archive', names[0], 'tasks.md')
  await rename(broken, broken + '.bak')
  await mkdir(broken)
  const stale = (await catalog.sessionPanel(watch)).links.find(link => link.sessionId === 'one')
  assert.equal(stale.archiveName, names[0])
  assert.equal(stale.stale, true)
  assert.deepEqual(stale.progress, { done: 1, total: 1 })
  await rename(join(changes, 'archive', names[0]), join(changes, 'removed-baseline'))
  assert.ok(!(await catalog.sessionPanel(watch)).links.some(link => link.sessionId === 'two'))
  await catalog.request()
  assert.ok(!board.sessionMeta().some(link => link.sessionId === 'two'))
  assert.deepEqual([...table.entries()], before)
})

test('an archived Change without a checklist keeps its link, and removing the archive hides it', async t => {
  const { board, catalog, create, dir, changes, request } = await fixture(t)
  const { tasks: [task] } = await create()
  await request({ action: 'manage', task: { ...task, managerId: 'a' } })
  const archiveName = '2026-06-01-add-import'
  const archived = join(changes, 'archive', archiveName)
  await rename(dir, archived)
  await catalog.refreshWorkspaces(new Set(['a']))
  const panel = () => catalog.sessionPanel([{ sessionId: 'a', workspaceId: 'a' }])
  const { links: [link] } = await panel()
  assert.equal(link.archiveName, archiveName)
  assert.deepEqual(link.progress, { done: 0, total: 0 })
  await rename(archived, join(changes, 'unrelated'))
  assert.deepEqual(await panel(), { links: [], unbound: [] })
  await request()
  assert.deepEqual(board.sessionMeta(), [])
})

test('creation rejects invalid input, stale workspaces, unsafe roots, traversal and overwrites', async t => {
  const { create, request, root, dir } = await fixture(t)
  for (const changeId of ['archive', 'a/b', '../bad', 'con', 'a\\b', 'a:b', 'x..', '-x']) {
    assert.equal((await create({ changeId })).status, 400)
    assert.equal((await request({ action: 'documents', workspaceId: 'a', changeId })).status, 400)
  }
  assert.equal((await create({ workspaceId: 'unknown' })).status, 400)
  assert.equal((await create({ members: settings.members })).status, 400)
  assert.deepEqual(await readdir(join(root, 'a')), [])
  const { tasks: [first] } = await create()
  assert.equal((await create({ goal: 'overwrite' })).error, 'duplicate')
  assert.equal((await request({ action: 'delete', task: first })).status, 400)
  assert.match(await readFile(join(dir, 'proposal.md'), 'utf8'), /Support CSV/)
  await writeFile(join(dir, 'tasks.md'), 'x'.repeat(512 * 1024 + 1))
  assert.deepEqual((await request()).projects[0].warnings, [draft.changeId])
  assert.equal((await request({ action: 'documents', ...draft })).error, 'oversize')
})

test('a directory link cannot redirect OpenSpec discovery or creation', async t => {
  const { create, root, request } = await fixture(t)
  try {
    await symlink(join(root, 'a'), join(root, 'b', 'openspec'), 'junction')
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Directory links disabled by this environment')
    throw error
  }
  assert.equal((await create({ workspaceId: 'b' })).error, 'unsafe')
  assert.equal((await request()).projects[1].error, true)
  assert.deepEqual(await readdir(join(root, 'a')), [])
})

test('cold legacy links remain historical after binding, saving and reopening with incomplete headers', async t => {
  const { table, registry, create } = await fixture(t)
  await create()
  const old = { ...settings, id: 'saved', revision: 'old', updatedAt: 42, workspaceId: 'a',
    changeId: draft.changeId, title: 'Import', sharedPrompt: 'Send to former Planner' }
  table.set(old.id, old)
  const fresh = createBoard(table)
  const { request } = createCatalog(fresh, registry)
  const { tasks: [view] } = await request()
  assert.deepEqual(view.history, settings.members)
  assert.equal(view.previousPrompt, old.sharedPrompt)
  assert.equal(view.sharedPrompt, '')
  assert.deepEqual(view.sessionIds, [])
  assert.deepEqual(fresh.sessionMeta(), [])
  assert.equal(table.get(old.id), old)
  const { tasks: [bound] } = await request({ action: 'manage', task: { ...view, managerId: 'a' } })
  assert.equal((await request({ action: 'save', task: { ...bound, history: [], managerId: 'dev',
    previousPrompt: '', sharedPrompt: 'Review progress' } })).status, 200)
  const ws = registry.get('a')
  const headers = ws.getSessionHeaders
  ws.getSessionHeaders = () => []
  const restored = createBoard(table)
  const { tasks: [current] } = await createCatalog(restored, registry).request()
  assert.equal(restored.context('a', registry), '')
  ws.getSessionHeaders = headers
  assert.deepEqual(current.history, settings.members)
  assert.equal(current.previousPrompt, old.sharedPrompt)
  assert.deepEqual(current.sessionIds, ['a'])
  assert.deepEqual(restored.sessionMeta().map(s => s.sessionId), ['a'])
  assert.match(restored.context('a', registry), /Review progress/)
  assert.doesNotMatch(restored.context('a', registry), /former Planner|Ask for review|Private/)
  assert.equal(restored.context('dev', registry), '')
  assert.equal(restored.swarmContext('review', registry), undefined)
})
