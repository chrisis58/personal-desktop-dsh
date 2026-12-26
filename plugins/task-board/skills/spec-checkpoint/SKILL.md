---
name: spec-checkpoint
description: Record progress, verify delivery and prepare a handover or archive.
---

Compare spec_context(include_models=false), tasks.md and actual tests. For team work also check spec_swarm(action="board"). Reconcile unfinished work, unresolved reviews, preserved worktrees and validation gaps. Summarize evidence and next steps. Do not mark unchecked work complete. For a handover ask the user to stop any active team with /spec-swarm stop and move this Manager to history.

Completion alone does not authorize archiving. When the user explicitly requests or confirms archiving this Change, the Manager runs openspec-archive-change and reports the verified archive path. Reuse the user's decisions. Ask only about outstanding issues such as unsynced specs or unfinished tasks.
