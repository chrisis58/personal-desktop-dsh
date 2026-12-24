// Loaded only by the spec-planner preset. The board service persists all edits.
import { modelCatalog, modelInfo, spawnModel } from './models.js'
import { createWorker, currentPermission } from './spawn.js'

export const inject = ['tools', 'skills', 'specBoard', 'sessionController', 'workspaceRegistry', 'agents']

const string = description => ({ type: 'string', description })
const change = string('Active OpenSpec directory name in this workspace, e.g. add-import.')
const session = string('Ordinary session ID. Omit for this Planner.')
const role = string('Use an available_roles name from spec_context for Worker skills. Other role labels are informational. Up to 48 characters.')
const instructions = string('Member-specific instructions visible to the Planner, up to 2000 characters. Omit to preserve.')
const definitions = [
  ['spec_assign', 'Link yourself or an existing session to a change and set its role. Keeps existing contacts.',
    { change_id: change, session_id: session, role, instructions }, ['role']],
  ['spec_spawn', 'Create an idle session inheriting the current Planner permission preset. Defaults to the role model, then DSH. Sends no message.',
    { change_id: change, role, instructions, preset: string('Agent preset ID. Defaults to standard.'),
      provider: string('Provider ID from spec_context. Set together with model to override the role default.'),
      model: string('Model ID from available_models for this provider. Omit both to use the role default.'),
      reasoning_effort: string('Optional supported effort ID. May override just the effort on the role or DSH default model.'),
      title: string('Session title. Defaults to the change ID and role.') }, ['role']],
  ['spec_contact', 'Replace one member’s outgoing directory. This does not send messages or set up the reverse direction.',
    { change_id: change, session_id: session, contacts: { type: 'array', items: { type: 'string' },
      description: 'Other linked session IDs. Use [] to clear.' } }, ['contacts']],
  ['spec_context', 'Read members, permissions, models, role defaults, activity, instructions, contacts and shared prompt, or update the prompt.',
    { change_id: change, include_models: { type: 'boolean', description: 'Include available_models and supported reasoning efforts. Defaults to true.' },
      shared_prompt: string('Optional shared instructions, up to 4000 characters. Empty clears it.') }, []],
]

function validate(args, properties, required) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Expected an argument object')
  for (const key of required) {
    if (!Object.hasOwn(args, key)) throw new Error('Missing ' + key)
  }
  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(properties, key)) throw new Error('Unknown argument ' + key)
    if (key === 'include_models') {
      if (typeof value !== 'boolean') throw new Error('include_models must be a boolean')
    } else if (key === 'contacts') {
      if (!Array.isArray(value) || !value.every(id => typeof id === 'string' && id.trim())) {
        throw new Error('contacts must be an array of session IDs')
      }
    } else if (typeof value !== 'string' || (!['instructions', 'shared_prompt'].includes(key) && !value.trim())) {
      throw new Error('Invalid ' + key)
    }
  }
  if (args.role?.length > 48 || /[\x00-\x1f]/.test(args.role ?? '') || args.instructions?.length > 2000
    || args.shared_prompt?.length > 4000) throw new Error('Invalid role or instructions exceed the allowed length')
}

function team(ctx, task, caller, available, catalog) {
  const members = new Map(task.members.map(member => [member.sessionId, member]))
  const swarm = ctx.get?.('localSwarm')?.summary(caller)
  return {
    change_id: task.changeId, caller_session_id: caller, shared_prompt: task.sharedPrompt,
    caller_permission: currentPermission(ctx, ctx.agents.get(caller)?.session),
    ...(swarm && { swarm }),
    available_roles: ctx.specBoard.listRoles(),
    role_models: ctx.specBoard.roleModels(), ...catalog,
    members: task.sessionIds.map(id => {
      const member = members.get(id)
      const agent = available.has(id) ? ctx.agents.get(id) : undefined
      const status = !available.has(id) ? 'unavailable' : agent?.status ?? 'offline'
      return { session_id: id, status, role: member?.role || '', instructions: member?.instructions || '',
        current_model: modelInfo(agent?.model?.current()) ?? null,
        permission: currentPermission(ctx, agent?.session),
        contacts: (member?.contacts || []).filter(target => available.has(target)) }
    }),
  }
}

