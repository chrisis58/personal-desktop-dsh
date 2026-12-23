# Personal Desktop DSH

在一个仓库里维护 DeepSeek Harness 桌面版的自用插件和第三方插件索引。自用插件保留 `private: true`，通过本地目录加载。第三方索引只记录选定的 npm 插件及其版本。

## 自用插件

克隆仓库，在 DSH 的「插件 → 添加插件」中选择所需的插件子目录。每个目录都包含独立的 `package.json` 和 `cordis.patch.yml`。

| 插件目录 | 功能和依赖 |
| --- | --- |
| [sidebar-compact](plugins/sidebar-compact) | 基础布局、图标栏、页面历史、侧栏扩展接口。可选的 Windows Mica 会更改桌面安装包，使用前请阅读[兼容性与恢复说明](plugins/sidebar-compact/README.md#windows-mica)。 |
| [thread-shelves](plugins/thread-shelves/docs/DETAIL.md) | 按会话状态组织侧栏，支持搜索和工作区筛选。 |
| [file-browser](plugins/file-browser) | 文件树和预览页，依赖 `sidebar-compact` 和第三方插件 `dsh-better-sidebar`。 |
| [surface-tint](plugins/surface-tint) | 自定义侧栏和主区域的渐变色。 |
| [dsh-context-adblock](plugins/dsh-context-adblock) | 处理 `dsh-context` 插件的推广卡片。 |
| [plugin-index-sync](plugins/plugin-index-sync) | 可选的本地索引构建工具，需保留仓库目录结构。 |

## 第三方插件

在 DSH 的插件索引设置中使用以下 [Raw 地址](https://raw.githubusercontent.com/chrisis58/personal-desktop-dsh/main/catalog/plugin-index.json)，然后刷新「发现」页。

```text
https://raw.githubusercontent.com/chrisis58/personal-desktop-dsh/main/catalog/plugin-index.json
```

| 路径 | 用途 |
| --- | --- |
| [plugins/](plugins) | 每个自用插件一个目录，包名采用 `@local/<目录名>` |
| [catalog/plugins.json](catalog/plugins.json) | 手工维护的第三方包名、分类和双语介绍 |
| [catalog/plugin-index.json](catalog/plugin-index.json) | 提交给 DSH 订阅的格式 1 索引 |
| [tools/plugin-index/](tools/plugin-index) | 使用 npm 元数据构建索引并调用 DSH 解析器校验 |
| [tests/](tests) | 插件和索引的回归测试 |

## 开发与检查

使用 Node.js 20 或更高版本运行 `node --test tests`。Mica 集成测试需要另行提供原版安装包，详见[测试说明](plugins/sidebar-compact/README.md#windows-mica)。

在安装 DSH 的 Windows 电脑上，可用 PowerShell 7 运行 `./tools/plugin-index/build.ps1 -Check` 离线校验索引。更新版本见[清单维护流程](tools/plugin-index/README.md)。

提交前检查 `git diff --cached`。个人配置、日志、会话数据、应用安装包和本地备份均不属于仓库内容。
