---
name: spec-dispatch
description: Delegate a bounded implementation or verification slice to Spec Swarm.
---

In solo mode, do the work directly. For Spec Swarm, check the bound Change and use spec_swarm(action="status") for roles, capacity and current work. Use spec_context for model choices only if overriding role defaults.

Reuse a suitable worker via spec_swarm_post with @name, or call spec_swarm(action="add", name, brief, role). The first add starts the team. Include exact task IDs, owned files, dependencies, acceptance tests, reporting target and any user limits on delegation. Writable workers may delegate independent parts of their scope within those limits and DSH depth and capacity limits. Workers report to their parent. The Manager consolidates results for the user.