async function collaborate(ctx, run, name, args, { agent, signal }, catalog, selection) {
  signal.throwIfAborted()
  const registry = ctx.workspaceRegistry
  const caller = agent?.id
  const workspace = caller && registry.list().find(item =>
    item.getSessionHeaders().some(header => header.id === caller && header.origin !== 'subagent'))
  if (!workspace || registry.archivedSessionIds.includes(caller)) throw new Error('Use a live ordinary workspace session')
  const { tasks } = await run()
  const task = tasks.find(item => item.kind === 'change' && item.workspaceId === workspace.id
    && item.changeId === args.change_id)
  if (!task) throw new Error('Active change not found in this workspace. Check openspec/changes/ and the change ID.')
  const available = new Set(workspace.getSessionHeaders().filter(header =>
    header.origin !== 'subagent' && !registry.archivedSessionIds.includes(header.id)).map(header => header.id))
  signal.throwIfAborted()
  let id = args.session_id ?? caller
  let worker
  const spawning = name === 'spec_spawn'
  const context = name === 'spec_context'
  if (context && args.shared_prompt === undefined) return team(ctx, task, caller, available, catalog)
  if (spawning) {
    if (task.sessionIds.length >= 500) throw new Error('Member limit reached')
    worker = await createWorker(ctx, workspace, args.preset ?? 'standard', selection, caller)
    id = worker.sessionId
  } else if (!available.has(id)) throw new Error('Session is unavailable or outside this workspace')

  // Once create succeeds, finish linking even if the call was cancelled. A
  // partial failure must identify the existing session so it can be reused.
  try {
    if (context) task.sharedPrompt = args.shared_prompt
    else {
      const existing = task.members.find(member => member.sessionId === id)
      const member = { sessionId: id, contacts: [], instructions: '', role: '', ...existing }
      if (name === 'spec_contact') {
        if (!task.sessionIds.includes(id) || args.contacts.some(target =>
          target === id || !available.has(target) || !task.sessionIds.includes(target))) {
          throw new Error('Both sides must be distinct, available members of this change')
        }
        member.contacts = [...new Set(args.contacts)]
      } else {
        member.role = args.role.trim()
        if (args.instructions !== undefined) member.instructions = args.instructions
        if (!task.sessionIds.includes(id)) task.sessionIds = [...task.sessionIds, id]
      }
      task.members = [...task.members.filter(item => item.sessionId !== id), member]
    }
    const saved = await run({ action: 'save', task })
    if (saved.status !== 200) throw new Error('Change or membership changed. Refresh with spec_context.')
  } catch (error) {
    if (spawning) throw new Error('Session ' + id + ' was created. Check spec_context and use spec_assign to recover. ' + error.message)
    throw error
  }
  if (context) return team(ctx, task, caller, available, catalog)
  const result = { change_id: task.changeId, session_id: id }
  if (spawning) {
    result.permission = worker.permission
    result.current_model = modelInfo(ctx.agents.get(id)?.model?.current() ?? selection) ?? null
    const title = args.title ?? (task.changeId + ' · ' + args.role)
    try {
      await ctx.sessionController.rename({ sessionId: id, title })
    } catch {
      result.warning = 'Session linked, but the title could not be set. Do not recreate it.'
    }
  }
  return result
}

export function apply(ctx) {
  ctx.skills.registerProvider(ctx.specBoard.skillProvider)
  for (const [name, description, properties, extra] of definitions) {
    const required = ['change_id', ...extra]
    ctx.tools.register({
      name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
      output: { schema: { type: 'object', properties: {}, additionalProperties: true },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
      async execute(args, exec) {
        validate(args, properties, required)
        exec.signal.throwIfAborted()
        // Provider discovery must not hold the board's write queue.
        const catalog = name === 'spec_context' && args.include_models !== false ? await modelCatalog(ctx) : undefined
        const selection = name === 'spec_spawn' ? await spawnModel(ctx, args, exec.signal) : undefined
        return ctx.specBoard.transact(run => collaborate(ctx, run, name, args, exec, catalog, selection))
      },
    })
  }
}
