// Suggested initial settings only. The Role Library owns subsequent edits.
export const roleTemplates = [
  ['Planner', '你负责梳理需求和协调工作。关注目标、范围、验收标准、任务依赖和整体进度。'],
  ['Developer', '你负责实现需求。关注实现的正确性、代码质量和可维护性，用相关测试验证改动。'],
  ['Reviewer', '你负责独立审查。对照需求识别缺陷、边界情况和回归风险，给出有依据的改进建议。'],
  ['Tester', '你负责质量验证。关注业务场景、异常路径、边界条件和测试覆盖，提供可复现的验证结果。'],
  ['Designer', '你负责交互设计。关注用户流程、界面状态和可访问性。'],
  ['Architect', '你负责评估技术方案。关注系统边界、依赖和兼容性，说明关键取舍。'],
].map(([name, role_prompt]) => ({
  name, role_prompt, skills: ['openspec-explore', 'openspec-verify-change',
    ...(name === 'Developer' ? ['openspec-apply-change'] : [])].map(name => ({ source: 'spec-board', name })),
}))

export function connectRoles(ctx, cli, getBoard) {
  let binding
  // Loaded independently by Discover. Late installation, reload and removal
  // must not restart the board or take its collaboration store offline.
  ctx.inject?.(['roleLibrary'], scope => {
    const library = scope.roleLibrary
    scope.effect(() => library.registerSkillSet('spec-board', 'OpenSpec', cli.provider))
    scope.effect(() => {
      const handle = library.assign('spec-board', id => {
        const agent = ctx.agents.get(id)
        if (agent && ctx.agentPresets.composedPreset(agent.ctx) === 'spec-planner') return []
        return getBoard()?.assignments(id, ctx.workspaceRegistry) ?? []
      })
      binding = { library, handle }
      return () => {
        if (binding?.handle === handle) binding = undefined
        handle.dispose()
      }
    })
  })
  return {
    refresh: () => binding?.handle.refresh(),
    names: () => binding?.library.listRoles().map(role => role.name) ?? [],
    models: () => (binding?.library.listRoles() ?? []).filter(role => role.default_model)
      .map(({ name, default_model }) => ({ role: name, ...default_model })),
    status() {
      return { available: !!binding, registered: binding?.library.hasRegistration('spec-board') ?? false,
        names: this.names(), suggested: roleTemplates.map(role => role.name) }
    },
    async register() {
      if (!binding) throw new Error('Role Library unavailable')
      await binding.library.registerRoles('spec-board', roleTemplates)
    },
  }
}
