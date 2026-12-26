---
name: spec-dispatch
description: Delegate a bounded implementation or verification slice to Spec Swarm.
---

Check the bound Change and use spec_swarm(action="status") for roles, capacity and current work. Use spec_context for model choices only if overriding role defaults. Once authorized, reuse a worker via spec_swarm_post with @name, or call spec_swarm(action="add", name, brief, role). Include exact task IDs, owned files, dependencies, acceptance tests and reporting target. Writable workers may delegate independent parts of their scope within DSH depth and capacity limits. Prefer direct work when coordination would cost more. Workers report to their parent. The Manager consolidates results for the user.
