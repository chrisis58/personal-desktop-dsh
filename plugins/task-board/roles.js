// Suggested initial settings only. The Role Library owns subsequent edits.
export const roleTemplates = [
  ['Developer', 'developer', 'blue', '你负责实现需求。关注实现的正确性、代码质量和可维护性，用相关测试验证改动。'],
  ['Reviewer', 'reviewer', 'teal', '你负责独立审查。对照需求识别缺陷、边界情况和回归风险，给出有依据的改进建议。'],
  ['Tester', 'tester', 'orange', '你负责质量验证。关注业务场景、异常路径、边界条件和测试覆盖，提供可复现的验证结果。'],
  ['Designer', 'designer', 'pink', '你负责交互设计。关注用户流程、界面状态和可访问性。'],
  ['Architect', 'architect', 'teal', '你负责评估技术方案。关注系统边界、依赖和兼容性，说明关键取舍。'],
].map(([name, icon, color, role_prompt]) => ({
  name, role_prompt, defaultAppearance: { icon, color },
  skills: ['openspec-explore', 'openspec-verify-change',
    ...(name === 'Developer' ? ['openspec-apply-change'] : [])].map(name => ({ source: 'spec-board', name })),
}))

export function connectRoles(ctx, cli) {
  let binding
  // Loaded independently by Discover. Late installation, reload and removal
  // must not restart the board or take its collaboration store offline.
  ctx.inject?.(['roleLibrary'], scope => {
    const library = scope.roleLibrary
    scope.effect(() => library.registerSkillSet('spec-board', 'OpenSpec', cli.provider, {
      icon: 'layers-outline', color: 'violet',
    }))
    scope.effect(() => {
      binding = { library }
      return () => {
        if (binding?.library === library) binding = undefined
      }
    })
  })
  return {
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
