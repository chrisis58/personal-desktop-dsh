# Spec Board（规格看板）

Spec Manager 负责一个 OpenSpec Change。需要并行开发、测试或独立审查时，它可以通过内置的 Spec Swarm 调度 DSH 原生子代理。小任务可以由 Manager 直接处理。

需要 DSH 0.3.0-rc.5 或更新版本、sidebar-compact 和 thread-shelves 1.1.1 或更新版本。Role Library 可选。

## 从 Change 开始

每个 DSH 工作区根目录下的 `openspec/changes/<change-id>/` 对应一张任务卡。卡片按工作区和 Change ID 区分。看板识别含 `.openspec.yaml`、`proposal.md`、`design.md`、`tasks.md` 或 `specs/` 的目录。轻量会话可以继续只用 Thread Shelves。

- **已有变更** 会在打开看板、窗口重新获得焦点或点击 **刷新变更** 时同步。看板可见时每 20 秒刷新一次。扫描只读取文件。标题取自提案的一级标题，缺省使用目录名。
- **新建变更 → Spec Manager** 打开独立的会话草稿，由你确认并发送。项目里出现 Change 后看板才显示卡片。
- **新建变更 → 手动创建** 使用小写短横线 ID，例如 `add-excel-import`。确认后在项目里创建 `.openspec.yaml` 和包含标题、变更原因的 `proposal.md` 草稿，补齐缺少的基础目录，拒绝覆盖同名变更。提案内容会进入项目文件，请勿填写私密信息。此入口固定使用 `spec-driven`，不会运行 CLI、配置助手或完成规范校验。使用自定义流程时，请在项目中创建 Change 后刷新。
- 点击卡片主体查看详情，卡片底部可直接打开文档或当前 Manager。**变更文档** 在宽屏使用文件导航，窄屏切换为下拉框，按文件保留本次阅读位置。打开 `tasks.md` 可按标题折叠分节、查看每节进度或切换 **只看未完成**。过滤仅影响预览，原文始终完整。默认以 Markdown 预览查看提案、设计、实现清单及 `specs/**/spec.md`。点击右上角的 **预览** 按钮可切换排版预览和 Markdown 原文，按钮高亮表示预览已开启。切换时保留大致的阅读位置。长文只在正文区域滚动。预览支持标题、只读任务清单、列表、行内代码、代码块、引用和简单表格。链接、图片和 HTML 保留为文本。
- 卡片根据规划产物和实施进度切换摘要。清单全部完成后卡片进入「待归档」。用项目原有的 OpenSpec 流程归档后，卡片移到只读的 **归档记录**。看板不会删除或改写现有变更。
- 在左栏按工作区筛选，或在顶部搜索标题、ID、摘要和本地备注。配合 Thread Shelves 1.2.0 或更新版本时，左栏沿用会话栏的工作区名称、图标、颜色和顺序。折叠侧栏后顶部提供同一筛选器。按 Escape 关闭弹窗。

## 通过 Manager 使用工作流

打开详情，在 **OpenSpec 工作流** 中选择动作，展开技能名可预览提示词。点击 **填入草稿** 后自行审阅并发送。若尚未绑定，点击 **新建 Manager 并填入草稿** 会创建并绑定一个会话。运行中、等待交互或不可用的 Manager 禁用填入操作。已有文本或附件会保留。打开文档、切换阶段、刷新看板都不会发送消息或运行工作流。

- 新建提案先用 `openspec-explore` 讨论，确认后再用 `openspec-propose`。已有变更可继续讨论或用 `openspec-update-change` 修订规划。
- 开始实施和继续实施都使用 `openspec-apply-change`。规范校验请 Manager 运行 `openspec validate <change-id> --strict`，验证实现则用 `openspec-verify-change` 核对代码与规划。
- 同步规格和归档分别使用 `openspec-sync-specs`、`openspec-archive-change`。草稿要求先汇报差异或遗留问题，等待确认。实际步骤由会话中的技能和项目配置决定。

