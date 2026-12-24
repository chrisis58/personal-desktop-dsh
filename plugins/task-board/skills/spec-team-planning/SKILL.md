---
name: spec-team-planning
description: 为已有 OpenSpec Change 设计分工、任务依赖、验收标准和通讯方向。适用于讨论如何组队或调整职责，提案探索用 openspec-explore。
---

若用户已开启 `/swarm`，先用 `spec_assign` 将自己作为 Planner 关联到单个 Change，用 `spec_context` 确认 swarm 和共享提示词。当前 Planner 直接担任协调者，先检查已有成员。按互不重叠的文件与依赖拆分，默认少量并发，优先复用成员，不创建第二层协调者。只精确替换各自负责的 tasks.md 条目。 以下独立会话流程仅用于未开启 Swarm 的情况。

# 规划协作

确认工作区和未归档的 Change ID。阅读 `openspec/changes/<id>/` 下的 proposal、相关 specs、design 和 tasks.md。用 `spec_context({change_id})` 查看已有分工。若缺少可执行清单，先说明缺口，按项目的 OpenSpec 流程补齐后再分配。

- 从未完成项中提取编号、前置条件和验收证据。保留原编号，未编号时引用原文。标出可以并行的工作和必须串行的修改，避免多人同时改同一段代码。
- 优先复用合适的普通会话。小变更可由一名 Developer 完成。需要独立审查时，给 Reviewer 明确检查范围和退回条件。每项实施工作指定一名负责人。
- 区分全员共享的约束和各成员的具体指令。列出谁在什么条件下联系谁，包括反馈和最终汇报的方向。

给用户一份简短分工表，列出成员、任务、依赖和验收方式，并指出需要决策的事项。仅讨论时保持只读。用户要求配置或派发时，加载 `spec-dispatch`，沿用已确认的分工。
