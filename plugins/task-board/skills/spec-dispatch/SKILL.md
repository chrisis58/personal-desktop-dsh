---
name: spec-dispatch
description: 为一个 OpenSpec Change 关联或创建 DSH 会话、设置共享提示词和定向通讯录，按用户授权派发已明确的工作。
---

若用户已开启 `/swarm`，先用 `spec_assign` 将自己作为 Planner 关联到单个 Change，用 `spec_context` 确认 swarm 和共享提示词。通过 swarm 的 status 查询可用角色。用 add 为每位子代理分配 name、role 和 brief，明确负责的文件、任务编号与验证方式。用 swarm_post 点名交接。无需独立会话的权限回读与通讯录配置。 以下独立会话流程仅用于未开启 Swarm 的情况。

# 配置与派发

`spec_spawn` 自动继承当前 Planner 的权限预设，包括完全访问。创建前可用 `spec_context` 核对 `caller_permission`，创建后检查返回的 `permission`。不要传权限参数。一次性授权不会继承。若权限核验失败，停止派发并向用户报告已创建的会话 ID。用 `spec_assign` 关联已有会话不会改变其权限。

每次调用协作工具都传当前工作区的 `change_id`。先读取 `spec_context`，核对 `caller_session_id`、成员和已有配置。优先从 `available_roles` 选择角色，由角色库挂载技能。列表外的名称仅作为成员标签，不能据此假设会话已有相关技能。分工不清时先用 `spec-team-planning`。只执行用户要求的步骤。

1. 需要关联自己时，用 `spec_assign` 设置 `role: Planner` 并省略 `session_id`。复用已有会话时传准确的 `session_id` 和角色。省略 `instructions` 会保留原指令，更新时合并仍有效的要求。
2. 缺少合适会话时才用 `spec_spawn`，Developer 和 Reviewer 默认使用 `standard`。未指定模型时沿用 `role_models` 中的角色默认值，否则跟随 DSH 默认值。用户要求覆盖模型时，从 `available_models` 选取同一项的 `provider` 和 `model`，需要时从该项的 `reasoning_efforts` 选择 `reasoning_effort`。只调整强度时省略模型和提供商。记录返回的 `session_id` 和 `current_model`，模型不可用时告知用户，避免擅自换用其他模型。已有会话用 `spec_assign` 关联，不切换模型。创建后若有错误，先核对返回的会话 ID 和模型，避免重复创建。
3. 用成员指令明确任务编号、边界、验收证据和汇报对象。共享约束用 `spec_context` 的 `shared_prompt` 更新，保留仍适用的内容。该字段会整体替换，空字符串会清空。
4. 用 `spec_contact` 为每个发件人分别设置 `session_id` 和完整的 `contacts` 数组。先合并需保留的联系人。双向沟通要分别配置两个方向。例如开发交给审查、审查退回开发并向 Planner 汇报。重新读取团队，核对收件人和返回路径。

配置完成后报告已关联的会话和派发状态。创建、关联和设置通讯录都不会发消息。只有用户明确要求发送或委派时才用 `session_send_message`，向依赖已满足的成员发送一次。使用核实过的 `session_id`，在 `message` 中写明 Change ID、任务、验收方式和已授权的后续联系。实施时优先使用项目的 `openspec-apply-change`，限定到分配的条目。

工具不可用时给出可转发的消息草稿。回执只表示入队，勿重复发送或轮询。
