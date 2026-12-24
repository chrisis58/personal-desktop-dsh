---
name: spec-dispatch
description: Delegate a bounded implementation or verification slice to Spec Swarm.
---

Use spec_context and spec_swarm(action="status") to check binding, roles, capacity, models and current work. Once authorized, reuse a worker via spec_swarm_post with @name, or call spec_swarm(action="add", name, brief, role). Include exact task IDs, owned files, dependencies, acceptance tests and reporting target. Honor role defaults unless overridden. Edit assigned tasks.md lines by exact replacement and reread after conflicts. Writable workers may delegate independent parts of their own scope within the DSH depth and shared capacity limits. Prefer direct work when coordination would cost more. Report to the direct parent, who consolidates the results. End the turn while waiting.
