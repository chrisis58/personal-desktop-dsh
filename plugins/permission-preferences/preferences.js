export const modes = ['read-only', 'workspace-write', 'auto', 'danger-full-access']

function ordinary({ header }) {
  return header.origin === undefined && header.parentSession === undefined &&
    (header.delegationDepth ?? 0) === 0
}

export function install(ctx, config) {
  // Only a successful user /permission command (including the composer picker)
  // counts. Preset events alone also fire on startup and official plugin unload.
  const commands = new WeakMap()
  let pending
  ctx.on('session/event', (session, { type, data }) => {
    if (type === 'command/run') {
      if (data.name !== 'permission' || data.source?.kind !== 'user' ||
          config.mode.get() !== 'remember' || !ordinary(session)) return
      const mode = data.args?.trim()
      if (!modes.includes(mode)) return
      if (!commands.has(session)) commands.set(session, new Map())
      commands.get(session).set(data.commandId, mode)
      return
    }
    if (type !== 'command/done') return
    const active = commands.get(session)
    const mode = active?.get(data.commandId)
    if (!mode) return
    active.delete(data.commandId)
    if (data.kind !== 'success' || config.mode.get() !== 'remember' ||
        ctx.permissionPresets.current(session) !== mode || (pending?.mode ?? config.last.get()) === mode) return
    return remember(mode)
  })

  async function remember(mode) {
    // The editor serializes profile writes. Use the latest choice immediately
    // even if another session opens before the config mirror catches up.
    const selection = { mode }
    pending = selection
    try {
      const editor = ctx.get('configEditor')
      if (!editor || !ctx.fiber.entry) throw new Error('Configuration is read-only')
      await editor.edit(ctx.fiber.entry, current => ({ ...current, last: mode }))
    } catch (error) {
      ctx.logger.warn('Permission Preferences: could not persist the last selection', error)
    } finally {
      if (pending === selection) pending = undefined
    }
  }

  // The built-in service pins its configured default with prepend: true.
  ctx.on('agent/created', ({ agent: { session }, source, signal }) => {
    if (source !== 'startup' || signal?.aborted || !ordinary(session) ||
        session.firstLiveSeq !== 0 || session.header.isSeeded !== false) return
    const presets = ctx.permissionPresets
    if (presets.current(session) !== presets.defaultPreset) return
    const mode = config.mode.get()
    const target = mode === 'remember' ? pending?.mode ?? config.last.get() ?? 'auto' : mode
    if (!modes.includes(target) || !presets.names.includes(target)) {
      ctx.logger.warn('Permission Preferences: preset unavailable, keeping the DSH default', target)
      return
    }
    // Never emulate Auto by changing sandbox or approval flags directly.
    if (target !== presets.defaultPreset) presets.set(session, target)
  })
}
