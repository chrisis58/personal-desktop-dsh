import { modelCatalog } from './models.js'

export const inject = ['tools', 'skills', 'specBoard', 'workspaceRegistry']

const string = description => ({ type: 'string', description })
const change = string('Active OpenSpec directory name in this workspace, e.g. add-import.')
const definitions = [
  ['spec_bind', 'Bind this Manager to one approved on-disk Change. Use Spec Board for handover.',
    { change_id: change }, ['change_id']],
  ['spec_context', 'Inspect this Manager’s Change, team, roles and models. Optionally update shared instructions.',
    { change_id: change, include_models: { type: 'boolean', description: 'Include model routes and efforts (default true).' },
      shared_prompt: string('Optional shared instructions, up to 4000 characters. Empty clears it.') }, []],
]

async function collaborate(ctx, run, name, args, { agent, signal }, catalog) {
  const registry = ctx.workspaceRegistry
  const id = agent?.id
  const workspace = id && registry.list().find(item => item.getSessionHeaders().some(header =>
    header.id === id && ctx.specBoard.isManager(header)))
  if (!workspace || registry.archivedSessionIds.includes(id)) throw new Error('Use a live Spec Manager session')
  const { tasks } = await run()
  let task = tasks.find(item => item.kind === 'change' && item.workspaceId === workspace.id
    && (args.change_id ? item.changeId === args.change_id : item.managerId === id))
  if (!task) throw new Error('Active Change not found. Use spec_bind after creating the Change.')
  signal.throwIfAborted()
  if (task.managerId !== id && (name !== 'spec_bind' || task.managerId)) {
    throw new Error('Bind this Manager first. For a handover use Spec Board.')
  }
  if (task.managerId !== id || args.shared_prompt !== undefined) {
    const result = await run({ action: name === 'spec_bind' ? 'manage' : 'save',
      task: { ...task, managerId: id, sharedPrompt: args.shared_prompt ?? task.sharedPrompt } })
    if (result.status !== 200) throw new Error('Cannot update Change. Check existing Manager bindings and refresh.')
    task = result.tasks.find(item => item.id === result.id)
  }
  return { change_id: task.changeId, manager_id: id, progress: task.progress, shared_prompt: task.sharedPrompt,
    available_roles: ctx.specBoard.listRoles(), role_models: ctx.specBoard.roleModels(),
    team: ctx.get('specSwarm')?.summary(id) ?? null, ...catalog }
}

export function apply(ctx) {
  ctx.skills.registerProvider(ctx.specBoard.skillProvider)
  for (const [name, description, properties, required] of definitions) {
    ctx.tools.register({
      name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
      output: { schema: { type: 'object', properties: {}, additionalProperties: true },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
      async execute(args, exec) {
        if (!args || required.some(key => !args[key]) || Object.keys(args).some(key => !Object.hasOwn(properties, key))
          || (args.change_id !== undefined && (typeof args.change_id !== 'string' || !args.change_id.trim()))
          || (args.include_models !== undefined && typeof args.include_models !== 'boolean')
          || (args.shared_prompt !== undefined && (typeof args.shared_prompt !== 'string' || args.shared_prompt.length > 4000))) {
          throw new Error('Invalid arguments for ' + name)
        }
        exec.signal.throwIfAborted()
        const catalog = name === 'spec_context' && args.include_models !== false ? await modelCatalog(ctx) : undefined
        return ctx.specBoard.transact(run => collaborate(ctx, run, name, args, exec, catalog))
      },
    })
  }
}
