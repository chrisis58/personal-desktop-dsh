import { randomUUID } from 'node:crypto'

export const inject = ['connection', 'storageDomain']

function validId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[\x00-\x1f]/.test(value)
}

// Same validation for writes and cold reads. Never replace an unreadable table
// with an empty one. The runtime's domain table contract calls valueSchema.parse.
function parseTask(value) {
  if (!validId(value?.id) || !validId(value.revision) || !validId(value.workspaceId)
    || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 160
    || typeof value.description !== 'string' || value.description.length > 8000
    || !Array.isArray(value.sessionIds) || value.sessionIds.length > 500
    || !value.sessionIds.every(validId) || !Number.isSafeInteger(value.updatedAt)) {
    throw new TypeError('Invalid task')
  }
  const { id, revision, workspaceId, title, description, sessionIds, updatedAt } = value
  return { id, revision, workspaceId, title: title.trim(), description,
    sessionIds: [...new Set(sessionIds)], updatedAt }
}

const spec = {
  name: 'local_task_board', version: 1,
  tables: { tasks: { valueSchema: { parse: parseTask } } },
}

export function createBoard(table) {
  const list = () => Array.from(table.entries(), ([, value]) => value).sort((a, b) => b.updatedAt - a.updatedAt)
  // Serialize comparison and durable commit together, including across windows.
  let tail = Promise.resolve()
  async function update(input) {
    const { action, task } = input ?? {}
    if (!['create', 'save', 'delete'].includes(action) || !task) return { status: 400 }
    const creating = action === 'create'
    if (!creating) {
      const current = table.get(task.id)
      if (!current || current.revision !== task.revision) return { status: 409 }
      if (action === 'delete') {
        await table.delete(task.id)
        return { status: 200, tasks: list() }
      }
      if (task.workspaceId !== current.workspaceId) return { status: 400 }
    }
    let next
    try {
      next = parseTask({ ...task, id: creating ? randomUUID() : task.id,
        revision: randomUUID(), updatedAt: Date.now() })
    } catch {
      return { status: 400 }
    }
    await table.put(next.id, next)
    return { status: 200, tasks: list(), id: next.id }
  }
  return {
    list,
    write(input) {
      const result = tail.then(() => update(input))
      tail = result.catch(() => {})
      return result
    },
    drain: () => tail,
  }
}

export function apply(ctx) {
  let opening
  const getBoard = () => opening ??= ctx.storageDomain.open(spec).then(domain =>
    ({ domain, board: createBoard(domain.table('tasks')) })).catch(error => {
    opening = undefined
    throw error
  })
  let closed = false
  ctx.effect(() => async () => {
    closed = true
    if (!opening) return
    const { board, domain } = await opening
    await board.drain()
    await domain.close()
  })
  // Connection exact routes require the Host owner.
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/local-task-board/tasks', methods: ['GET', 'POST'], requestBody: 'buffered',
    async fetch(request) {
      if (request.headers.get('x-task-board') !== '1') return new Response(null, { status: 403 })
      const input = request.method === 'POST' ? await request.json().catch(() => null) : undefined
      if (input === null) return new Response(null, { status: 400 })
      try {
        if (closed) return new Response(null, { status: 503 })
        const { board } = await getBoard()
        if (closed) return new Response(null, { status: 503 })
        const result = input === undefined ? { status: 200, tasks: board.list() } : await board.write(input)
        return Response.json(result, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
      } catch (error) {
        console.warn('task-board: storage unavailable', error)
        return new Response(null, { status: 503 })
      }
    },
  }), 'task-board: task records')
}
