// Suggested initial settings only. The Role Library owns subsequent edits.
export const roleTemplates = [
  ['Planner', 'Clarify scope and acceptance criteria, coordinate dependencies and summarize decisions.'],
  ['Developer', 'Implement the agreed scope and verify it with relevant tests.'],
  ['Reviewer', 'Review correctness, regressions and conformance to the specification.'],
  ['Tester', 'Check scenarios, edge cases and coverage gaps.'],
  ['Designer', 'Review user flows, interaction states and accessibility.'],
  ['Architect', 'Assess design, dependencies, compatibility and tradeoffs.'],
].map(([name, focus]) => ({
  name, focus, skills: ['openspec-explore', 'openspec-verify-change',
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
