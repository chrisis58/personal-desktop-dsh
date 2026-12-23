# 自用插件

克隆[仓库](../README.md)后，在 DSH 的「插件 → 添加插件」中选择下表对应的子目录，例如 `plugins/sidebar-compact`。每个插件都可以单独加载，安装前请先检查依赖。

| 插件 | 功能 | 依赖与注意事项 |
| --- | --- | --- |
| [sidebar-compact](sidebar-compact/) | 提供图标栏、页面历史和侧栏扩展接口 | 可选的 Windows Mica 功能会修改桌面安装包，使用前请阅读[兼容性与恢复说明](sidebar-compact/README.md#windows-mica)。 |
| [thread-shelves](thread-shelves/docs/DETAIL.md) | 按会话状态组织侧栏，支持搜索和工作区筛选 | 替换默认的工作区分组。 |
| [file-browser](file-browser/) | 提供文件树和文件预览页 | 先安装 [sidebar-compact](sidebar-compact/) 和第三方插件 `dsh-better-sidebar`。 |
| [surface-tint](surface-tint/) | 自定义侧栏和主区域的渐变色 | 可在「设置 → 通用」中调整渐变样式和强度。 |
| [dsh-context-adblock](dsh-context-adblock/) | 隐藏第三方插件 `dsh-context` 的推广卡片 | 依赖 `dsh-context` 的界面结构和接口路径。 |
| [plugin-index-sync](plugin-index-sync/) | 插件变动后自动重建本地第三方索引 | 需要 PowerShell 7 和仓库内的[构建工具](../tools/plugin-index/)。变更需手动提交和推送。 |

## 维护约定

- 每个插件使用独立目录，包名采用 `@local/<目录名>`，保留 `private: true`、`package.json` 和 `cordis.patch.yml`。
- 增删自用插件时只更新上表。[第三方清单](../catalog/plugins.json)只收录选定的 npm 插件。
- Mica 集成测试需要通过 `DSH_STOCK_ASAR` 指定原版安装包或匹配的备份，详见[测试说明](sidebar-compact/README.md#windows-mica)。
