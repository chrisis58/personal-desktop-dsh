---
name: spec-checkpoint
description: Record an OpenSpec checkpoint for handover or resumption.
---

Use the injected Change context and `tasks.md`. For missing details use `spec_context(include_models=false)`. For teams, check `spec_swarm(action="board")` for open reviews and preserved worktrees. Record verified progress, remaining tasks and validation gaps.

For a Manager handover, ask the user to stop the active team with `/spec-swarm stop` and move this Manager to history. For an explicit archive request, the Manager runs `openspec-archive-change` and reports the verified archive path.
