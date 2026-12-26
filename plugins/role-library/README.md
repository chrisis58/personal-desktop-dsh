# Role Library（角色库）

在 DSH「发现」中安装并启用 `@local/role-library`，从主导航进入 **角色库**。角色和技能集在当前 DSH 配置中全局复用，不随工作目录切换。无需启用 Spec Board 即可使用。

在 **角色** 页按角色或技能名搜索，点击整行可编辑。列表显示提示词摘要、挂载的技能和已指定的模型。编辑时可按技能来源、名称或说明搜索，点击 **只看已选** 核对当前配置。筛选不会改变勾选结果。**技能集** 页可按目录名、路径或技能名搜索，展开技能清单可查看关联角色。

在 **技能集** 页可直接复制目录的绝对路径。展开 **技能详情** 可查看说明、关联角色和每个文件的路径。插件提供的技能内容只读，文件分散在多个目录时分别显示路径，插件没有返回本地路径时会明确提示。

Spec Board 通过 OpenSpec CLI 在系统临时目录中生成技能。重新生成后路径可能变化，点 **刷新技能** 可查看当前目录。无需把临时目录再添加到角色库。

## 图标与颜色

点击角色或技能集左侧的图标，选择图标和颜色后点 **保存**。可以用方向键切换选项，在列表中按 Esc 取消预览。新建或编辑角色、添加本地目录时也能设置外观。

图标和颜色分别保存。未指定的部分沿用插件默认值，插件没有指定时使用紫色图层，本地目录使用橙色文件夹。常用角色按名称匹配默认图标，其他角色使用成员图标。选择 **跟随主题** 会使用当前主题的前景色。点击 **恢复默认** 并保存可清除个人选择。

## 给会话挂载技能

1. 在 **技能集 → 添加目录** 点 **选择文件夹**，确认自动填入的名称后保存。也可以粘贴目录的绝对路径并填写名称。目录下可包含 `名称/SKILL.md` 或单个 `名称.md`，使用 DSH 支持的 Markdown 格式和含 `name`、`description` 的 YAML 文件头。更新文件后点 **刷新技能**。
2. 在 **角色 → 新建角色** 填写名称和角色提示词，按需勾选技能。提示词可描述角色定位、关注重点、工作方式和协作偏好。具体任务的范围和交付要求留给会话或 Change。
3. 右键点击普通会话，在 **分配角色** 子菜单中直接选择角色。当前手动角色带有勾选标记，选择其他角色即可切换，点 **解除手动角色** 可清除手动绑定。操作完成后停留在原页面，点 **管理角色…** 可打开角色库。仅选择角色不会发消息，也不会新建会话。使用带 `skill` 工具的预设才能由模型按需加载技能正文。

同一会话可同时拥有一个手动角色和多个插件分配的角色。技能按名称合并，同名的 DSH 原生技能优先，额外来源之间取先匹配的技能。工作区发现、工具权限、模型和预设保持原样。手动分配的角色独立于看板关联。归档、会话销毁或解除关联会停止相应挂载，已写入历史消息的内容保留。

启用 Thread Shelves 1.2.4 或更新版本后，进行中的会话和对应搜索结果会在标题下方单独一行显示手动角色的图标、颜色和名称。Spec Manager 会话同时显示 Change 和进度时，角色排在其下一行。空行自动折叠，长名称可悬停查看。「稍后提醒」和「已收尾」沿用紧凑布局。Thread Shelves 1.2.1 至 1.2.3 会将角色与 Change 显示在同一行。

来源和技能名一起保存。新增文件不会自动加入角色。停用目录可随时恢复，移除仅解除目录引用，角色中对应的技能会显示为不可用，重新添加后需重新勾选。插件不会复制、改写或删除技能文件。只挂载可信来源，本机目录不分发给远程执行主机。

## Spec Board

使用 Role Library 0.1.3 和 Spec Board 1.4.0 或更新版本。首次启用后，在规格看板顶部点击 **注册角色**。看板提供一组初始角色和由本机 OpenSpec CLI 生成的官方技能。角色库保留已有同名角色，后续编辑在这里完成。停用看板会撤销看板分配和 OpenSpec 技能来源，保留角色定义、手动绑定和其他目录。

升级时请同时更新两个插件。角色库首次打开旧存储时会将 `focus` 转为 `role_prompt` 并写回。已有角色无需重新注册，提示词、技能引用和会话分配保持原样。旧版角色库无法读取升级后的存储。

Spec Manager 预设使用自己的提示词、工具和技能。Spec Swarm 为新建的直属子代理分配角色，按角色挂载技能。普通会话通过右键菜单手动分配的角色独立生效。

### 默认模型与推理强度

在 **编辑角色** 中选择默认模型，再从该模型支持的推理强度中选择一项，也可保留默认设置。切换模型会清除之前的强度。模型目录来自 DSH，提供商暂时不可用时会保留原配置。

Spec Swarm 创建子代理时优先使用本次派发指定的模型，其次使用角色默认模型，未设置时跟随 Manager 的初始模型。编辑角色和手动分配不会修改已有会话的模型或 DSH 全局默认值。

## Host 服务

通过 Cordis 的 `ctx.inject(['roleLibrary'], ...)` 可选接入。插件应在注入作用域释放时撤销自己的来源和分配。

| 接口 | 用途 |
| --- | --- |
| `listRoles()` | 获取角色定义副本。每项包含 `name`、`role_prompt`、`skills: [{ source, name }]`。可选的 `default_model` 包含 `provider`、`model` 和可选的 `reasoning_effort`，这些配置不注入角色提示词。 |
| `registerRoles(source, roles)` | 由用户触发，异步补充缺失角色，按名称忽略大小写匹配。每个模板可带 `defaultAppearance: { icon, color }`。默认外观随新角色保存，重复注册保留同名角色的配置。 |
| `hasRegistration(source)` | 判断是否完成过注册。 |
| `registerSkillSet(id, label, factory, defaults?)` | 提供 DSH 技能来源。factory 接收 signal 和 invalidate，返回带 list 和 get 的 provider。可选的第四个参数设置默认图标和颜色。注册返回释放函数。 |
| `assign(source, resolveRoles)` | 注册动态分配。resolveRoles(sessionId) 同步返回当前有效的 `[{ role, context }]`。源插件持久化关联，提交更改后调用返回句柄的 refresh()，卸载时调用 dispose()。 |

例如，`library.registerSkillSet('docs', 'Docs', provider, { icon: 'deliver-doc', color: 'teal' })` 为技能集指定青色文档图标。角色模板和技能集共用以下取值。两个字段均可省略，未知值会回退到内置默认值。保持来源 ID 稳定，插件重新加载后仍可使用个人选择。

- 图标沿用 Thread Shelves 的 `layers-outline`、`globe-outline`、`browse-outline`、`deliver-doc`、`context-injection-outline`、`paper-plane-outline`、`folder-open-outline`、`followsystem-outline`、`database-outline`、`goal-outline`、`inspect-outline`、`shield-outline`、`drag-handle-outline` 和 `workspace-tree-outline`，并支持 `custom`、`planner`、`developer`、`reviewer`、`tester`、`designer` 和 `architect`。
- 颜色支持 `foreground`、`blue`、`violet`、`pink`、`red`、`orange`、`amber`、`green`、`teal` 和 `slate`。

插件使用 `local_role_library` 存储角色、技能目录、外观选择、手动分配和注册记录。外部插件保存自己的业务数据。角色库独立处理会话的启动、恢复、技能目录失效和清理。