## 从讨论到交付

1. 讨论并确认提案。Manager 在变更落盘后调用 `spec_bind` 绑定自己。接手已有变更时也可在卡片中点「新建 Spec Manager」，它会自动绑定并打开，不会自动发消息。
2. 用 `spec_context` 读取进度、角色和模型，或在卡片中编辑共享提示词。当前 Manager 和树中各层 Worker 收到最新的共享提示词，私人备注留在看板。会话栏显示当前 Manager 关联的 Change 和最近一次扫描的进度，无清单时保留 Manager 标签。
3. 用户授权协作后，Manager 和具备写权限的 Worker 自行判断是否使用 `spec_swarm` 的 add 操作继续拆分任务，使用 `spec_swarm_post` 通过 @名称、@coordinator 或 @all 唤醒成员。无需手动开启。每人负责明确的文件和清单项，精确替换，冲突时先重读。内置技能覆盖团队规划、分派、审核和交接。
4. 在会话面板查看消息、成员分工和关系图。Manager 正在执行、等待工具审批或仍有排队输入时，团队空闲检查会跳过提醒。命令 `/spec-swarm status`、`board`、`title`、`config`、`land`、`kill` 和 `stop` 仅在 Manager 中生效。默认共享工作目录，可用 `/spec-swarm config worktree on` 隔离写入。合并前检查分支并提交修改。
5. 用 `/spec-swarm stop` 停止团队并恢复 Manager 初始推理强度。手动修改的模型或强度优先。交接时将 Manager「移入历史」，再从卡片创建新的 Manager。移入历史不会删除会话或归档 Change。

### 在 Spec Swarm 中查看进展

打开 Manager 右侧的 Spec Swarm，消息板、成员、关系图共用一个顶部摘要。

- 进度来自该 Manager 所绑定 Change 的 `tasks.md`。点击进度条打开只读预览，有未完成项时默认过滤，清单全部勾选时显示全文。没有清单时显示规划阶段。绑定不明确或旧版 Host 缺少进度时只显示团队人数。
- 人数按执行、等待、暂停、停止分别统计，不含已终止的 Worker 和协调者。成员页保留分工、角色和模型。更新时间取自成员记录，状态或模型变化都可能刷新时间。最近汇报使用成员本人最近发送的消息，点击可展开。消息只取自 Swarm 保留的历史，系统通知和任务指派不会覆盖汇报。
- 面板与会话栏共用最近一次扫描结果。Manager 和 Worker 执行步骤时会更新关联工作区的清单。团队空闲时若从外部改动了文件，可在规格看板点击 **刷新变更**。面板不单独扫描项目，不要求 Worker 汇报进度，也不估算个人完成率。

### 多层委派

团队共用同一份 Change 上下文、消息板、成员名和并发额度。子代理只拆分自己负责的范围，向直接上级汇报，由上级汇总。只读 verifier 和 monitor 不派生子代理。停止团队时从最深层开始清理。单独停止某个成员前，先结束其下属。

Spec Swarm 不单独设深度上限。每次派发读取 DSH 子代理设置中的最大深度，可通过 `/spec-swarm status` 核对。Manager 处于第 0 层，深度 1 只允许直属成员，深度 2 可让成员再委派一层。调高上限不会强制创建更多层级。

Role Library 为 Worker 提供角色提示词、技能、默认模型和推理强度。注册建议角色不会覆盖同名配置。未安装时可用 worker、verifier 和 monitor。Reviewer 默认使用只读 verifier 模式。派发时可指定模型和强度，Manager 自身只可调整推理强度，不改全局默认值。

### 检测与安装 OpenSpec CLI

打开看板时只在本机检测 `openspec --version`。优先使用用户目录里的官方独立版，其次查找 PATH 中的 CLI（包括 npm 安装的版本）。缺少 CLI 仍能浏览看板。

