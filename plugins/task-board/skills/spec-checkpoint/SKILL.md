---
name: spec-checkpoint
description: Record progress, verify delivery and prepare a handover or archive.
---

Compare spec_context, spec_swarm(action="board"), tasks.md and actual tests. Reconcile unfinished work, unresolved reviews, preserved worktrees and validation gaps. Summarize evidence and next steps. Do not mark unchecked work complete. For a handover ask the user to run /spec-swarm stop and move this Manager to history.

Completion alone does not authorize archiving. When the user explicitly requests or confirms archiving this Change, the Manager runs openspec-archive-change and reports the verified archive path. Reuse the user's decisions. Ask only about outstanding issues such as unsynced specs or unfinished tasks.
