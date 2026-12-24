# 插件目录

订阅[仓库索引](../README.md#订阅插件索引)后，可在 DSH「发现」页按功能查找和安装插件。请先检查依赖。

| 分类 | 插件 | 功能与注意事项 |
| --- | --- | --- |
| 界面 | [dsh-better-sidebar](https://www.npmjs.com/package/dsh-better-sidebar) | 在侧栏查看文件、变更和任务，使用编辑器和侧边聊天。 |
| 界面 | [sidebar-compact](sidebar-compact/) | 提供图标栏、页面历史和侧栏扩展接口。可选的 Windows Mica 功能会修改桌面安装包，使用前请阅读[兼容性与恢复说明](sidebar-compact/README.md#windows-mica)。 |
| 界面 | [file-browser](file-browser/) | 在文件树旁用多标签页编辑代码、预览和即时编辑 Markdown。先安装 `@local/sidebar-compact` 和 `dsh-better-sidebar`。 |
| 界面 | [dsh-model-logos](https://www.npmjs.com/package/dsh-model-logos) | 在模型选择器和设置中显示模型图标。 |
| 界面 | [@nagi-ovo/dsh-visualize](https://www.npmjs.com/package/@nagi-ovo/dsh-visualize) | 在对话中展示交互式 HTML 卡片。 |
| 上下文 | [billion-context](https://www.npmjs.com/package/billion-context) | 压缩长会话的上下文。 |
| 上下文 | [dsh-context](https://www.npmjs.com/package/dsh-context) | 查看上下文构成、占用和变化。 |
| 上下文 | [dsh-context-adblock](dsh-context-adblock/) | 隐藏 `dsh-context` 的推广卡片，依赖其界面结构和接口路径。 |
| 会话 | [@michengai/dsh-archive-manager](https://www.npmjs.com/package/@michengai/dsh-archive-manager) | 归档、恢复、收藏和永久删除会话，诊断损坏的会话日志。 |
| 会话 | [thread-shelves](thread-shelves/docs/DETAIL.md) | 按会话状态组织侧栏，支持搜索和工作区筛选，替换默认的工作区分组。 |
| 工作流 | [自动审查模型](auto-review-model/) | 为内置自动授权审查单独选择模型。默认仅将 openai-codex 审查交给 DeepSeek Flash，包含相关会话内容及工具参数。 |
| 工作流 | [Role Library（角色库）](role-library/) | 管理全局角色和技能目录，为指定会话按需挂载技能。可独立使用。 |
| 工作流 | [Swarm](swarm/) | 在 Standard 或 Spec Planner 里用 `/swarm` 开启原生子代理协作。可选接入角色库和规格看板。 |
| 工作流 | [Spec Board（规格看板）](task-board/) | 每个 OpenSpec Change 对应一张卡片。使用 Spec Planner 讨论提案、创建协作会话和配置通讯录。依赖 sidebar-compact 和 thread-shelves 1.1.1 以上版本。按角色挂载技能需启用 Role Library。 |
| 工作流 | [catalog-entry-copy](catalog-entry-copy/) | 在已安装插件的详情页点击「复制清单条目」，选择分类后复制 JSON。 |
| 工作流 | [dsh-notify-me](https://www.npmjs.com/package/dsh-notify-me) | 提供系统通知、标题标记、声音提醒和外部推送。 |

## 维护约定

- 增删插件时更新上表和[插件清单](../catalog/plugins.json)。推送到 `main` 后，GitHub Actions 会[更新订阅索引](../tools/plugin-index/README.md)。
- 本仓库维护源码的插件使用独立目录和包名 `@local/<目录名>`，保留 `private: true`、`package.json` 和 `cordis.patch.yml`。
- 开发时可克隆仓库，在「插件 → 添加插件」中选择对应的子目录，例如 `plugins/sidebar-compact`。已通过本地目录加载的插件无需重复安装。
- Mica 集成测试需要通过 `DSH_STOCK_ASAR` 指定原版安装包或匹配的备份，详见[测试说明](sidebar-compact/README.md#windows-mica)。
