# Personal Desktop DSH

这里维护 DeepSeek Harness 桌面版的自用插件和订阅索引。DSH 的「发现」页可从同一份索引安装本仓库的自用插件和选定的第三方 npm 插件。

## 仓库导航

- [自用插件清单与安装说明](plugins/README.md)
- [插件清单](catalog/plugins.json) 和 [DSH 订阅索引](catalog/plugin-index.json)
- [索引构建与维护](tools/plugin-index/README.md)
- [自动更新工作流](.github/workflows/catalog.yml)
- [回归测试](tests/)

## 订阅插件索引

将以下地址填入 DSH 的插件索引设置，然后刷新「发现」页。

```text
https://raw.githubusercontent.com/chrisis58/personal-desktop-dsh/main/catalog/plugin-index.json
```

## 开发与检查

使用 Node.js 24 运行 `node --test "tests/*.test.cjs" "tests/*.test.mjs"`。个别集成测试的额外要求见[插件说明](plugins/README.md)。

在安装 DSH 的 Windows 电脑上，可用 PowerShell 7 运行 `./tools/plugin-index/build.ps1 -Check` 离线校验索引。

提交前检查 `git diff --cached`。个人配置、日志、会话数据、应用安装包和本地备份均不属于仓库内容。
