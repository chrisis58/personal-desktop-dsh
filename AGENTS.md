# Personal Desktop DSH 开发说明

本仓库维护 DeepSeek Harness 桌面插件和「发现」页使用的订阅索引。以下路径和命令均相对于本文件所在的仓库根目录。

## 从哪里开始

- 修改插件前先读 [插件目录](plugins/README.md)、目标包的 `package.json`、`cordis.patch.yml`、相关入口、说明和测试。新插件放在 `plugins/<目录名>/`，包名用 `@local/<目录名>`，保留 `private: true`。
- 会话分组、提醒、收尾和行内交互由 [thread-shelves](plugins/thread-shelves/docs/DETAIL.md) 管理。修改持久化逻辑时，覆盖旧数据迁移、启动时列表不完整和重启恢复。桌面图标栏与窗口布局由 [sidebar-compact](plugins/sidebar-compact/README.md) 管理。

## 插件版本号

- 发布日常优化、小功能或问题修复时，**默认只递增修订号（末位）**。例如，Thread Shelves 优化工作区筛选并增加会话统计时，版本从 `1.3.0` 升到 `1.3.1`。
- 只有较大的功能迭代才递增次版本号（中间一位），并将修订号归零。

## 插件发布与订阅索引

**订阅索引 `catalog/plugin-index.json` 由 CI 自动维护。日常发布时不要手动生成、编辑、暂存或提交这个文件。**

1. 发布仓库内插件的新版本时，修改插件源码并更新对应 `package.json` 的版本号。增删订阅条目时，同步修改[插件清单](catalog/plugins.json)和[插件目录](plugins/README.md)。
2. 在本地运行相关插件的回归测试。将源码、版本号、测试、文档和清单等本次改动推送到 `main` 后，相关路径的变更会触发 [Update plugin catalog](.github/workflows/catalog.yml)。
3. CI 生成并校验索引、运行全仓测试。全部通过且索引有变化时，`github-actions[bot]` 会自动将索引提交到 `main`。发布后检查[工作流运行结果](https://github.com/chrisis58/personal-desktop-dsh/actions/workflows/catalog.yml)。若失败，查看日志并修复原因，不要手动补交索引。

普通推送复用已收录的 npm 版本，只查询新增的 npm 包。每 6 小时定时刷新全部 npm 包（北京时间 03:17、09:17、15:17、21:17），也可在上述工作流页面选择 **Run workflow** 提前刷新。

## 验证与提交

先对改动的 JavaScript 运行 `node --check <文件>`，再运行相关测试。CI 使用 Node.js 24。PowerShell 下可用以下命令运行全部仓库测试。

```powershell
$tests = Get-ChildItem -Path ./tests -File -Filter '*.test.*' | ForEach-Object FullName
node --test $tests
```

- 会话栏专项测试可运行 `node tests/thread-shelves.test.cjs`。修改界面时，分别检查鼠标和键盘交互、折叠和展开，以及重新加载后的状态。
- 本地全仓测试和索引校验会比较现有索引与插件版本。刚修改版本号或清单时，索引可能暂时落后，交由 CI 生成后再验证。排查已发布的索引时，可按[索引工具说明](tools/plugin-index/README.md)运行只读校验 `node tools/plugin-index/build-index.mjs --check`。
- Mica 集成测试通过 `DSH_STOCK_ASAR` 指定原版安装包，未指定时会跳过。只在临时副本上验证安装包修改。
- 提交前运行 `git status -sb`、`git diff --check` 和 `git diff --cached`。只暂存本次任务涉及的文件，排除个人配置、日志、会话数据、安装包和本机备份。
