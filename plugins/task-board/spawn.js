// Read the effective session preset, never the global default or a tool argument.
export function currentPermission(ctx, session) {
  if (!session) return null
  try { return ctx.get('permissionPresets')?.current(session) ?? null }
  catch { return null }
}

// "custom" is a display value, not a selectable preset. DSH pins both
// settings on session creation. Refuse to guess a missing value.
function customPolicy(ctx, session) {
  const mode = ctx.get('sandboxPolicy')?.overrideOf(session)
  const policy = ctx.get('approval')?.overrideOf(session)
  if (!['read-only', 'workspace-write', 'danger-full-access'].includes(mode) ||
    !['ask', 'never'].includes(policy)) throw new Error('Cannot read custom sandbox and approval policy.')
  return { mode, policy }
}

function inherit(ctx, presets, session, permission, custom) {
  if (custom) {
    // DSH's delegation events carry only persistent mode/policy. No approval
    // decisions, temporary grants, or extra writable roots are transferred.
    session.append('sandbox/mode', { mode: custom.mode, source: 'delegation' })
    session.append('approval/policy', { policy: custom.policy, source: 'delegation' })
    const actual = customPolicy(ctx, session)
    if (actual.mode !== custom.mode || actual.policy !== custom.policy) throw new Error('Policy mismatch')
  } else {
    // This also runs DSH's Auto admission check before changing any settings.
    presets.set(session, permission)
  }
  if (presets.current(session) !== permission) throw new Error('Permission preset mismatch')
}

export async function createWorker(ctx, workspace, preset, selection, caller) {
  const registry = ctx.workspaceRegistry
  const existing = new Set(registry.archivedSessionIds)
  for (const ws of registry.list()) {
    for (const id of ws.sessionIds ?? ws.getSessionHeaders().map(header => header.id)) existing.add(id)
  }
  for (const agent of ctx.agents.list()) existing.add(agent.id)
  const presets = ctx.get('permissionPresets')
  const parent = ctx.agents.get(caller)?.session
  const permission = currentPermission(ctx, parent)
  if (!permission) throw new Error('Cannot read Planner permissions. No session created.')
  const custom = permission === 'custom' ? customPolicy(ctx, parent) : undefined
  // Omitting sessionId requests a fresh session and forbids named blank reuse.
  const { sessionId } = await ctx.sessionController.create({ workspaceId: workspace.id, agentPreset: preset })
  if (!sessionId || existing.has(sessionId)) throw new Error('Expected a new session. No model or membership changed.')
  const agent = ctx.agents.get(sessionId)
  try {
    if (agent?.id !== sessionId || agent.session?.id !== sessionId || agent.session === parent) {
      throw new Error('New session unavailable')
    }
    inherit(ctx, presets, agent.session, permission, custom)
  } catch {
    throw new Error('Session ' + sessionId + ' was created but Planner permissions could not be verified. ' +
      'No message sent. Check its permissions and model before using spec_assign. Do not recreate it.')
  }
  // SessionController.selectModel also saves the global default. Only set
  // the new agent's local selection, before linking or sending anything.
  if (selection) {
    try {
      agent.model.select(selection)
    } catch {
      throw new Error('Session ' + sessionId + ' was created but its model could not be set. No message sent. Check it before using spec_assign. Do not recreate it.')
    }
  }
  return { sessionId, permission }
}
