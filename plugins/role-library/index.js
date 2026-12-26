import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { installWorkers } from './workers.js'

export const inject = ['connection', 'storageDomain', 'systemPrompt', 'workspaceRegistry', 'agents', 'skills']

// Resolve the Host's own modules, including the shared scope-parent map. The
// desktop profile may contain only the user's plugins, without the core ones.
export function hostModules() {
  const roots = [process.resourcesPath && join(process.resourcesPath, 'app.asar', 'dsh', 'package.json'),
    process.argv[1], import.meta.url]
  for (const root of roots.filter(Boolean)) {
    try {
      const load = createRequire(root)
      return { ...load('@deepseek-ai/dsh-scope'), ...load('@deepseek-ai/dsh-skill-filesystem') }
    } catch { /* try the next Host layout */ }
  }
  throw new Error('Role Library requires DSH scope and filesystem skill modules')
}

const key = value => value.trim().toLowerCase()
function text(value, max = 256) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f]/.test(value)) {
    throw new TypeError('Invalid name')
  }
  return value.trim()
}

function parseModel({ provider, model, reasoning_effort }) {
  return { provider: text(provider), model: text(model),
    ...(reasoning_effort === undefined ? {} : { reasoning_effort: text(reasoning_effort) }) }
}

// Use the same directory as DSH's model selector. Never send provider errors
// or credentials to the editor. Offline entries remain editable.
async function modelMenu(ctx) {
  try {
    const catalog = await ctx.get('modelController').catalog()
    return {
      models: catalog.groups.flatMap(group => group.models.map(item => ({
        provider: group.id, providerName: group.name, model: item.id, name: item.name,
        efforts: (item.reasoning?.efforts ?? []).map(({ id, name }) => ({ id, name })),
      }))),
      partial: catalog.failures.length > 0,
    }
  } catch { return { models: [], partial: true } }
}

function parseRole({ name, role_prompt, skills, default_model }) {
  if (typeof role_prompt !== 'string' || role_prompt.length > 1000 || !Array.isArray(skills)) throw new TypeError('Invalid role')
  const seen = new Set()
  const refs = skills.map(ref => {
    const source = text(ref.source), name = text(ref.name)
    if (seen.has(name)) throw new TypeError('Duplicate skill')
    seen.add(name)
    return { source, name }
  })
  return { name: text(name, 48), role_prompt: role_prompt.trim(), skills: refs,
    ...(default_model == null ? {} : { default_model: parseModel(default_model) }) }
}

const icons = new Set([
  'custom', 'planner', 'developer', 'reviewer', 'tester', 'designer', 'architect',
  'layers-outline', 'globe-outline', 'browse-outline', 'deliver-doc', 'context-injection-outline',
  'paper-plane-outline', 'folder-open-outline', 'followsystem-outline', 'database-outline', 'goal-outline',
  'inspect-outline', 'shield-outline', 'drag-handle-outline', 'workspace-tree-outline',
])
const colors = new Set(['foreground', 'blue', 'violet', 'pink', 'red', 'orange', 'amber', 'green', 'teal', 'slate'])

function appearance(value) {
  const result = {}
  if (icons.has(value?.icon)) result.icon = value.icon
  if (colors.has(value?.color)) result.color = value.color
  return result
}

// A template's defaults belong to the registered role, even after its
// provider unloads. Keep them out of personal overrides and Worker data.
function registeredRole(input) {
  const role = parseRole(input)
  const defaults = appearance(input.defaultAppearance)
  if (defaults.icon || defaults.color) role.defaultAppearance = defaults
  return role
}

// Store only the user's choices, separately from Worker roles and provider
// defaults. A plugin may disappear and return with a new directory or defaults.
function setAppearance(draft, kind, id, value) {
  const style = appearance(value)
  const styles = (draft.styles ?? []).filter(item => item.kind !== kind || item.id !== id)
  if (style.icon || style.color) styles.push({ kind, id, ...style })
  draft.styles = styles
}

