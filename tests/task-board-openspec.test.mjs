import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, mkdir, writeFile, readFile, rename, symlink, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBoard, createCatalog } from '../plugins/task-board/index.js'
import { progress } from '../plugins/task-board/openspec.js'

const draft = { workspaceId: 'a', title: 'Import', changeId: 'add-import', goal: 'Support CSV' }
const settings = { sessionIds: ['dev', 'review'], sharedPrompt: 'Run tests', description: 'Private',
  members: [{ sessionId: 'dev', role: 'Developer', contacts: ['review'], instructions: 'Ask for review' },
    { sessionId: 'review', role: 'Reviewer', contacts: [], instructions: 'Check tests' }] }

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'board-openspec-')))
  t.after(() => rm(root, { force: true, recursive: true }))
  const projects = ['a', 'b'].map(id => ({ id, path: join(root, id),
    getSessionHeaders: () => [{ id: 'dev' }, { id: 'review' }] }))
  for (const item of projects) await mkdir(item.path)
  const registry = { get: id => projects.find(item => item.id === id), list: () => projects }
  const table = new Map()
  table.put = (id, value) => table.set(id, value)
  const board = createBoard(table)
  const catalog = createCatalog(board, registry)
  const { request } = catalog
  const changes = join(root, 'a', 'openspec', 'changes')
  return { root, table, board, registry, changes, dir: join(changes, draft.changeId), request, catalog,
    context: () => board.context('dev', registry),
    create: extra => request({ action: 'scaffold', task: { ...draft, ...extra } }) }
}

test('a Worker inbox refresh retires missing changes without clearing other workspaces', async t => {
  const { catalog, board, create, dir, registry } = await fixture(t)
  await create(settings)
  await create({ ...settings, workspaceId: 'b', members: [{ sessionId: 'dev', role: 'Tester' }] })
  assert.deepEqual(board.assignments('dev', registry).map(item => item.role).sort(), ['Developer', 'Tester'])
  await rm(dir, { recursive: true })
  await catalog.refreshWorkspaces(new Set(['a']))
  assert.deepEqual(board.assignments('dev', registry).map(item => item.role), ['Tester'])
  assert.deepEqual(board.sessionMeta().filter(link => link.sessionId === 'dev').map(link => link.workspaceId), ['b'])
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
  assert.deepEqual(b.progress, { done: 0, total: 0 })
  assert.equal(table.size, 0)
  const { files } = await request({ action: 'documents', ...draft })
  assert.deepEqual(files.at(-1), { name: 'specs/upload/spec.md', text: '<example>' })
  await writeFile(join(dir, 'tasks.md'), '- [x] First\n- [x] Second')
  const [updated] = (await request()).tasks
  assert.deepEqual(updated.progress, { done: 2, total: 2 })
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
  assert.deepEqual(bound.members, settings.members)
  assert.equal(bound.sharedPrompt, settings.sharedPrompt)
  assert.equal(bound.description, settings.description)
  assert.equal((await request(bind)).status, 409)
  assert.match(context(), /"session_id":"review"/)
  assert.match(context(), /"change_id":"add-import"/)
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
  assert.match(context(), /"change_id":"renamed"/)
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
