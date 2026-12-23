# Personal Desktop DSH

这里维护 DeepSeek Harness 桌面版的自用插件和第三方插件索引。自用插件通过本地目录加载，第三方插件通过 DSH 的「发现」页安装。

## 仓库导航

- [自用插件清单与安装说明](plugins/README.md)
- [第三方插件清单](catalog/plugins.json) 和 [DSH 订阅索引](catalog/plugin-index.json)
- [索引构建与维护](tools/plugin-index/README.md)
- [回归测试](tests/)

## 订阅第三方插件索引

将以下地址填入 DSH 的插件索引设置，然后刷新「发现」页。

```text
https://raw.githubusercontent.com/chrisis58/personal-desktop-dsh/main/catalog/plugin-index.json
```

## 开发与检查

使用 Node.js 20 或更高版本运行 `node --test tests`。个别集成测试的额外要求见[插件说明](plugins/README.md)。

在安装 DSH 的 Windows 电脑上，可用 PowerShell 7 运行 `./tools/plugin-index/build.ps1 -Check` 离线校验索引。

提交前检查 `git diff --cached`。个人配置、日志、会话数据、应用安装包和本地备份均不属于仓库内容。
