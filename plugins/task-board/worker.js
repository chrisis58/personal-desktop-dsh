// Only the CLI fallback is filtered. Project and user skills keep their normal
// precedence. Roles are per Change, while the DSH skill catalog is per Agent.
const guidance = new Map([
  ['developer', 'Use openspec-apply-change for assigned items only. Test the changes, then mark only verified items in tasks.md. Report evidence and blockers.'],
  ['reviewer', 'Use openspec-verify-change if available. Independently compare the diff and tests with the specs, design and tasks. Report findings with locations. Leave code and checkboxes unchanged by default.'],
  ['tester', 'Derive tests from spec scenarios. Use openspec-verify-change if available, run relevant checks and report expected vs actual results and coverage gaps. Do not mark tasks complete by default.'],
  ['architect', 'Use openspec-explore to assess design, dependencies, compatibility and tradeoffs. Recommend changes before editing.'],
  ['designer', 'Use openspec-explore to check user flows, interaction states and accessibility against the specs. Recommend changes before editing.'],
  ['planner', 'Clarify scope and acceptance criteria. Coordinate dependencies, verify progress and summarize decisions. Leave acceptance and archiving to the user.'],
])

export function roleGuidance(role) {
  return guidance.get(role.toLowerCase()) ??
    'Follow the assigned responsibilities. Clarify unclear scope before modifying files. Report evidence and blockers.'
}

function workerSkills(roles) {
  const names = new Set(['openspec-explore', 'openspec-verify-change'])
  if (roles.some(role => role.toLowerCase() === 'developer')) names.add('openspec-apply-change')
  return names
}

export function installWorkers(ctx, cli, getBoard, refresh) {
  const workers = new Map()
  let closed = false
  function remove(agent) {
    const worker = workers.get(agent.id)
    if (worker?.agent !== agent) return
    workers.delete(agent.id)
    worker.allowed.clear()
    worker.dispose()
  }

  function sync(agent) {
    if (closed) return
    try {
      const previous = workers.get(agent.id)
      if (previous && previous.agent !== agent) remove(previous.agent)
      const roles = getBoard()?.roles(agent.id, ctx.workspaceRegistry)
      if (!roles?.length || ctx.agentPresets.composedPreset(agent.ctx) === 'spec-planner') {
        remove(agent)
        return
      }
      const allowed = workerSkills(roles)
      const current = workers.get(agent.id)
      if (current) {
        if (allowed.size !== current.allowed.size || [...allowed].some(name => !current.allowed.has(name))) {
          current.allowed = allowed
          current.invalidate()
        }
        return
      }
      const worker = { agent, allowed }
      worker.dispose = agent.ctx.skills.registerProvider(control => {
        worker.invalidate = control.invalidate
        const source = cli.provider(control)
        return {
          name: source.name,
          async list(options) {
            return (await source.list(options)).filter(item => worker.allowed.has(item.name))
          },
          async get(item, options) {
            if (worker.allowed.has(item.name)) return source.get(item, options)
          },
        }
      })
      workers.set(agent.id, worker)
    } catch (error) {
      remove(agent)
      console.warn('Spec Board: Worker skills unavailable', error)
    }
  }

  // Creation may precede spec_spawn's durable save. Never wait for the
  // catalog queue from agent/created, since spawn itself holds that queue.
  ctx.on('agent/created', ({ agent }) => { sync(agent) })
  ctx.on('agent/disposed', ({ agent }) => { remove(agent) })
  ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
    // Catch external archive operations even while the board is closed.
    const linked = messages.length && getBoard()?.linkedWorkspaces(agent.id)
    if (linked?.size) {
      await refresh(linked).catch(error => console.warn('Spec Board: Worker refresh unavailable', error))
    }
    sync(agent)
    return next()
  })
  ctx.effect(() => () => {
    closed = true
    for (const { agent } of workers.values()) remove(agent)
  }, 'task-board: Worker scopes')
  return () => {
    if (!closed) for (const agent of ctx.agents.list()) sync(agent)
  }
}
