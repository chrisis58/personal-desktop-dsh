# 插件目录

订阅[仓库索引](../README.md#订阅插件索引)后，可在 DSH「发现」页按功能查找和安装插件。请先检查依赖。

仓库内维护的插件面向 DSH 0.4（从 `0.4.0-rc.1` 起）。第三方插件以各自声明的版本要求为准。

| 分类 | 插件 | 功能与注意事项 |
| --- | --- | --- |
| 界面 | [dsh-better-sidebar](https://www.npmjs.com/package/dsh-better-sidebar) | 在侧栏查看文件、变更和任务，使用编辑器和侧边聊天。 |
| 界面 | [sidebar-compact](sidebar-compact/) | 提供图标栏、页面历史和侧栏扩展接口。可选的 Windows Mica 功能会修改桌面安装包，使用前请阅读[兼容性与恢复说明](sidebar-compact/README.md#windows-mica)。 |
| 界面 | [seasonal-touches](seasonal-touches/) | 在输入框上沿显示四季点缀，在插件设置中预览 12 款效果、按月切换或关闭。 |
| 界面 | [file-browser](file-browser/) | 在文件树旁用多标签页编辑代码、预览和即时编辑 Markdown。先安装 `@local/sidebar-compact` 和 `dsh-better-sidebar`。 |
| 界面 | [dsh-model-logos](https://www.npmjs.com/package/dsh-model-logos) | 在模型选择器和设置中显示模型图标。 |
| 界面 | [@nagi-ovo/dsh-visualize](https://www.npmjs.com/package/@nagi-ovo/dsh-visualize) | 在对话中展示交互式 HTML 卡片。 |
| 上下文 | [billion-context](https://www.npmjs.com/package/billion-context) | 压缩长会话的上下文。 |
| 上下文 | [dsh-context](https://www.npmjs.com/package/dsh-context) | 查看上下文构成、占用和变化。 |
| 上下文 | [dsh-context-adblock](dsh-context-adblock/) | 隐藏 `dsh-context` 的推广卡片，依赖其界面结构和接口路径。 |
| 会话 | [@michengai/dsh-archive-manager](https://www.npmjs.com/package/@michengai/dsh-archive-manager) | 归档、恢复、收藏和永久删除会话，诊断损坏的会话日志。 |
| 会话 | [thread-shelves](thread-shelves/docs/DETAIL.md) | 按会话状态组织侧栏，支持搜索和工作区筛选，替换默认的工作区分组。 |
| 会话 | [Permission Preferences（权限偏好）](permission-preferences/) | 指定新会话权限或记住上次选择。设置页和输入框菜单均无需二次确认，完全访问以红色警示。默认使用自动审查，需启用官方「自动授权审查」。 |
| 工作流 | [Role Library（角色库）](role-library/) | 管理全局角色和技能目录，为指定会话按需挂载技能。可独立使用。 |
| 工作流 | [Spec Board（规格看板）](task-board/) | 使用 Spec Manager 讨论提案、管理 OpenSpec Change，通过内置 Spec Swarm 调度子代理。依赖 sidebar-compact。可选用 Thread Shelves 隐藏已收尾的讨论。按角色挂载技能需启用 Role Library。 |
| 工作流 | [catalog-entry-copy](catalog-entry-copy/) | 在已安装插件的详情页点击「复制清单条目」，选择分类后复制 JSON。 |
| 工作流 | [dsh-notify-me](https://www.npmjs.com/package/dsh-notify-me) | 提供系统通知、标题标记、声音提醒和外部推送。 |

## 维护约定

- 增删插件时更新上表和[插件清单](../catalog/plugins.json)。推送到 `main` 后，GitHub Actions 会[更新订阅索引](../tools/plugin-index/README.md)。
- 本仓库维护源码的插件使用独立目录和包名 `@local/<目录名>`，保留 `private: true`、`package.json` 和 `cordis.patch.yml`。
- 开发时可克隆仓库，在「插件 → 添加插件」中选择对应的子目录，例如 `plugins/sidebar-compact`。已通过本地目录加载的插件无需重复安装。
- Mica 集成测试需要通过 `DSH_STOCK_ASAR` 指定原版安装包或匹配的备份，详见[测试说明](sidebar-compact/README.md#windows-mica)。
