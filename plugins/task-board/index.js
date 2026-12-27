import { randomUUID } from 'node:crypto'
import { createCli } from './cli.js'
import { connectRoles } from './roles.js'
import { archiveSlug, archiveSummaries, boundArchive, changeName, discover, documents, inspectBinding, scaffold, sessionProgress } from './openspec.js'

export const inject = ['connection', 'storageDomain', 'systemPrompt', 'workspaceRegistry', 'agents', 'agentPresets']

// DSH 0.4 owns the main directory on the default environment. Resolve it
// per operation, since editing a project can change its first folder.
function projectFiles(registry, workspace) {
  if (!workspace) return
  const { id, defaultEnvironmentId } = workspace
  try {
    return { id, path: registry.environments.mainDirectory(defaultEnvironmentId) }
  } catch {
    // A removed environment must never fall back to a stale directory.
    return { id }
  }
}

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
  // Old tasks have links only. Never promote their private notes to shared instructions.
  const { sharedPrompt = '', members = [] } = value
  const linked = new Set(sessionIds)
  if (typeof sharedPrompt !== 'string' || sharedPrompt.length > 4000 ||
    !Array.isArray(members) || members.length > linked.size) throw new TypeError('Invalid collaboration settings')
  const seen = new Set()
  const settings = members.map(({ sessionId, role = '', contacts = [], instructions = '' }) => {
    if (!linked.has(sessionId) || seen.has(sessionId) ||
      typeof role !== 'string' || role.length > 48 || /[\x00-\x1f]/.test(role) ||
      typeof instructions !== 'string' || instructions.length > 2000 ||
      !Array.isArray(contacts) || contacts.length > linked.size ||
      !contacts.every(target => linked.has(target) && target !== sessionId)) {
      throw new TypeError('Invalid task member')
    }
    seen.add(sessionId)
    return { sessionId, role: role.trim(), contacts: [...new Set(contacts)], instructions }
  })
  const { changeId, archiveBase = '' } = value
  if (changeId !== undefined && (!changeName(changeId) || (archiveBase !== '' && !changeName(archiveBase)))) {
    throw new TypeError('Invalid OpenSpec binding')
  }
  // Older rows describe independent sessions. Keep them as immutable history,
  // including their original prompt, even on the first write after an upgrade.
  const legacy = !Object.hasOwn(value, 'managerId')
  const { managerId = null, history = [], previousPrompt = '' } = value
  if ((managerId !== null && !validId(managerId)) || !Array.isArray(history)
    || history.some(h => !validId(h?.sessionId) || typeof h.role !== 'string')
    || typeof previousPrompt !== 'string') throw new TypeError('Invalid manager history')
  const prior = legacy ? [...linked].map(sessionId =>
    settings.find(member => member.sessionId === sessionId) ?? { sessionId, role: '' }) : history
  const historical = legacy && linked.size > 0
  return { id, revision, workspaceId, ...(changeId ? { changeId, archiveBase } : {}),
    title: title.trim(), description, sharedPrompt: historical ? '' : sharedPrompt,
    previousPrompt: historical ? sharedPrompt : previousPrompt, history: prior, managerId,
    sessionIds: managerId ? [managerId] : [], updatedAt }
}

const spec = {
  name: 'local_task_board', version: 1,
  tables: { tasks: { valueSchema: { parse: parseTask } } },
}

