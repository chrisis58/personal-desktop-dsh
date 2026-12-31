const coordinatorHint = 'Spec Swarm is active. You are @coordinator. On resume, use the spec-swarm skill and check existing assignments before dispatch.'

export const workerPolicy = [
  'Report evidence once to your direct parent. Only writable workers may delegate within their assigned scope. Reuse workers or use spec_swarm(action="add", name, brief, role) for disjoint work.',
  'Only @coordinator may archive, on explicit user request for that Change. Workers never archive.',
  'Use spec_swarm_post with @mentions for handoffs and blockers. End the turn while waiting. Do not poll or acknowledge acknowledgements.',
  'Edit only assigned tasks.md lines by exact replacement. Re-read after conflicts. Review coherent batches once.',
].join('\n')

// Role Library may be installed or reloaded while Spec Board is running.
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
    if (starting?.rootId === root.id && starting.teamEpoch === state.teamEpoch) return starting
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
      const agent = ctx.agents.get(session.id)
      if (eligible(agent)) {
        return readState(agent.session).enabled && change(agent.id)?.change_id ? coordinatorHint : ''
      }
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
    reserve(id, root, name, role, roleName, changeId) {
      pending.set(id, { rootId: root.id, teamEpoch: readState(root.session).teamEpoch,
        name, role, roleName, changeId, state: 'working' })
    },
    release: id => pending.delete(id),
    pending: id => pending.get(id),
    observe(id, state, quota) {
      const member = pending.get(id)
      if (member) Object.assign(member, { state, quota })
    },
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
      // DSH recomposes an empty conversation in place. It doesn't fire
      // agent/created again when its user selects Spec Manager.
      ctx.on('agent-preset/selected', (id, preset) => {
        const agent = ctx.agents.get(id)
        if (!agent || agent.session.header.origin === 'subagent') return
        if (preset === 'spec-manager') return attach(agent)
        if (!installed.has(agent)) return
        remove(agent)
        for (const child of installed.keys()) {
          if (child.session.header.origin === 'subagent' && resolveRoot(child) === agent) remove(child)
        }
        binding?.handle.refresh()
      })
      for (const agent of ctx.agents.list()) attach(agent)
      ctx.effect(() => () => {
        for (const agent of installed.keys()) remove(agent)
        pending.clear()
      })
    },
  }
}
