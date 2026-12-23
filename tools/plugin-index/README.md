# 维护第三方插件清单

编辑 [catalog/plugins.json](../../catalog/plugins.json)，每个包使用已声明的分类 ID。构建脚本只查询清单中明确列出的 npm 包。自用插件由本地目录加载，保持独立。

在仓库根目录用 PowerShell 7 运行以下命令。

```powershell
# 离线校验已提交的索引与清单
./tools/plugin-index/build.ps1 -Check

# 从 npm 查询稳定版并刷新索引
./tools/plugin-index/build.ps1

# 审阅待提交的变化
git diff -- catalog
```

脚本使用 DSH 自带的 `parseMarketIndex` 检查格式。默认查找 Windows 当前用户安装的 DSH。其他安装位置可通过 `DSH_NODE_EXECUTABLE` 指定桌面程序，通过 `DSH_INSTALL_DIR` 指定同级包含 `dsh-plugin-market-index` 的 DSH 包路径。

默认保留每个包最新的 3 个稳定版本。可用 `INDEX_VERSIONS` 设置全局数量，或在清单条目里用 `versions` 单独覆盖。构建成功后才替换 [catalog/plugin-index.json](../../catalog/plugin-index.json)。

将清单和索引一起提交到 `main` 后，订阅者即可从仓库的 Raw 地址刷新。可选的 [索引同步插件](../../plugins/plugin-index-sync) 能在插件管理器发生变动时触发本地构建。
