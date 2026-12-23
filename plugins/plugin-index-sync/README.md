# 插件索引同步

可选的 DSH Host 插件。在「添加插件」中选择本仓库的 `plugins/plugin-index-sync` 目录。保留整个仓库，以便加载相邻的构建工具。需要 PowerShell 7 和可访问 npm registry 的网络。

安装、移除或更新插件时，它会等待 8 秒，再运行 [构建脚本](../../tools/plugin-index/build.ps1)。连续变动会合并，运行期间的变动最多追加一次构建。手动修改配置文件不会触发事件。

脚本只根据 [第三方清单](../../catalog/plugins.json) 更新本地 `catalog/plugin-index.json`。它不会扫描已安装插件、提交代码、推送 Git 或写入其他托管服务。检查差异后再手动提交和推送。

默认配置可在插件的 Cordis 配置行中覆盖。

| 字段 | 默认值 |
| --- | --- |
| `scriptPath` | `../../tools/plugin-index/build.ps1` |
| `shell` | `pwsh.exe` |
| `debounceMs` | `8000` |
| `timeoutMs` | `180000` |
| `logFile` | `sync.log`，已忽略 |
| `maxLogBytes` | `262144` |
