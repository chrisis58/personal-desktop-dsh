# 维护插件清单

[plugins.json](../../catalog/plugins.json) 是手工维护的清单。[plugin-index.json](../../catalog/plugin-index.json) 由脚本生成，供 DSH 订阅。

## 自动更新

[Update plugin catalog](../../.github/workflows/catalog.yml) 在 `main` 上运行。

- 修改插件、清单、构建脚本、测试或工作流后推送，自动刷新 Git 引用并查询新增的 npm 包。已有 npm 包的版本保持不变。
- 每周一北京时间 09:17 计划刷新全部 npm 包版本。如需提前刷新，在 GitHub 的「Actions → Update plugin catalog」中选择「Run workflow」，使用 `main` 分支。
- 校验和测试通过后，机器人只提交有变化的 `catalog/plugin-index.json`。构建失败会保留上一次的索引。工作流不会向 npm 发布包，也不会在本机安装或升级插件。

## 选择分类

所有插件都按功能填写 `category`。可选值见 [plugins.json](../../catalog/plugins.json) 的 `metadata.categories`。例如，侧栏插件统一使用 `ui`。构建脚本根据包名确定安装来源，`@local/` 指向本仓库的 Git 子目录，其余包从 npm 获取。

## 维护「发现」页图标

构建时将 SVG 内嵌到订阅索引的 `icon` 字段，刷新索引就能加载图标。每个图标上限为 32 KiB，建议按 36 × 36 像素检查浅色和深色背景下的效果。

- 仓库内的插件通过 `package.json` 的 `exports["./icon"]` 导出 `./icon.svg` 时，使用该插件发布提交中的图标。
- 其他插件使用 `tools/plugin-index/icons/<包名>.svg`。带作用域的包保留目录层级，例如 `tools/plugin-index/icons/@nagi-ovo/dsh-visualize.svg`。这些是目录专用图标，不改变已安装插件的资源。
- 缺少图标时自动生成带包名缩写的色块。添加插件仍只需包名和分类。后续可单独提交 SVG 触发索引更新。

## 更新仓库内的插件

1. 在 `plugins/<目录名>` 中修改源码。发布新版本时更新 `package.json` 的版本，保留 `private: true`。
2. 增删插件时，同步修改清单中的 `@local/<目录名>` 条目和[插件目录页](../../plugins/README.md)。
3. 先提交源码，再构建索引。构建脚本逐个比较插件目录的 Git 文件树。目录没变时保留原有版本和提交，发生变化时使用最近一次修改该目录的提交和时间戳。无需手填 SHA 或发布到 npm。

## 更新 npm 插件

1. 确认插件已在公共 npm 仓库发布稳定版本。安装[复制清单条目](../../plugins/catalog-entry-copy/)后，可在「插件 → 已安装 → 目标插件详情」点击「复制清单条目」，选中分类后即完成复制。
2. 把对象粘贴到 [plugins.json](../../catalog/plugins.json) 的 `plugins` 数组中，用逗号分隔相邻条目。也可以手填，例如 `{ "name": "dsh-context", "category": "context" }`。已收录的包直接编辑原条目，避免重名。
3. 按需补充 `title`、`description` 等展示字段，然后提交并推送到 `main`。在 GitHub Actions 中查看构建结果。

清单中其余条目使用 npm 包名。默认保留每个包最新的 3 个稳定版本。可用环境变量 `INDEX_VERSIONS` 调整全局数量，或在清单条目里用 `versions` 单独覆盖。所有条目都需要使用已声明的分类。

## 本地构建

在带有完整 Git 历史的仓库根目录，用 Node.js 24 运行以下命令。构建工具使用锁文件中指定的 DSH 官方索引解析器。

```sh
npm ci --prefix tools/plugin-index --ignore-scripts
node tools/plugin-index/build-index.mjs --check
```

| 参数 | 行为 |
| --- | --- |
| `--check` | 离线验证现有索引、清单和包元数据 |
| `--git-only` | 仅更新 Git 引用，缺少 npm 快照时退出 |
| `--reuse-npm` | 更新 Git 引用，只查询新增 npm 包的版本 |
| 无参数 | 更新 Git 引用和所有已列出的 npm 包版本 |

在安装 DSH 的 Windows 电脑上也可以用 PowerShell 7 运行 `./tools/plugin-index/build.ps1`，直接使用桌面版自带的解析器。`-Check` 和 `-GitOnly` 对应上表中的前两项。非默认安装位置可通过 `DSH_NODE_EXECUTABLE` 和 `DSH_INSTALL_DIR` 指定桌面程序和 DSH 包路径。

脚本在替换本地生成文件前调用 `parseMarketIndex` 和 `marketInstallTarget` 验证格式及安装地址。
