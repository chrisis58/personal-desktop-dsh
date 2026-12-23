# Personal Desktop DSH 开发说明

本仓库维护 DeepSeek Harness 桌面插件和「发现」页使用的订阅索引。以下路径和命令均相对于本文件所在的仓库根目录。

## 从哪里开始

- 修改插件前先读 [插件目录](plugins/README.md)、目标包的 `package.json`、`cordis.patch.yml`、相关入口、说明和测试。新插件放在 `plugins/<目录名>/`，包名用 `@local/<目录名>`，保留 `private: true`。
- 会话分组、提醒、收尾和行内交互由 [thread-shelves](plugins/thread-shelves/docs/DETAIL.md) 管理。修改持久化逻辑时，覆盖旧数据迁移、启动时列表不完整和重启恢复。桌面图标栏与窗口布局由 [sidebar-compact](plugins/sidebar-compact/README.md) 管理。
- 增删订阅条目时同步修改 [插件清单](catalog/plugins.json) 和 [插件目录](plugins/README.md)。`catalog/plugin-index.json` 由 [索引工具](tools/plugin-index/README.md) 生成。推送到 `main` 后，相关路径的变更会触发 [自动更新工作流](.github/workflows/catalog.yml)。

## 验证与提交

先对改动的 JavaScript 运行 `node --check <文件>`，再运行相关测试。CI 使用 Node.js 24。PowerShell 下可用以下命令运行全部仓库测试。

```powershell
$tests = Get-ChildItem -Path ./tests -File -Filter '*.test.*' | ForEach-Object FullName
node --test $tests
```

- 会话栏专项测试可运行 `node tests/thread-shelves.test.cjs`。修改界面时，分别检查鼠标和键盘交互、折叠和展开，以及重新加载后的状态。
- 校验索引可运行 `node tools/plugin-index/build-index.mjs --check`，依赖安装见索引工具说明。Windows 已安装 DSH 时也可运行 `./tools/plugin-index/build.ps1 -Check`。
- Mica 集成测试通过 `DSH_STOCK_ASAR` 指定原版安装包，未指定时会跳过。只在临时副本上验证安装包修改。
- 提交前运行 `git status -sb`、`git diff --check` 和 `git diff --cached`。只暂存本次任务涉及的文件，排除个人配置、日志、会话数据、安装包和本机备份。
