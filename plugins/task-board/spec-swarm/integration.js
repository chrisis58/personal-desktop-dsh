// Role Library may be installed or reloaded while Spec Board is running.
export const policy = [
  'Spec Manager can use Spec Swarm after binding a Change and obtaining user approval to delegate. The root session is @coordinator. Use spec_swarm(action="status") to discover roles and teammates.',
  'Coordinator only: check status for supported reasoning efforts. Use spec_swarm(action="effort", reasoning_effort, reason) at phase boundaries when useful. Prefer lighter reasoning for routine dispatch and progress checks, stronger reasoning for planning, blockers and final review. Changes apply next step. Avoid switching for a single acknowledgement. Respect user preferences.',
  'The coordinator and writable workers decide whether to delegate within their assigned scope using spec_swarm(action="add", name, brief, role). Reuse workers. Give disjoint file and task ownership, dependencies and acceptance criteria. Use verifier mode for read-only review.',
  'Use spec_swarm_post with @mentions for handoffs and blockers. Use one shared tree. Report to your direct parent, who consolidates results. Report evidence once, end the turn while waiting, and do not poll or acknowledge acknowledgements.',
  'For OpenSpec, bind one approved Change in Spec Board. Edit only your assigned tasks.md lines by exact replacement, re-read after conflicts. Review a coherent batch once. Only @coordinator may archive, on explicit user request for that Change. Workers never archive.',
].join('\n')

export function integration(ctx, readState, resolveRoot) {
  const pending = new Map()
  const installed = new Map()
  let binding
  function eligible(agent) {
    if (!agent || agent.session.header.origin === 'subagent') return false
    const preset = ctx.agentPresets.composedPreset(agent.ctx) ?? agent.session.header.agentPreset
    return preset === 'spec-manager'
  }
  function memberFor(id, root) {
    if (!eligible(root)) return
    const state = readState(root.session)
    if (!state.enabled) return
    const starting = pending.get(id)
    if (starting?.rootId === root.id) return starting
    return Object.values(state.members).find(m => m.sessionId === id && m.state !== 'killed')
  }
  // Role Library can ask for an assignment synchronously during agent/created,
  // before startActivation returns or the new child is in agents.list().
  function membership(id) {
    const starting = pending.get(id)
    const agent = ctx.agents.get(id)
    if (!starting && agent?.session.header.origin !== 'subagent') return
    // A descendant's immediate creator is another worker. The Manager owns
    // the roster, including while a new activation has no runtime owner yet.
    const root = starting ? ctx.agents.get(starting.rootId) : resolveRoot(agent)
    const member = memberFor(id, root)
    if (member) return { root, member }
  }
  const roles = () => binding?.library.listRoles() ?? []
  const change = id => ctx.get('specBoard')?.swarmContext?.(id)
  ctx.inject(['roleLibrary'], scope => {
    const library = scope.roleLibrary
    scope.effect(() => {
      const handle = library.assign('spec-swarm', id => {
        const member = membership(id)?.member
        return member?.roleName ? [{ role: member.roleName, context: member.changeId || member.name }] : []
      })
      binding = { library, handle }
      return () => {
        if (binding?.handle === handle) binding = undefined
        handle.dispose()
      }
    })
  })
  ctx.systemPrompt.context({
    name: 'spec-swarm:change', order: 505, interpolate: false,
    text({ session }) {
      if (!session) return ''
      const link = membership(session.id)
      if (!link?.member.changeId) return ''
      const current = change(link.root.id)
      if (current?.change_id !== link.member.changeId) return 'The original Change is unavailable or reassigned. Stop and report to @coordinator.'
      return 'Current Spec Board Change and shared instructions:\n' + JSON.stringify(current)
    },
  })
  ctx.provide('specSwarm', {
    parent(id) { return membership(id)?.root.id },
    summary(id) {
      const root = ctx.agents.get(id)
      if (!eligible(root)) return
      const state = readState(root.session)
      if (!state.enabled) return
      return { title: state.title, members: Object.values(state.members).filter(m => m.state !== 'killed')
        .map(({ name, parent, roleName, role, state, changeId }) => ({ name, parent, role: roleName || role, mode: role, state, changeId })) }
    },
  })
  return {
    eligible, roles, change,
    participates: (agent, root) => agent.id === root.id || !!memberFor(agent.id, root),
    finished(id) {
      const progress = change(id)?.progress
      return !!progress?.total && progress.done === progress.total
    },
    resolveRole(args) {
      const key = args.role?.trim().toLowerCase()
      const entry = key && roles().find(r => r.name.toLowerCase() === key)
      if (key && !entry && !['worker', 'verifier', 'monitor'].includes(key)) {
        throw new Error('Unknown Role Library role. Check spec_swarm status or omit role for a basic worker.')
      }
      const role = args.mode ?? (entry ? (key === 'reviewer' ? 'verifier' : 'worker') : key || 'worker')
      const model = entry?.default_model
      const selection = model && { provider: model.provider, model: model.model, reasoningEffort: model.reasoning_effort }
      return { role, roleName: entry?.name || '', selection }
    },
    reserve(id, rootId, name, role, roleName, changeId) {
      pending.set(id, { rootId, name, role, roleName, changeId, state: 'working' })
    },
    release: id => pending.delete(id),
    pending: id => pending.get(id),
    observe(id, state) { if (pending.has(id)) pending.get(id).state = state },
    initialState: id => pending.get(id)?.state ?? 'working',
    refresh: () => binding?.handle.refresh(),
    install(definitions, register, command) {
      function remove(agent) {
        const disposers = installed.get(agent)
        installed.delete(agent)
        for (const dispose of disposers ?? []) dispose()
      }
      function attach(agent) {
        if (installed.has(agent)) return
        const root = eligible(agent)
        if (!root && !membership(agent.id)) return
        const disposers = []
        installed.set(agent, disposers)
        try {
          if (root) disposers.push(agent.ctx.get('commands').register(command))
          const tools = agent.ctx.get('tools')
          for (const { tool, when } of definitions) {
            disposers.push(register({ tools }, tool, () => when({ agent })))
          }
        } catch (error) {
          remove(agent)
          console.warn('Spec Swarm: agent scope unavailable', error.message)
        }
      }
      ctx.on('agent/created', ({ agent }) => attach(agent))
      ctx.on('agent/disposed', ({ agent }) => remove(agent))
      for (const agent of ctx.agents.list()) attach(agent)
      ctx.effect(() => () => {
        for (const agent of installed.keys()) remove(agent)
        pending.clear()
      })
    },
  }
}