export function createBoard(table, presetOf = header => header.agentPreset) {
  // Index only opted-in sessions. Publish changes after the durable write succeeds.
  const bySession = new Map()
  let live = new Map()
  // Archive links are navigation only. Agent and Swarm context use live exclusively.
  const archiveLinks = new Map()
  // Display-only reads must never change Agent context. A new scan replaces
  // the live entry, automatically invalidating any pending or cached panel read.
  const panel = new WeakMap()
  function unindex(task) {
    if (task.managerId) bySession.delete(task.managerId)
  }
  function index(task) {
    if (task.changeId && task.managerId) bySession.set(task.managerId, task)
  }
  const list = () => Array.from(table.entries(), ([, value]) => parseTask(value))
    .sort((a, b) => b.updatedAt - a.updatedAt)
  for (const task of list()) index(task)
  function swarmContext(id, registry) {
    const task = bySession.get(id)
    const change = task && live.get(task.id)
    if (!change || registry.archivedSessionIds.includes(id)) return
    const header = registry.get(task.workspaceId)?.getSessionHeaders().find(h => h.id === id)
    if (!header || header.origin === 'subagent' || presetOf(header) !== 'spec-manager') return
    return { change_id: task.changeId, path: 'openspec/changes/' + task.changeId + '/',
      progress: change.progress, shared_prompt: task.sharedPrompt }
  }
  // Serialize comparison and durable commit together, including across windows.
  let tail = Promise.resolve()
  async function update(input) {
    const { action, task } = input ?? {}
    if (!['create', 'save', 'delete'].includes(action) || !task) return { status: 400 }
    const creating = action === 'create'
    const current = creating ? undefined : table.get(task.id)
    if (!creating) {
      if (!current || current.revision !== task.revision) return { status: 409 }
      if (action === 'delete') {
        await table.delete(task.id)
        unindex(current)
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
    if (current) unindex(current)
    index(next)
    return { status: 200, tasks: list(), id: next.id }
  }
  return {
    list,
    isManager: header => header.origin !== 'subagent' && presetOf(header) === 'spec-manager',
    setLive(changes, rescanned, archives = new Map()) {
      if (!rescanned) live = changes
      else {
        for (const record of rescanned) live.delete(record.id)
        for (const [id, data] of changes) live.set(id, data)
      }
      const replaced = rescanned ? rescanned.map(record => record.id) : archiveLinks.keys()
      for (const id of replaced) if (!archives.has(id)) archiveLinks.delete(id)
      for (const [id, archiveName] of archives) {
        if (archiveLinks.get(id)?.archiveName !== archiveName) {
          archiveLinks.set(id, { archiveName, progress: { done: 0, total: 0 } })
        }
      }
    },
    async refreshPanel(sessionId, workspace) {
      const record = bySession.get(sessionId)
      if (!record || record.workspaceId !== workspace.id) return
      const entry = live.get(record.id) ?? archiveLinks.get(record.id)
      if (!entry) return
      const view = { data: panel.get(entry)?.data }
      panel.set(entry, view)
      try {
        const data = await sessionProgress(workspace, record)
        if (data?.stale && data.archiveName === view.data?.archiveName) view.stale = true
        else view.data = data
      }
      catch { view.stale = true }
    },
    // Sidebar rows never trigger file reads.
    sessionMeta() {
      const links = []
      for (const [sessionId, record] of bySession) {
        const entry = live.get(record.id) ?? archiveLinks.get(record.id)
        const view = panel.get(entry)
        if (!entry || view?.data === null) continue
        const { archiveName, progress, stale } = view?.data ?? entry
        links.push({ sessionId, workspaceId: record.workspaceId, changeId: record.changeId,
          title: archiveName ? record.changeId : entry.title, progress, role: 'Manager',
          ...(archiveName && { archiveName }), ...((stale || view?.stale) && { stale: true }) })
      }
      return links
    },
    linkedWorkspaces(id) {
      const task = bySession.get(id)
      return new Set(task ? [task.workspaceId] : [])
    },
    swarmContext,
    context(id, registry) {
      const data = swarmContext(id, registry)
      return data ? 'Spec Board — current Change and shared instructions:\n' + JSON.stringify(data) : ''
    },
    write(input) {
      const result = tail.then(() => update(input))
      tail = result.catch(() => {})
      return result
    },
    drain: () => tail,
  }
}

// Compose read-only project data with local collaboration records. A scan does
// not materialize tasks in DSH. The first edit stores only the workspace/Change
// binding and collaboration data. A later archive must not donate its members
// to a different change reusing the same name.
export function createCatalog(board, registry, teamFor = () => undefined, busy = () => false) {
  function available(workspace, id, records) {
    if (!workspace || !validId(id) || registry.archivedSessionIds.includes(id)) return false
    if (records.some(item => item.managerId === id || item.history?.some(entry => entry.sessionId === id))) return false
    const header = workspace.getSessionHeaders().find(h => h.id === id)
    return !!header && board.isManager(header)
  }
  async function snapshot(workspaces, publish = true) {
    const saved = board.list().filter(task => !workspaces || workspaces.has(task.workspaceId))
    const tasks = [], projects = [], live = new Map(), archiveLinks = new Map()
    const seen = new Set()
    const targets = workspaces ? Array.from(workspaces, id => registry.get(id)).filter(Boolean) : registry.list()
    for (const workspace of targets) {
      const workspaceId = workspace.id
      const local = saved.filter(task => task.workspaceId === workspaceId)
      let scan
      try { scan = await discover(projectFiles(registry, workspace), { includeArtifacts: !workspaces }) } catch {
        projects.push({ workspaceId, error: true })
        continue
      }
      projects.push({ workspaceId, initialized: scan.initialized, warnings: scan.warnings })
      const history = new Map()
      for (const name of scan.archives) {
        const slug = archiveSlug(name)
        if (!history.has(slug)) history.set(slug, [])
        history.get(slug).push(name)
      }
      const key = name => JSON.stringify([workspaceId, name])
      const bindings = new Map()
      const archived = new Map()
      for (const record of local) {
        if (!record.changeId) continue
        const name = boundArchive(history.get(record.changeId) ?? [], record.archiveBase)
        if (name === null) continue
        if (name) archived.set(name, record)
        else bindings.set(record.changeId, record)
      }
      for (const data of scan.active) {
        const changeId = data.changeId
        const record = bindings.get(changeId)
        const task = { ...record, ...data, kind: 'change', workspaceId,
          id: record?.id ?? 'change:' + key(changeId), revision: record?.revision ?? null,
          archiveBase: history.get(changeId)?.[0] || '', sessionIds: record?.sessionIds ?? [],
          managerId: record?.managerId ?? null, history: record?.history ?? [], description: record?.description ?? '', sharedPrompt: record?.sharedPrompt ?? '' }
        tasks.push(task)
        if (record) {
          seen.add(record.id)
          live.set(record.id, data)
        }
      }
      for (const name of scan.archives) {
        const record = archived.get(name)
        if (record) {
          seen.add(record.id)
          if (record.managerId) archiveLinks.set(record.id, name)
        }
        tasks.push({ ...record, workspaceId, id: record?.id ?? 'archive:' + key(name),
          title: name, changeId: name, kind: 'archive', sessionIds: record?.sessionIds ?? [], description: '' })
      }
    }
    for (const record of saved) {
      if (!seen.has(record.id)) tasks.push({ ...record, kind: record.changeId ? 'missing' : 'legacy' })
    }
    if (publish) board.setLive(live, workspaces && saved, archiveLinks)
    return { status: 200, tasks, projects }
  }

  async function run(input) {
    if (input === undefined) return snapshot()
    const { action, task } = input ?? {}
    if (action === 'managerChoices') {
      const workspace = registry.get(input.workspaceId)
      if (!available(workspace, input.sessionId, board.list())) return { status: 409 }
      const { tasks, projects } = await snapshot(new Set([workspace.id]), false)
      if (projects[0]?.error) return { status: 400, error: 'unavailable' }
      const choices = tasks.filter(item => item.kind === 'change' && !item.managerId)
        .map(({ id, revision, workspaceId, changeId, archiveBase, title, progress }) =>
          ({ id, revision, workspaceId, changeId, archiveBase, title, progress }))
      return { status: 200, choices }
    }
    if (action === 'documents') {
      const workspace = registry.get(input.workspaceId)
      return { status: 200, files: await documents(projectFiles(registry, workspace), input.changeId, input.archived === true) }
    }
    if (!task || !validId(task.workspaceId) || !['manage', 'save', 'bind', 'scaffold', 'delete'].includes(action)) {
      return { status: 400 }
    }
    const workspace = registry.get(task.workspaceId)
    if (!workspace) return { status: 400, error: 'unavailable' }
    const panelBind = action === 'manage' && input.fromPanel === true
    if (panelBind && !validId(task.managerId)) return { status: 400 }
    const before = panelBind ? await snapshot(new Set([workspace.id]), false) : await snapshot()
    const current = before.tasks.find(item => item.id === task.id && item.workspaceId === task.workspaceId)
    if (task.id && (!current || current.revision !== task.revision)) return { status: 409 }
    if (action === 'delete') {
      // This route only removes legacy records. It never deletes an OpenSpec directory.
      if (current?.kind !== 'legacy') return { status: 400 }
      const result = await board.write({ action, task: current })
      return result.status === 200 ? snapshot() : result
    }
    let target = current, source = task
    if (action === 'scaffold' || action === 'bind') {
      if (current && !['legacy', 'missing'].includes(current.kind)) return { status: 409 }
      if (!current && action === 'bind') return { status: 400 }
      if (action === 'scaffold') {
        if (!current) {
          if (task.members || task.sessionIds?.length || task.managerId || task.history) return { status: 400 }
          try {
            source = parseTask({ description: task.description ?? '', title: task.title, workspaceId: task.workspaceId,
              changeId: task.changeId, sharedPrompt: task.sharedPrompt ?? '', sessionIds: [], archiveBase: '',
              id: 'pending', revision: 'pending', updatedAt: 0 })
          } catch { return { status: 400, error: 'invalidChange' } }
        }
        await scaffold(projectFiles(registry, workspace), task)
      }
      const view = action === 'scaffold' ? await snapshot() : before
      target = view.tasks.find(item => item.kind === 'change' && item.workspaceId === task.workspaceId
        && item.changeId === task.changeId)
      if (!target || target.revision !== null) return { status: 409 }
      if (current) source = current
      else if (!source.sessionIds.length && !source.description && !source.sharedPrompt) {
        return { ...view, id: target.id }
      }
    } else if (current?.kind !== 'change' || current.changeId !== task.changeId
      || current.archiveBase !== task.archiveBase) {
      return { status: 409 }
    }
    if (action === 'save') {
      source = { ...current, description: task.description, sharedPrompt: task.sharedPrompt }
    }
    if (action === 'manage') {
      const { managerId } = task
      if (current.managerId && teamFor(current.managerId)) return { status: 409, error: 'stopTeam' }
      if (managerId !== null) {
        if (current.managerId) return { status: 409 }
        if (!available(workspace, managerId, board.list())) return { status: 409, error: 'unavailable' }
        // A deliberate bind from an idle session is distinct from spec_bind in a running turn.
        if (panelBind && (busy(managerId) || teamFor(managerId))) return { status: 409, error: 'bindBusy' }
      }
      const history = [...current.history]
      if (current.managerId) history.push({ sessionId: current.managerId, role: 'Manager' })
      source = { ...current, history, managerId }
    }
    const record = { ...source, title: target.changeId, description: source.description ?? '',
      changeId: target.changeId, archiveBase: target.archiveBase }
    const result = await board.write({ action: current?.revision ? 'save' : 'create', task: record })
    if (result.status !== 200) return result
    if (panelBind) {
      // Publish only the confirmed binding. Leave other Managers' live context untouched.
      board.setLive(new Map([[result.id, { title: current.title, progress: current.progress }]]), [])
      return { status: 200, id: result.id }
    }
    return { ...await snapshot(), id: result.id }
  }

  // Serialize discovery and first edits as well as updates from different windows.
  let tail = Promise.resolve()
  return {
    inspectManager(id, workspace, includeArtifacts) {
      return this.request(async () => {
        const records = board.list()
        const record = records.find(item => item.workspaceId === workspace.id && item.managerId === id && item.changeId)
        if (!record) return { unbound: available(workspace, id, records) }
        const project = projectFiles(registry, workspace)
        try { return { task: await inspectBinding(project, record, includeArtifacts), cwd: project.path } }
        catch { throw new Error('无法读取绑定的 OpenSpec 变更，请检查工作区和变更目录。') }
      })
    },
    async sessionPanel(watch) {
      const unbound = [], seen = new Set()
      const records = board.list()
      for (const item of watch) {
        if (!validId(item?.workspaceId) || !validId(item.sessionId) || seen.has(item.sessionId)) continue
        const { workspaceId, sessionId } = item
        const workspace = registry.get(workspaceId)
        if (!workspace) continue
        seen.add(sessionId)
        if (available(workspace, sessionId, records)) unbound.push({ sessionId, workspaceId })
        else await board.refreshPanel(sessionId, projectFiles(registry, workspace))
      }
      return { links: board.sessionMeta(), unbound }
    },
    refreshWorkspaces(workspaces) {
      return this.request(() => snapshot(workspaces))
    },
    request(input) {
      // Manager transactions share this queue with UI saves. Only an in-process
      // caller can pass a function, never the JSON endpoint.
      const result = tail.then(() => typeof input === 'function' ? input(run) : run(input)).catch(error => {
        if (error.boardCode) return { status: 400, error: error.boardCode }
        throw error
      })
      tail = result.catch(() => {})
      return result
    },
    drain: () => tail,
  }
}

export async function apply(ctx) {
  const cli = createCli()
  ctx.effect(() => cli.dispose, 'task-board: temporary OpenSpec templates')
  let opening, active
  const getBoard = () => opening ??= ctx.storageDomain.open(spec).then(async domain => {
    // A preset picked in a blank conversation may differ from its creation header.
    const board = createBoard(domain.table('tasks'), header => {
      const agent = ctx.agents?.get?.(header.id)
      return (agent && ctx.agentPresets.composedPreset(agent.ctx)) ?? header.agentPreset
    })
    const catalog = createCatalog(board, ctx.workspaceRegistry, id => ctx.get?.('specSwarm')?.summary(id), id => {
      const agent = ctx.agents?.get?.(id)
      return agent && (agent.status !== 'idle' || agent.inbox?.nextTurn?.length || agent.inbox?.nextStep?.length)
    })
    if (board.list().some(task => task.changeId)) {
      await catalog.request().catch(error => console.warn('task-board: initial scan unavailable', error))
    }
    active = board
    return { domain, board, catalog }
  }).catch(error => {
    opening = undefined
    throw error
  })
  let closed = false
  const roles = connectRoles(ctx, cli)
  // Detect external OpenSpec archives even when the board is closed.
  ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
    const parent = agent.session?.header?.origin === 'subagent' && ctx.get?.('specSwarm')?.parent(agent.id)
    const linked = messages.length && active?.linkedWorkspaces(parent || agent.id)
    if (!closed && linked?.size) {
      try { await (await opening).catalog.refreshWorkspaces(linked) }
      catch (error) { console.warn('Spec Board: Change refresh unavailable', error) }
    }
    return next()
  })
  ctx.effect(() => async () => {
    closed = true
    if (!opening) return
    const { board, domain, catalog } = await opening
    await catalog.drain()
    await board.drain()
    await domain.close()
  })
  // The preset owns tool registration. The Host owns one store across all presets.
  ctx.provide('specBoard', {
    isManager: header => active?.isManager(header),
    swarmContext: id => active?.swarmContext(id, ctx.workspaceRegistry),
    skillProvider: cli.provider,
    validate: cli.validate,
    async inspectManager(id, workspace, includeArtifacts = false) {
      const { catalog } = await getBoard()
      if (closed) throw new Error('Spec Board is closed')
      return catalog.inspectManager(id, workspace, includeArtifacts)
    },
    listRoles: roles.names,
    roleModels: roles.models,
    async transact(operation) {
      if (closed) throw new Error('Spec Board is closed')
      const { catalog } = await getBoard()
      if (closed) throw new Error('Spec Board is closed')
      return catalog.request(operation)
    },
  })
  // Runtime context is user-level, literal and synchronous. It is refreshed by
  // DSH at request admission. Historical links never receive this prompt.
  ctx.systemPrompt.context({
    name: 'local-task-board:assignments', order: 500, interpolate: false,
    text({ session }) {
      if (closed || !session || !active) return ''
      try {
        return active.context(session.id, ctx.workspaceRegistry)
      } catch (error) {
        console.warn('task-board: workspace context unavailable', error)
        return ''
      }
    },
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
        if (['checkCli', 'installCli', 'checkCliUpdate', 'updateCli'].includes(input?.action)) {
          const status = await cli.request(input.action, input.version)
          return Response.json(status, { headers: { 'Cache-Control': 'no-store' } })
        }
        const { board, catalog } = await getBoard()
        if (closed) return new Response(null, { status: 503 })
        if (input?.action === 'sessionMeta') {
          const data = Array.isArray(input.watch) && input.watch.length
            ? await catalog.sessionPanel(input.watch) : { links: board.sessionMeta() }
          return Response.json(data, { headers: { 'Cache-Control': 'no-store' } })
        }
        if (input?.action === 'archiveSummaries') {
          const entries = []
          for (const workspace of ctx.workspaceRegistry.list()) {
            if (input.workspaceId && input.workspaceId !== workspace.id) continue
            entries.push(...await archiveSummaries(projectFiles(ctx.workspaceRegistry, workspace)).catch(() => []))
          }
          return Response.json({ entries }, { headers: { 'Cache-Control': 'no-store' } })
        }
        if (input?.action === 'registerRoles') await roles.register()
        const result = await catalog.request(input?.action === 'registerRoles' ? undefined : input)
        if (result.tasks) {
          result.roleLibrary = roles.status()
          result.managers = []
          const swarm = ctx.get?.('specSwarm')
          for (const { kind, managerId: id, workspaceId } of result.tasks) {
            if (kind !== 'change' || !id || ctx.workspaceRegistry.archivedSessionIds.includes(id)) continue
            const team = swarm?.summary(id)
            if (team) result.managers.push({ id, workspaceId, swarm: team })
          }
        }
        return Response.json(result, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
      } catch (error) {
        console.warn('task-board: storage unavailable', error)
        return new Response(null, { status: 503 })
      }
    },
  }), 'task-board: task records')
  // Restore assignments before the first conversation, even if the board never mounts.
  // A storage failure must not prevent unrelated sessions from starting. GET retries.
  await getBoard().catch(error => console.warn('task-board: context startup unavailable', error))
}
