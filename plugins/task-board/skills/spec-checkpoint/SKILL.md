---
name: spec-checkpoint
description: 只读汇总 OpenSpec Change 进度、成员动态、阻塞项和验收准备情况。适用于询问进展、检查交付证据或判断能否归档。
---

若用户已开启 `/swarm`，只读检查当前 Planner 关联的 Change，用 `spec_context` 确认 swarm 和共享提示词。用 swarm 的 status 和 board 对照 tasks.md 核对进度，明确阻塞、下一步和负责人。等待时结束本轮，不轮询。验收和归档仍由用户决定。 以下独立会话流程仅用于未开启 Swarm 的情况。

# 核对进度

确认 Change ID。需要定位时用 `openspec list --json`。按需使用 `openspec show <id> --type change --json` 和 `openspec status --change <id> --json` 核对需求和制品状态。CLI 不可用时，直接读取 `openspec/changes/<id>/` 并注明未做的校验。

1. 以最新的 tasks.md 为准，统计已完成和总数，列出未完成的编号。缺少清单或没有复选项时处于规划中。全部勾选只代表看板进入待归档。
2. 对未归档的 Change 用 `spec_context({change_id})` 读取成员、职责和运行状态。运行状态只反映会话动态。没有成员、缺少回复或信息过期时说明未知项，不从会话状态推断任务完成度。
3. 将验收条件与可见的代码改动、测试结果和审查结论对照。区分已验证、仅有成员报告和缺失证据，标明阻塞项及负责人。

先给出一句进度结论，再列出风险和下一步建议。保持只读，不发消息、不轮询、不勾选任务。即使证据齐全，也由用户决定验收与归档。