function parseState({ roles, directories, manual, registrations, revision, styles }) {
  return {
    ...(styles?.length ? { styles: styles.map(item => ({
      kind: text(item.kind), id: text(item.id), ...appearance(item),
    })) } : {}),
    roles: roles.map(registeredRole),
    directories: directories.map(dir => {
      if (!isAbsolute(dir.path)) throw new TypeError('Absolute path required')
      return { id: text(dir.id), label: text(dir.label), path: dir.path, enabled: dir.enabled === true }
    }),
    manual: manual.map(entry => ({ id: text(entry.id), role: text(entry.role, 48) })),
    registrations: registrations.map(id => text(id)), revision: text(revision),
  }
}

// Keep the old field confined to the one-time storage upgrade. In a mixed
// record an explicitly cleared role_prompt must win over the previous text.
function upgrade(value) {
  if (!value?.roles.some(role => Object.hasOwn(role, 'focus'))) return value
  const roles = value.roles.map(({ focus, ...role }) => ({ role_prompt: focus, ...role }))
  return { ...value, roles }
}

export async function openSettings(storageDomain) {
  // DSH caches the schema output on open. Validate legacy rows without
  // hiding their original shape until the durable replacement succeeds.
  function parse(value) {
    parseState(upgrade(value))
    return value
  }
  const domain = await storageDomain.open({
    name: 'local_role_library', version: 2, compatibleVersions: [1],
    tables: { settings: { valueSchema: { parse } } },
  })
  try {
    const table = domain.table('settings')
    const saved = table.get('global')
    const next = upgrade(saved)
    if (next !== saved) await table.put('global', parseState({ ...next, revision: randomUUID() }))
    return domain
  } catch (error) {
    await domain.close()
    throw error
  }
}

// Provider paths belong to the current listing only. Keep them separate from
// managed directories, which can be disabled or removed by the user.
function collectionView(dir, result) {
  const skills = (result.candidates ?? result).map(({ name, description, path, resourceBase }) => {
    const local = resourceBase?.host == null && typeof path === 'string' && isAbsolute(path)
    return local ? { name, description, path } : { name, description }
  })
  const roots = skills.map(({ path }) => {
    if (!path) return undefined
    return basename(path).toLowerCase() === 'skill.md' ? dirname(dirname(path)) : dirname(path)
  })
  const rootPath = dir.path ?? (roots.every(root => root === roots[0]) ? roots[0] : undefined)
  const rel = rootPath && relative(tmpdir(), rootPath)
  const temporary = rel !== undefined && !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
  return { ...dir, skills, rootPath, temporary, unavailable: result.complete === false }
}

