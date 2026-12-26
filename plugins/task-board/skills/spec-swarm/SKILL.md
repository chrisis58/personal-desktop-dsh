---
name: spec-swarm
description: Coordinate parallel implementation or independent review with Spec Swarm on a bound OpenSpec Change.
---

As `@coordinator`, use `spec_swarm(action="status")` for the roster, roles and capacity. On resume, recover assignments from `spec_swarm(action="board")`.

## Dispatch with `spec_swarm`

The first `add` starts the team. Workers share the working directory by default. Assign exclusive file and checklist ownership. Update assigned `tasks.md` lines by exact replacement, re-reading after conflicts.

```json
{"action":"add","name":"api","brief":"Implement 2.1 in src/import.ts and tests/import.test.ts. Run the import tests, update 2.1 and report to @coordinator."}
```

`mode="verifier"` provides read-only review. A registered `role` adds its skills and model defaults.

```json
{"action":"add","name":"review","role":"Reviewer","mode":"verifier","brief":"Use openspec-verify-change to check 2.1 against the import spec. Send one report with evidence and gaps to @coordinator."}
```

## Reuse workers with `spec_swarm_post`

An `@name` mention wakes that member. End the turn while waiting for replies. A mention of `@coordinator` wakes you.

```json
{"message":"@api Address the empty-file finding from the review of 2.1 and rerun the import tests."}
```

Use `spec_context` to list available models for an override. To adjust your own reasoning on the same model from the next step, use `spec_swarm(action="effort", reasoning_effort, reason)`.
