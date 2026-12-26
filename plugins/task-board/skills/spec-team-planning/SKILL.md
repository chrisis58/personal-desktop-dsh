---
name: spec-team-planning
description: Choose solo work or Spec Swarm and plan ownership and sequencing for a bound OpenSpec Change.
---

Read the proposal, design, specs and tasks. If necessary use spec_bind on the approved on-disk Change. Use spec_context(include_models=false) to check current work and team membership.

Honor the user's choice of solo work or Spec Swarm. Otherwise decide before implementation and reassess when dependencies, risk or available work change. Work directly when tasks are small, sequential or touch the same files. Choose Spec Swarm when independent work can proceed in parallel or a separate review is worth the coordination cost. No separate team approval is needed.

For Swarm, reuse existing assignments and add only the workers needed now. Identify dependencies, test checkpoints and exclusive file ownership. Keep durable constraints in shared_prompt, never transient assignments or credentials.
