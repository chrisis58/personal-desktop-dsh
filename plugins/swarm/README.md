# Swarm

独立的 DSH 协作插件，基于 [dsh-antigravity-preset 0.8.7](https://www.npmjs.com/package/dsh-antigravity-preset/v/0.8.7) 的 Swarm 源码改编。保留上游的 [MIT 许可](LICENSE)。插件使用独立的命令作用域、会话事件、投影和界面标识，不依赖 Antigravity 预设，也不读取该预设的团队记录。

## 开始使用

在 DSH 的「发现」页安装 Swarm。需要 DSH 0.3.0-rc.5 或兼容版本及原生进程内子代理服务。Standard 和 Spec Planner 根会话支持以下命令。每个会话单独开启，默认关闭。

1. 在一个新会话里输入 `/swarm on`。当前会话就是协调者。这个命令不会派发任务。
2. 输入任务，例如「把导入模块的解析和校验分别交给两名 Developer，完成后让 Reviewer 一次审查这批改动。先确认分工范围再执行。」
3. 点击输入框上方 Swarm 栏的面板按钮，在右栏查看消息板、成员和关系图。用 `/swarm status` 查看配置，用 `/swarm board 10` 查看最近十条消息。
4. 需要结束时用 `/swarm off`。这会停止当前团队的成员并关闭协作工具，保留会话里的历史记录。单独停止一个成员用 `/swarm kill dev`。

也可以用 `/swarm <任务描述>` 一步开启并立即提交任务。查看帮助用 `/swarm help`。不识别为子命令的文字会作为任务提交。

## 关联角色与变更

- **Role Library** 可选。安装角色库后，使用 `swarm` 的 `status` 操作查询角色。创建成员时用 `role` 指定角色名。角色库按会话动态注入提示词并挂载技能。未安装角色库时省略角色，仍可使用基础运行模式。
- **Spec Board 1.3.14+** 可选。在 Spec Planner 里先确认提案、创建或选择 Change，再用 `spec_assign` 将当前会话作为 Planner 关联。打开 Swarm 后，根会话仍可通过 `spec_context` 查看团队、更新共享提示词。子代理每次请求读取当前 Change 的路径、进度和共享提示词，不复制独立会话通讯录。若 Planner 绑定多个活跃 Change，需先明确唯一归属。
- **技能** 由角色库管理。若需要 OpenSpec 官方技能，请在 Spec Board 注册建议角色，并检查角色库中的技能勾选和本机 OpenSpec CLI。角色名称与运行模式分开指定，Reviewer 默认采用 verifier。verifier 和 monitor 有只读指引及常见写操作检查，不能替代 DSH 的权限控制。
- **兼容性** 既有独立会话不自动加入。仅在 Swarm 开启的团队内使用 `swarm` 和 `swarm_post` 分派和交接。关闭后可继续原来的独立会话流程。切换协作方式前先完成原团队正在做的工作，避免重复派发。

## 协调者的动态推理强度

从 0.1.1 开始，新开启的 Swarm 会记录根会话原有的推理强度。协调者可以用 `swarm(action="status")` 查询当前模型支持的档位，按任务阶段使用 `swarm(action="effort", reasoning_effort="low", reason="只需分发已确认的任务")`。具体档位由当前模型决定。调整从下一次模型请求起生效，消息板显示变化和原因。是否调整由协调者判断。

调整只影响协调者的推理强度，提供商和模型保持不变。新成员不会继承协调者临时降低或提高的档位。重复执行 `/swarm on` 不覆盖初始设置。`/swarm off` 会恢复开启时的强度，原来由模型决定时恢复为跟随默认值。如果用户中途手动更换了模型或档位，优先保留用户的新选择。升级前已经开启的团队维持原行为。

## 调度与限制

- 根会话通过 `swarm(action="add", name="dev", role="Developer", brief="实现 1.1")` 创建直接子代理。用 `swarm_post` 发送带 `@dev` 或 `@coordinator` 的消息。没有点名的消息只记入消息板。投影保留最近 120 条消息。
- 新成员优先使用本次指定的 `model`（`provider/model@effort`）和 `reasoning_effort`，其次使用角色默认模型，最后沿用根会话模型。权限继承与审批使用 DSH 原生机制。插件不会调整全局模型或已有根会话的模型。
- 用 `/swarm config max-workers 3` 限制成员数，同时受 DSH 上限约束。默认共享工作目录，划分互斥的写入范围，精确替换各自负责的 `tasks.md` 条目。Swarm 不提供文件锁。
- 多人需要隔离写入时可以显式开启 `/swarm config worktree on`。后续成员从 Git HEAD 在 `.agents/local-swarm/` 下创建独立工作树，未提交文件不会自动复制。提交后用 `/swarm land dev` 合并，清理时保留未提交或未合并的工作。默认不创建工作树。
- 事件保存在根会话，启用后可查看历史成员状态。成员空闲两分钟会在面板留下提示，有 monitor 时可通知其检查。空闲并不代表 Change 已完成。进度、验收和归档沿用 OpenSpec 流程。
