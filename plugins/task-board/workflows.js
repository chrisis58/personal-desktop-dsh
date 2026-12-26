// Official bodies stay in the workspace or the installed CLI. Only the selected
// shortcut is expanded, using the same scoped lookup as DSH's skill tool.
export const workflows = {
  explore: { skill: 'openspec-explore', description: '只读讨论需求、范围和验收标准' },
  propose: { skill: 'openspec-propose', description: '根据已确认的方案创建变更并绑定本会话',
    guidance: 'After creating the Change, bind this session with spec_bind and verify the returned change_id.' },
  update: { skill: 'openspec-update-change', description: '修订当前变更的规划文档',
    guidance: 'Preserve completed checklist items when revising the plan.' },
  apply: { skill: 'openspec-apply-change', description: '开始或继续实施当前变更' },
  verify: { skill: 'openspec-verify-change', description: '只读核对实现、规格和任务清单',
    guidance: 'Perform a read-only review. Report evidence, gaps and unverified items.' },
  sync: { skill: 'openspec-sync-specs', description: '核对增量规格，确认后同步到主规格',
    guidance: 'Show the deltas and conflicts. Apply the sync after user confirmation.' },
  archive: { skill: 'openspec-archive-change', description: '检查完成情况和规格同步状态，归档当前变更',
    guidance: 'An explicit /opsx-archive request authorizes archiving this Change. Resolve outstanding tasks, verification gaps and spec sync decisions first. When clear, perform the archive and report its verified path.' },
}

export function managerWorkspace(ctx, id) {
  const registry = ctx.workspaceRegistry
  const workspace = id && registry.list().find(item => item.getSessionHeaders().some(header =>
    header.id === id && ctx.specBoard.isManager(header)))
  if (!workspace || registry.archivedSessionIds.includes(id)) throw new Error('Use a live Spec Manager session')
  return workspace
}

function missing(unbound) {
  return unbound ? '当前会话未绑定活动变更。请在上下文卡片中绑定已有变更，或用 /opsx-propose 创建变更。'
    : '当前会话未绑定活动变更。变更可能已归档、已移交或目录已移走，请在规格看板查看。'
}

function shortcutProvider(ctx) {
  const name = 'spec-board-opsx'
  const candidates = Object.entries(workflows).map(([action, flow]) => ({
    name: 'opsx-' + action, description: flow.description, locator: action,
    provider: name, source: 'bundled', rank: 600,
    invocation: { modelInvocable: false, userInvocable: true },
  }))
  return {
    name,
    async list({ host }) { return host === undefined ? candidates : [] },
    async get(candidate, options) {
      const action = candidate.locator
      const { skill, guidance } = workflows[action]
      const id = options.scope?.id
      const reply = content => ({ ...candidate, content })
      let binding
      try { binding = await ctx.specBoard.inspectManager(id, managerWorkspace(ctx, id)) }
      catch (error) { return reply('Report this Spec Board lookup failure and ask the user to check the session. ' + error.message) }
      const { task, unbound } = binding
      if (action === 'propose' && !unbound) {
        return reply('This Manager already belongs to a Change. Suggest opening a new Spec Manager for a new proposal.')
      }
      if (!task && !['explore', 'propose'].includes(action)) return reply('Tell the user how to resolve the missing binding. ' + missing(unbound))
      const target = task && 'Use the explicitly bound OpenSpec Change ' + task.changeId + '.'
      const original = await ctx.skills.get(skill, options)
      if (!original || (original.invocation?.userInvocable === false && original.provider !== 'spec-board-openspec')) {
        if (action === 'verify' && !original) return reply([target, guidance, 'Review the Change documents and implementation directly.'].join('\n'))
        return reply('Report that ' + skill + ' is unavailable for this workspace and ask the user to check OpenSpec setup.')
      }
      return { ...candidate, resourceBase: original.resourceBase,
        content: [target, guidance, original.content].filter(Boolean).join('\n\n') }
    },
  }
}

function statusText({ changeId, artifacts, progress }) {
  const { done, total } = progress
  const phase = !total ? '规划中' : !done ? '待实施' : done === total ? '待归档' : '实施中'
  const docs = ['proposal', 'design', 'tasks'].map(key => key + '.md ' + (artifacts[key] ? '✓' : '缺失'))
  return [changeId + ' · ' + phase, total ? '任务 ' + done + '/' + total : '暂无任务清单项',
    ...docs, '增量规格 ' + (artifacts.specs ?? '读取失败')].join('\n')
}

export function registerWorkflows(ctx) {
  ctx.skills.registerProvider(control => ctx.specBoard.skillProvider(control, true))
  ctx.skills.registerProvider(() => shortcutProvider(ctx))
  for (const [name, description] of [
    ['opsx-status', '查看当前变更的进度和文档状态'],
    ['opsx-validate', '用 OpenSpec 严格校验当前变更'],
  ]) {
    ctx.commands.register({
      name, description,
      async handler({ agent, rawInput, signal }) {
        if (rawInput.trim()) return { kind: 'error', text: '用法 /' + name + '（使用当前绑定，无需参数）' }
        try {
          signal.throwIfAborted()
          const workspace = managerWorkspace(ctx, agent.id)
          const { task, unbound } = await ctx.specBoard.inspectManager(agent.id, workspace, name === 'opsx-status')
          signal.throwIfAborted()
          if (!task) return { kind: 'error', text: missing(unbound) }
          if (name === 'opsx-status') return { kind: 'success', text: statusText(task) }
          const output = await ctx.specBoard.validate(workspace.path, task.changeId, signal)
          return { kind: 'success', text: output || task.changeId + ' 严格校验通过' }
        } catch (error) {
          return { kind: 'error', text: signal.aborted ? '命令已取消' : error.message || String(error) }
        }
      },
    })
  }
}