- **安装官方独立版**。从 [OpenSpec Releases](https://github.com/Fission-AI/OpenSpec/releases) 下载适配当前平台和架构的稳定版，按发布方的 `SHA256SUMS` 校验压缩包。解压后先核对版本，再替换目标文件。独立版无需 Node.js，切换 NVM 版本不影响使用。
- **检查更新**。点击看板标签旁的 OpenSpec 版本按钮查询，确认目标版本后再点击 **升级至**。检测到新版本不会自动升级。由 npm 等外部渠道管理的 CLI 仅提示版本，需通过原渠道升级。更新插件也不会主动更换 CLI。
- **安装位置**。Windows 使用 `%LOCALAPPDATA%\Programs\openspec\openspec.exe`，安装时将该目录加入用户 PATH。macOS 和 Linux 使用 `~/.local/bin/openspec`，请确保 Shell 的 PATH 包含该目录。插件不修改 Shell 启动脚本。安装后看板可直接读取独立版，已打开的终端或 DSH 可能需要重启才会识别新的 PATH。

### 按需加载技能

Spec Manager 通过 DSH 的 `skill` 工具按需加载 OpenSpec 官方技能。讨论需求用 `openspec-explore`，确认提案后用 `openspec-propose` 创建变更。实施和归档分别对应 `openspec-apply-change`、`openspec-archive-change`。

项目的 `.dsh/skills/`、`.agents/skills/` 和用户技能优先。首次列出本地 Manager 或 Worker 技能时，插件在临时目录用 CLI 生成核心工作流和可选的 Verify 工作流，按需读取正文。所有会话共用同一份临时文件，插件卸载时清理。不会初始化当前项目或改写用户的 OpenSpec 配置。CLI 缺失或不支持 Verify 时，可以直接对照变更文档检查实现，说明未验证的部分。

## 四列如何更新

每个未归档的 Change 根据 `tasks.md` 自动分列。无需手动维护任务状态。

| 阶段 | 规则 | 卡片重点 | 默认工作流 |
| --- | --- | --- | --- |
| 规划中 | 缺少清单，或没有可识别的复选项 | 提案、设计、清单是否存在和规格数 | 完善规划 |
| 待实施 | 已有清单，尚未勾选任何一项 | 任务总数和规格数 | 开始实施 |
| 实施中 | 已勾选部分条目 | 进度条、已完成数和剩余数 | 继续实施 |
| 待归档 | 清单非空，所有条目均已勾选 | 完成数和规格数 | 验证实现 |

规格数统计当前变更下的 `specs/**/spec.md` 文件，无法可靠统计时省略。规划标记只代表文件存在。清单全勾不会自动通过验证、同步规格或归档。

例如，8 项已完成、4 项未完成时，卡片在「实施中」。即使所有关联会话都已收尾，卡片仍留在原列。勾选剩余 4 项，刷新后卡片进入「待归档」。如审查后追加未完成项，卡片会回到「实施中」。只有在 OpenSpec 中归档后，卡片才移入「归档记录」。


## 更新时机

建议等 Manager 和所有 Worker 完成本轮、审批与排队输入处理完毕后再更新。插件重载会注销并重新挂载工具，内存中的派发、角色绑定和提醒计时器可能中断。已持久化的成员记录可用于恢复关联。更新后可在 Manager 中用 `/spec-swarm status` 核对成员。仅刷新看板数据不会重载插件。

## 从旧版升级

包名仍为 `@local/task-board`，存储域仍为 `local_task_board`。旧成员、角色、指令及旧团队共享提示词保留在历史记录中，不计入执行动态，也不会重新派发。历史会话可从详情定位，已归档或不可用的会话保留 ID。旧预设已移除，旧规划会话 不保证能继续对话。

独立插件 `@local/swarm` 已从订阅清单下架。如曾安装，请先结束旧团队、处理未合并的工作树，再从 DSH 停用并卸载独立版。新版不接管旧团队。内置实现基于 dsh-antigravity-preset 0.8.7，保留 [MIT 许可](spec-swarm/LICENSE)。
