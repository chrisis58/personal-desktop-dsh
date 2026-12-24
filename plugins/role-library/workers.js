// One overlay per live agent. Assignment sources own their durable records.
// Read them again on creation, on source changes and before the next step.
export function installWorkers(ctx, assignments, sets, parentOf) {
  const workers = new Map()
  let closed = false
  function remove(agent) {
    const current = workers.get(agent.id)
    if (current?.agent !== agent) return
    workers.delete(agent.id)
    current.allowed.clear()
    current.dispose()
  }

  function provider(agent, worker, control) {
    worker.invalidate = control.invalidate
    const name = 'local-role-library'
    const originals = new WeakMap()
    return {
      name,
      async list(options) {
        if (options.host !== undefined || control.signal.aborted) return []
        // A nearer scope overrides even a higher-priority parent. Rank alone
        // only protects native providers registered in this exact scope.
        const inherited = await ctx.skills.snapshot({ ...options, scope: parentOf(agent) })
        const seen = new Set(inherited.skills.map(skill => skill.name))
        const candidates = []
        let complete = inherited.complete
        for (const [id, names] of worker.allowed) {
          const set = sets.get(id)
          if (!set) continue
          try {
            const result = await set.provider.list(options)
            if (result.complete === false) complete = false
            for (const item of result.candidates ?? result) {
              if (!names.has(item.name) || seen.has(item.name)) continue
              const candidate = { ...item, provider: name, rank: Number.MAX_SAFE_INTEGER }
              originals.set(candidate, { set, item })
              candidates.push(candidate)
              seen.add(item.name)
            }
          } catch (error) {
            options.signal?.throwIfAborted()
            console.warn('Role Library: skill set unavailable', id, error.message)
            complete = false
          }
        }
        return { candidates, complete }
      },
      async get(candidate, options) {
        const ref = originals.get(candidate)
        if (!ref || control.signal.aborted || sets.get(ref.set.id) !== ref.set ||
          !worker.allowed.get(ref.set.id)?.has(candidate.name)) return
        const loaded = await ref.set.provider.get(ref.item, options)
        return loaded && { ...loaded, provider: name, rank: candidate.rank }
      },
    }
  }

  function sync(agent, force = false) {
    if (closed) return
    try {
      const current = workers.get(agent.id)
      if (current && current.agent !== agent) remove(current.agent)
      const allowed = new Map()
      for (const { role } of assignments(agent.id)) {
        for (const { source, name } of role.skills) {
          if (!sets.has(source)) continue
          if (!allowed.has(source)) allowed.set(source, new Set())
          allowed.get(source).add(name)
        }
      }
      if (!allowed.size) return remove(agent)
      const key = JSON.stringify([...allowed].map(([id, names]) => [id, [...names]]))
      if (current?.agent === agent) {
        if (force || key !== current.key) {
          Object.assign(current, { key, allowed })
          current.invalidate()
        }
        return
      }
      // The agent loop doesn't inject skills. Resolve it on the agent context
      // so the provider remains scoped to this session.
      const skills = agent.ctx.get('skills')
      if (!skills) throw new Error('Skill registry unavailable in the agent scope')
      const worker = { agent, allowed, key }
      worker.dispose = skills.registerProvider(control => provider(agent, worker, control))
      workers.set(agent.id, worker)
    } catch (error) {
      remove(agent)
      console.warn('Role Library: failed to mount Worker skills for session', agent.id, error)
    }
  }

  ctx.on('agent/created', ({ agent }) => sync(agent))
  ctx.on('agent/disposed', ({ agent }) => remove(agent))
  ctx.on('agent/pre-step', async ({ agent }, next) => {
    sync(agent)
    return next()
  })
  ctx.effect(() => () => {
    closed = true
    for (const { agent } of workers.values()) remove(agent)
  }, 'role-library: Worker scopes')
  return (force = false) => {
    if (!closed) for (const agent of ctx.agents.list()) sync(agent, force)
  }
}
