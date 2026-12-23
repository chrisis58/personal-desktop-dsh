# 维护插件清单

编辑 [catalog/plugins.json](../../catalog/plugins.json)，每个包使用已声明的分类 ID。构建脚本将 `@local/<目录名>` 映射到本仓库的 `plugins/<目录名>`，其余包通过 npm 查询。

## 更新自用插件

1. 先提交插件源码和对应的 `package.json`。发布新版本时更新包版本号，保留 `private: true`。
2. 将清单的 `gitCommit` 设为该源码提交的完整 SHA，可用 `git rev-parse HEAD` 获取。增删插件时同步修改清单条目和[插件目录页](../../plugins/README.md)。
3. 运行 `./tools/plugin-index/build.ps1 -GitOnly`。脚本从该提交读取包版本、DSH 兼容范围和提交时间，保留已有的 npm 版本快照。
4. 校验后单独提交清单与生成文件，将源码和索引一起推送。订阅者通过固定提交和子目录安装，无需发布到 npm。

## 构建与检查

在仓库根目录用 PowerShell 7 运行以下命令。

```powershell
# 离线校验已提交的索引与清单
./tools/plugin-index/build.ps1 -Check

# 只刷新自用插件，保留已有的 npm 版本
./tools/plugin-index/build.ps1 -GitOnly

# 同时从 npm 查询稳定版并刷新索引
./tools/plugin-index/build.ps1

# 审阅待提交的变化
git diff -- catalog
```

构建需要 Git 和包含固定提交的本地仓库。脚本使用 DSH 自带的 `parseMarketIndex` 检查格式，并用 `marketInstallTarget` 核对 Git 安装路径。默认查找 Windows 当前用户安装的 DSH。其他安装位置可通过 `DSH_NODE_EXECUTABLE` 指定桌面程序，通过 `DSH_INSTALL_DIR` 指定同级包含 `dsh-plugin-market-index` 的 DSH 包路径。

默认保留每个 npm 包最新的 3 个稳定版本。可用 `INDEX_VERSIONS` 设置全局数量，或在清单条目里用 `versions` 单独覆盖。构建成功后才替换 [catalog/plugin-index.json](../../catalog/plugin-index.json)。

将清单和索引一起提交到 `main` 后，订阅者即可从仓库的 Raw 地址刷新。可选的 [索引同步插件](../../plugins/plugin-index-sync) 能在插件管理器发生变动时触发本地构建。