export function createLibrary(ctx, table, { scopeParentOf, FileSystemSkillProvider }) {
  let state = parseState(table.get('global') ?? {
    roles: [], directories: [], manual: [], registrations: [], revision: 'initial',
  })
  const sets = new Map(), sources = new Map()
  const roleFor = name => state.roles.find(role => key(role.name) === key(name))
  function assignments(id) {
    const result = []
    if (ctx.workspaceRegistry.archivedSessionIds.includes(id)) return result
    for (const [source, resolveRoles] of sources) {
      try {
        for (const entry of resolveRoles(id)) {
          const role = roleFor(entry.role)
          if (role) result.push({ source, context: entry.context, role })
        }
      } catch (error) { console.warn('Role Library: unavailable assignments', source, error.message) }
    }
    const direct = state.manual.find(item => item.id === id)
    const role = direct && roleFor(direct.role)
    if (role && ctx.workspaceRegistry.list().some(ws => ws.getSessionHeaders()
      .some(header => header.id === id && header.origin !== 'subagent'))) result.push({ source: 'manual', role })
    return result
  }

  let tail = Promise.resolve(), closed = false
  const sync = installWorkers(ctx, assignments, sets, scopeParentOf)
  ctx.systemPrompt.context({
    name: 'local-role-library:role-prompt', order: 490, interpolate: false,
    text({ session }) {
      if (!session || closed) return ''
      const entries = assignments(session.id).map(({ source, context, role }) =>
        ({ source, context, role: role.name, role_prompt: role.role_prompt }))
      return entries.length ? 'Role prompts by assignment. Apply only the prompts relevant to the current task.\n' + JSON.stringify(entries) : ''
    },
  })

  function mount(id, label, factory) {
    if (sets.has(id)) throw new Error('Duplicate skill set')
    const controller = new AbortController()
    const provider = factory({ signal: controller.signal, invalidate: () => sync(true) })
    const set = { id, label, provider, close() {
      controller.abort()
      return provider.dispose?.()
    } }
    sets.set(id, set)
    return set
  }
  function directories() {
    const enabled = state.directories.filter(dir => dir.enabled)
    for (const [id, set] of sets) {
      if (id.startsWith('dir-') && !enabled.some(dir => dir.id === id)) {
        sets.delete(id)
        set.close()
      }
    }
    for (const dir of enabled) {
      if (sets.has(dir.id)) continue
      mount(dir.id, dir.label, control => new FileSystemSkillProvider(ctx, control, {
        providerName: dir.id, includeDefaultRoots: false, customSkillDirs: [dir.path], watch: false,
      }))
    }
  }
  directories()

  function mutate(change, revision, action) {
    const pending = tail.then(async () => {
      if (closed) throw new Error('Closed')
      if (revision !== undefined && revision !== state.revision) throw new Error('conflict')
      const draft = structuredClone(state)
      await change(draft)
      const next = parseState({ ...draft, revision: randomUUID() })
      await table.put('global', next)
      state = next
      if (action === 'assign') {
        sync()
        return next.revision
      }
      if (action !== 'saveAppearance') {
        directories()
        sync(true)
      }
    })
    tail = pending.catch(() => {})
    return pending
  }

  const api = {
    listRoles: () => state.roles.map(parseRole),
    hasRegistration: source => state.registrations.includes(source),
    registerRoles(source, roles) {
      return mutate(draft => {
        for (const role of roles.map(registeredRole)) {
          if (!draft.roles.some(existing => key(existing.name) === key(role.name))) draft.roles.push(role)
        }
        if (!draft.registrations.includes(source)) draft.registrations.push(source)
      })
    },
    registerSkillSet(id, label, factory, defaults) {
      if (id.startsWith('dir-')) throw new Error('Reserved source ID')
      const set = mount(id, label, factory)
      set.defaultAppearance = appearance(defaults)
      sync(true)
      return () => {
        if (sets.get(id) !== set) return
        sets.delete(id)
        sync(true)
        return set.close()
      }
    },
    // One resolver per integration. Never persist a second copy of its links.
    assign(source, resolveRoles) {
      if (sources.has(source)) throw new Error('Duplicate assignment source')
      sources.set(source, resolveRoles)
      sync()
      return {
        refresh: () => sync(),
        dispose() {
          if (sources.get(source) === resolveRoles) sources.delete(source)
          sync()
        },
      }
    },
  }

  async function view() {
    const snapshot = state
    const all = [...snapshot.directories, ...[...sets.values()].filter(set => !set.id.startsWith('dir-'))
      .map(({ id, label, defaultAppearance }) => ({ id, label, enabled: true, defaultAppearance }))]
    const collections = await Promise.all(all.map(async dir => {
      const set = sets.get(dir.id)
      if (!set) return { ...dir, skills: [] }
      try {
        if (dir.path) await stat(dir.path)
        return collectionView(dir, await set.provider.list({}))
      } catch { return { ...dir, skills: [], unavailable: true } }
    }))
    return { ...snapshot, collections }
  }

  // Sidebar reads never run skill providers or resolve plugin-owned assignments.
  function roleSummaries() {
    const styles = new Map(state.styles?.filter(item => item.kind === 'role').map(item => [item.id, appearance(item)]))
    return state.roles.map(({ name, defaultAppearance }) => ({ name, defaultAppearance, appearance: styles.get(name) }))
  }
  async function request(input) {
    if (input.action === 'sessionMeta') {
      const roles = new Map(roleSummaries().map(role => [key(role.name), role]))
      const archived = new Set(ctx.workspaceRegistry.archivedSessionIds)
      const badges = []
      for (const { id, role } of state.manual) {
        const summary = roles.get(key(role))
        if (summary && !archived.has(id)) badges.push({ sessionId: id, ...summary })
      }
      return { badges }
    }
    if (input.action === 'roleMenu') {
      return {
        revision: state.revision,
        current: state.manual.find(item => item.id === input.id)?.role ?? '',
        roles: roleSummaries(),
      }
    }
    if (input.action === 'models') return modelMenu(ctx)
    if (input.action === 'refresh') sync(true)
    else if (input.action) {
      if (!input.revision) throw new Error('conflict')
      const revision = await mutate(async draft => {
        const { action, id } = input
        if (action === 'saveAppearance') {
          const found = input.kind === 'role' ? draft.roles.some(role => role.name === id) :
            input.kind === 'set' && (sets.has(id) || draft.directories.some(dir => dir.id === id))
          if (!found) throw new Error('conflict')
          setAppearance(draft, input.kind, id, input.appearance)
        } else if (action === 'saveRole') {
          const role = parseRole(input.role)
          const index = draft.roles.findIndex(r => key(r.name) === key(role.name))
          if (index >= 0 && !input.edit) throw new Error('duplicate')
          const selection = role.default_model
          const previous = draft.roles[index]?.default_model
          if (selection && (selection.provider !== previous?.provider || selection.model !== previous?.model
            || selection.reasoning_effort !== previous?.reasoning_effort)) {
            const { models } = await modelMenu(ctx)
            const match = models.find(item => item.provider === selection.provider && item.model === selection.model)
            if (!match || selection.reasoning_effort && !match.efforts.some(e => e.id === selection.reasoning_effort)) {
              throw new Error('modelUnavailable')
            }
          }
          if (index < 0) draft.roles.push(role)
          else {
            const defaults = draft.roles[index].defaultAppearance
            if (defaults) role.defaultAppearance = defaults
            draft.roles[index] = role
          }
          if (input.appearance !== undefined) setAppearance(draft, 'role', role.name, input.appearance)
        } else if (action === 'removeRole') {
          setAppearance(draft, 'role', id, null)
          draft.roles = draft.roles.filter(r => r.name !== id)
          draft.manual = draft.manual.filter(entry => entry.role !== id)
        } else if (action === 'addDirectory') {
          if (!isAbsolute(input.path)) throw new Error('directory')
          const path = resolve(input.path)
          if (!(await stat(path).catch(() => null))?.isDirectory()) throw new Error('directory')
          if (draft.directories.some(dir => dir.path === path)) throw new Error('duplicate')
          const directoryId = 'dir-' + randomUUID()
          draft.directories.push({ id: directoryId, label: input.label, path, enabled: true })
          if (input.appearance) setAppearance(draft, 'set', directoryId, input.appearance)
        } else if (action === 'toggleDirectory') {
          const dir = draft.directories.find(item => item.id === id)
          dir.enabled = !dir.enabled
        } else if (action === 'removeDirectory') {
          if (!draft.directories.some(dir => dir.id === id)) throw new Error('conflict')
          setAppearance(draft, 'set', id, null)
          draft.directories = draft.directories.filter(item => item.id !== id)
        } else if (action === 'assign') {
          if (ctx.workspaceRegistry.archivedSessionIds.includes(id)) throw new Error('conflict')
          draft.manual = draft.manual.filter(entry => entry.id !== id)
          if (input.role) draft.manual.push({ id, role: roleFor(input.role).name })
        } else throw new Error('Unknown action')
      }, input.revision, input.action)
      if (input.action === 'assign' && input.compact) return { revision }
    }
    return view()
  }
  ctx.effect(() => async () => {
    closed = true
    await tail
    sources.clear()
    sync()
    await Promise.all([...sets.values()].map(set => set.close()))
    sets.clear()
  })
  return { api, request }
}

export async function apply(ctx) {
  const domain = await openSettings(ctx.storageDomain)
  ctx.effect(() => () => domain.close())
  const { api, request } = createLibrary(ctx, domain.table('settings'), hostModules())
  ctx.provide('roleLibrary', api)
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/local-role-library/settings', methods: ['GET', 'POST'], requestBody: 'buffered',
    async fetch(req) {
      if (req.headers.get('x-role-library') !== '1') return new Response(null, { status: 403 })
      try {
        const input = req.method === 'GET' ? {} : await req.json()
        return Response.json(await request(input), { headers: { 'Cache-Control': 'no-store' } })
      } catch (error) {
        const known = ['conflict', 'directory', 'duplicate', 'modelUnavailable'].includes(error.message)
        return Response.json({ error: known ? error.message : 'error' }, { status: error.message === 'conflict' ? 409 : 400 })
      }
    },
  }), 'role-library: settings')
}
