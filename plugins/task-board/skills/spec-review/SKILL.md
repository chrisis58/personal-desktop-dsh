---
name: spec-review
description: Verify a coherent OpenSpec batch directly or arrange independent read-only review.
---

Check spec_context(include_models=false) for the Change and existing workers. Prefer openspec-verify-change when available. In solo mode, verify directly and identify the result as a self-review.

For independent review in Spec Swarm, reuse a verifier or add one via spec_swarm(action="add", mode="verifier", name, brief), using Reviewer if registered. Request evidence against the specs, tests, regressions and unverified gaps. Ask for one report to @coordinator via spec_swarm_post. Return actionable findings to the owner and recheck only affected paths.
