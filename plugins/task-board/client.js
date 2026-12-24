window.__ModuleLoader__.load({
  id: '@local/task-board',
  factory(require) {
    const React = require('react')
    const { createElement: h, useEffect, useLayoutEffect, useState, useRef, useSyncExternalStore } = React
    const PANEL = 'local-task-board'
    const lanes = ['planning', 'ready', 'implementing', 'toArchive']
    const labels = {
      title: ['规格看板', 'Spec Board'], all: ['全部工作区', 'All workspaces'],
      roleMissing: ['在「发现」中安装并启用角色库（Role Library），即可按角色为会话挂载技能。', 'Install and enable Role Library in Discover to mount skills by role.'],
      roleOffer: ['将以下角色注册到角色库，保留已有同名角色的配置。注册后可在角色库调整技能。', 'Register these roles in Role Library. Existing definitions are preserved. Edit skills there.'],
      roleRegister: ['注册角色', 'Register roles'], roleLater: ['稍后', 'Later'],
      roleLabel: ['此名称仅作为成员标签，未关联角色库技能。', 'This label has no matching Role Library skills.'],
      cliMissing: ['未检测到 OpenSpec CLI。可继续浏览看板，安装后 Planner 可加载官方技能。', 'OpenSpec CLI not found. You can still browse the board. Install it to enable CLI skills.'],
      cliBroken: ['无法运行 openspec --version，请检查已有安装。', 'Could not run openspec --version. Check your installation.'],
      cliFailed: ['安装未完成，请检查网络、文件占用和用户目录写入权限。', 'Installation incomplete. Check your connection, running CLI processes and folder permissions.'],
      cliCheckFailed: ['无法获取 GitHub 发布信息，请稍后重试。', 'Could not retrieve GitHub releases. Try again later.'],
      cliChecksum: ['SHA-256 校验失败，已停止安装。', 'SHA-256 verification failed. Installation stopped.'],
      cliUnsupported: ['此平台暂无可用的官方二进制包。', 'No official binary available for this platform.'],
      cliInstall: ['安装官方独立版', 'Install standalone CLI'],
      cliInstalling: ['正在下载并校验 OpenSpec…', 'Downloading and verifying OpenSpec…'],
      cliInstalled: ['安装完成，已打开的终端可能需要重启。', 'Installed. Restart open terminals if needed.'],
      cliCheck: ['检查更新', 'Check for updates'],
      cliChecking: ['检查更新中…', 'Checking for updates…'],
      cliLatest: ['已是最新版本', 'Up to date'],
      cliUpdate: ['升级至', 'Upgrade to'],
      cliExternal: ['已有新版，请使用原安装方式升级至', 'Update with your original package manager to'],
      cliSkills: ['CLI 未生成官方技能。Planner 仍可使用项目技能和 CLI，下次会话将重试。', 'Could not generate CLI skills. Planner can still use project skills and the CLI, and will retry next session.'],
      cliRetry: ['重新检测', 'Check again'],
      workspace: ['工作区', 'Workspace'], active: ['活跃', 'Active'], working: ['进行中', 'Working'],
      snoozed: ['稍后提醒', 'Snoozed'], settled: ['已收尾', 'Settled'], archived: ['已归档', 'Archived'],
      auto: ['自动收尾', 'Auto-settled'], missing: ['暂不可用', 'Unavailable'],
      new: ['新建变更', 'New change'], edit: ['协作设置', 'Collaboration'], name: ['提案标题', 'Proposal title'],
      description: ['本地备注', 'Private notes'], save: ['保存', 'Save'], cancel: ['取消', 'Cancel'],
      slug: ['变更 ID', 'Change ID'], goal: ['变更原因', 'Why'], change: ['变更', 'Changes'],
      archive: ['归档记录', 'Archives'], legacy: ['待迁移', 'To migrate'], bind: ['绑定变更', 'Bind change'],
      creationMode: ['创建方式', 'Creation method'], viaPlanner: ['Spec Planner', 'Spec Planner'],
      manual: ['手动创建', 'Create manually'], createAndLink: ['新建并关联', 'Create and link'],
      createAndBind: ['新建并绑定', 'Create and bind'],
      openDraft: ['打开 Spec Planner', 'Open Spec Planner'], planner: ['新建规划会话', 'New planner session'],
      exploreHelp: ['先在规划会话中讨论需求，确认后由 Spec Planner 创建变更。草稿不会自动发送。', 'Discuss the proposal in a new Spec Planner session, then confirm creation. The draft stays unsent.'],
      requirement: ['需求描述', 'Request'], draftError: ['规划草稿未能打开，需求已保留。请检查 Spec Planner 是否可用。', 'Could not open the draft. Your request is preserved. Check that Spec Planner is available.'],
      explorePrompt: ['请按 OpenSpec explore 工作流探索以下需求。先分析代码、澄清范围和验收标准，等我确认后再创建 Change，暂不修改文件。', 'Use OpenSpec explore to investigate the following request. Clarify scope and acceptance criteria. Wait for confirmation before creating a change or editing files.'],
      slugHint: ['以小写字母开头，用短横线分词，如 add-excel-import', 'Lowercase kebab-case, e.g. add-excel-import'],
      writes: ['仅新建 spec-driven 变更目录、.openspec.yaml 和 proposal.md 草稿。缺少的 OpenSpec 基础目录会一并创建。', 'Creates a spec-driven change with .openspec.yaml and a proposal.md draft, including missing OpenSpec directories.'],
      selectChange: ['选择此工作区中尚未绑定协作信息的变更。原有会话、角色、通讯录和提示词都会保留。', 'Pick a change in this workspace without an existing binding. Sessions, roles, contacts and prompts are preserved.'],
      unavailableChange: ['原变更未找到，已保留协作记录。请检查目录或重新绑定。', 'Change not found. Its settings are retained. Check the folder or rebind.'],
      duplicate: ['变更目录已存在，请使用其他 ID 或刷新看板。', 'Change directory exists. Choose another ID or refresh.'],
      invalidChange: ['请检查变更 ID 和提案标题。', 'Check the change ID and proposal title.'],
      unsafe: ['无法安全访问该 OpenSpec 路径，请检查目录链接。', 'Cannot use this OpenSpec path. Check directory links.'],
      oversize: ['文档过大，请在项目中查看。', 'Documents too large. Open them in the project.'],
      scanError: ['部分 OpenSpec 目录无法读取，请检查权限、文件大小或目录链接。', 'Some OpenSpec folders could not be read. Check permissions, file sizes and links.'],
      initialize: ['此工作区尚无 openspec/changes。点击「新建变更」，从 Spec Planner 开始讨论需求。', 'No openspec/changes folder yet. Choose New change to start with Spec Planner.'],
      files: ['变更文档', 'Documents'], noFiles: ['暂无标准文档', 'No standard documents yet'],
      preview: ['预览', 'Preview'], showSource: ['显示 Markdown 原文', 'Show Markdown source'],
      showPreview: ['显示 Markdown 预览', 'Show Markdown preview'],
      readOnly: ['只读', 'Read only'], emptyFile: ['文档内容为空', 'This document is empty'],
      discussions: ['提案讨论', 'Discussions'], swarmRunning: ['执行中', 'working'],
      planning: ['规划中', 'Planning'], ready: ['待实施', 'Ready to start'],
      implementing: ['实施中', 'Implementing'], toArchive: ['待归档', 'Ready to archive'],
      checklist: ['实现进度', 'Implementation'], pending: ['暂无清单', 'No checklist'],
      activity: ['会话动态', 'Sessions'], waiting: ['等待处理', 'Waiting for you'],
      attention: ['需要关注', 'Needs attention'], executing: ['执行中', 'Running'],
      reviewing: ['审查中', 'In review'], paused: ['已暂停', 'Paused'], stalled: ['无人推进', 'No one working'],
      history: ['已归档，仅供查阅。', 'Archived. Read only.'], refresh: ['刷新变更', 'Refresh changes'],
      close: ['关闭', 'Close'], remove: ['删除任务', 'Delete task'], confirm: ['确认删除', 'Confirm deletion'],
      keep: ['只删除任务和关联，所有会话都会保留。', 'Only the task and links will be deleted. All sessions will be kept.'],
      empty: ['暂无 OpenSpec 变更', 'No OpenSpec changes'],
      hint: ['点击「新建变更」，用 Spec Planner 讨论提案，或手动创建。', 'Choose New change to plan with Spec Planner or create manually.'],
      menu: ['关联 OpenSpec 变更…', 'Link to OpenSpec change…'], link: ['关联 OpenSpec 变更', 'Link to OpenSpec change'],
      linked: ['已关联', 'Linked'], sessions: ['协作成员', 'Members'],
      shared: ['共享提示词', 'Shared prompt'], sharedHint: ['写给所有关联会话。原有备注不会共享。', 'For all linked sessions. Notes stay private.'],
      sharedOn: ['将共享提示词传给新成员', 'New members receive the shared prompt'],
      member: ['成员设置', 'Member settings'], role: ['角色', 'Role'], custom: ['输入角色或选择下方常用角色', 'Enter a role or pick a suggestion'],
      noRole: ['未设角色', 'No role'], contacts: ['通讯录', 'Contacts'],
      contactHint: ['只给当前成员提供所选会话的角色和 ID。双向联系需分别勾选。', 'Only this member receives the selected roles and IDs. Configure the reverse direction separately.'],
      noContacts: ['再关联一个会话即可添加联系人。', 'Link another session to add a contact.'],
      instructions: ['成员协作指令（Planner 可查看）', 'Member instructions (visible to Planner)'],
      example: ['例如，完成开发和测试后，请向 Reviewer 发送审查请求，附修改范围和测试结果。', 'For example, after tests pass, send Reviewer a review request with the changes and test results.'],
      delivery: ['下一次模型请求时生效。保存不会发信。请启用 DSH 的 session_send_message 并明确指示何时发给谁。通讯录不限制工具权限。', 'Applies on the next model request. Saving sends nothing. Enable DSH session_send_message and explicitly say who to contact and when. Contacts do not restrict tool access.'],
      more: ['关联已有会话', 'Link existing session'], unlink: ['解除关联', 'Unlink'],
      start: ['新建关联会话', 'New linked session'], untitled: ['未命名会话', 'Untitled session'],
      none: ['尚未关联会话', 'No sessions linked'], find: ['搜索变更', 'Search changes'],
      search: ['搜索此工作区的会话', 'Search sessions in this workspace'],
      noMatches: ['没有匹配项', 'No matches'], back: ['返回', 'Back'],
      noChoices: ['暂无可关联的变更，可在此新建。', 'No eligible changes. Create one here.'],
      loading: ['正在加载…', 'Loading…'], saving: ['正在保存…', 'Saving…'],
      outdated: ['请将 thread-shelves 更新到 1.1.1 或更高版本并重新加载 DSH。', 'Update thread-shelves to 1.1.1 or later and reload DSH.'],
      error: ['未能读取或保存看板数据，请重试。', 'Could not load or save board data. Please retry.'],
      createError: ['无法创建会话，请检查工作区。', 'Could not create a session. Check the workspace.'],
      linkError: ['已创建会话，但关联未保存。请刷新后重新关联。', 'Session created, but linking failed. Refresh and link it again.'],
      conflict: ['协作信息已更新，请刷新后重试。', 'Collaboration settings have changed. Refresh and try again.'],
      reload: ['刷新', 'Refresh'], settle: ['收尾', 'Settle'], wake: ['唤醒', 'Wake'], unsettle: ['重新激活', 'Reactivate'],
      discard: ['放弃更改并刷新', 'Discard changes and refresh'],
      unavailable: ['会话或工作区暂不可用，已有记录会保留。', 'Session or workspace unavailable. Existing records are kept.'],
    }
    const dictionary = index => Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[index]]))
    // OpenSpec prose only. Keep document text as data, never HTML or resource URLs.
    function inlineParts(text) {
      const parts = []
      const pattern = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*/g
      let start = 0
      for (const match of text.matchAll(pattern)) {
        if (match.index > start) parts.push(text.slice(start, match.index))
        const index = match.slice(1).findIndex(value => value !== undefined)
        parts.push({ tag: ['code', 'strong', 'del', 'em'][index], text: match[index + 1] })
        start = match.index + match[0].length
      }
      if (start < text.length) parts.push(text.slice(start))
      return parts
    }

    function documentBlocks(text) {
      const lines = text.split(/\r\n?|\n/)
      const blocks = []
      const cells = line => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
        .map(cell => cell.trim().replace(/\\\|/g, '|'))
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim()
        if (!line) continue
        const fence = /^(`{3,}|~{3,})/.exec(line)
        if (fence) {
          const start = ++i
          while (i < lines.length) {
            const end = lines[i].trim()
            if (end.startsWith(fence[1]) && /^(`+|~+)$/.test(end)) break
            i++
          }
          blocks.push({ tag: 'pre', text: lines.slice(start, i).join('\n') })
          continue
        }
        const heading = /^(#{1,6})\s+(.+)/.exec(line)
        if (heading) {
          blocks.push({ tag: 'h' + heading[1].length, text: heading[2] })
          continue
        }
        if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
          blocks.push({ tag: 'hr' })
          continue
        }
        if (line.includes('|') && lines[i + 1]?.includes('|')) {
          const separator = cells(lines[i + 1])
          const headers = cells(line)
          if (headers.length === separator.length && separator.every(cell => /^:?-+:?$/.test(cell))) {
            const rows = []
            i++
            while (lines[i + 1]?.includes('|')) rows.push(cells(lines[++i]))
            blocks.push({ tag: 'table', headers, rows })
            continue
          }
        }
        const item = /^([-*+]|(\d{1,9})[.)])(?:\s+|(?=\[))(.+)/.exec(line)
        const previous = blocks.at(-1)
        const adjacent = i > 0 && lines[i - 1].trim()
        if (item) {
          const tag = item[2] ? 'ol' : 'ul'
          // Match the checklist syntax accepted by openspec.js, excluding Markdown links.
          const check = /^\[\s*([^\]\s]?)\s*\](?![([])\s*/.exec(item[3])
          const indent = Math.min(6, lines[i].search(/\S/) / 2)
          if (!adjacent || previous?.tag !== tag) blocks.push({ tag, start: item[2] && Number(item[2]), items: [] })
          const checked = check ? /^x$/i.test(check[1]) : undefined
          blocks.at(-1).items.push({ indent, checked,
            text: check && (!check[1] || checked) ? item[3].slice(check[0].length) : item[3] })
          continue
        }
        const quote = line.startsWith('>')
        const tag = quote ? 'blockquote' : 'p'
        const content = quote ? line.slice(1).trim() : line
        if (adjacent && previous?.tag === tag) previous.text += '\n' + content
        else if (adjacent && previous?.items && !quote && /^\s/.test(lines[i])) previous.items.at(-1).text += '\n' + content
        else blocks.push({ tag, text: content })
      }
      return blocks
    }

    function markdownBlock(block, key) {
      const inline = text => inlineParts(text).map((part, i) =>
        typeof part === 'string' ? part : h(part.tag, { key: i }, part.text))
      if (block.tag === 'hr') return h('hr', { key })
      if (block.tag === 'pre') return h('pre', { key }, h('code', null, block.text))
      if (block.tag === 'table') {
        const cells = (tag, row) => row.map((cell, i) => h(tag, { key: i }, inline(cell)))
        return h('div', { className: 'tb-table', key }, h('table', null,
          h('thead', null, h('tr', null, cells('th', block.headers))),
          h('tbody', null, block.rows.map((row, i) => h('tr', { key: i }, cells('td', row))))))
      }
      if (block.items) return h(block.tag, { key, start: block.start }, block.items.map((item, i) =>
        h('li', { key: i, style: { marginInlineStart: item.indent + 'em' }, 'data-checked': item.checked },
          item.checked !== undefined && h('input', { type: 'checkbox', checked: item.checked, disabled: true, 'aria-label': item.text }),
          inline(item.text))))
      return h(block.tag, { key }, inline(block.text))
    }

    // Only the Change checklist determines its lane. Archiving is a separate OpenSpec operation.
    function phaseOf({ done, total }) {
      if (!total) return 'planning'
      if (!done) return 'ready'
      return done === total ? 'toArchive' : 'implementing'
    }

    function localRow(task, rows, id) {
      const row = rows.get(id)
      return row?.workspaceId === task.workspaceId ? row : undefined
    }

    function displayState(row) {
      if (!row) return 'missing'
      // Snoozing a running session leaves the agent working in the background.
      if (row.state === 'snoozed' && row.canSettle === false) return 'working'
      // Thread Shelves keeps a pending interaction in Active and blocks settling it.
      if (row.state === 'active' && row.canSettle === false) return 'waiting'
      return row.autoSettled && row.state === 'settled' ? 'auto' : row.state
    }

    const priority = ['waiting', 'working', 'active', 'snoozed', 'missing', 'settled', 'auto', 'archived']
    function activityOf(task, rows) {
      const roles = new Map(task.members?.map(member => [member.sessionId, member.role]))
      const sessions = task.sessionIds.map(id => {
        const row = localRow(task, rows, id)
        return { id, role: roles.get(id), title: row?.title || '', state: displayState(row) }
      })
      sessions.sort((a, b) => priority.indexOf(a.state) - priority.indexOf(b.state))
      const first = sessions[0]?.state
      let hint
      if (first === 'waiting') hint = 'attention'
      else if (first === 'working') {
        const reviewing = phaseOf(task.progress) === 'toArchive' && sessions.some(item =>
          item.state === 'working' && /^(reviewer|审查员|审核员|评审员)$/i.test(item.role))
        hint = reviewing ? 'reviewing' : 'executing'
      } else if (!sessions.some(item => item.state === 'missing')) {
        if (first === 'snoozed') hint = 'paused'
        if ((first === 'settled' || first === 'auto') && task.progress.done < task.progress.total) hint = 'stalled'
      }
      return { sessions, hint }
    }

    function creationModes(draft) {
      // Linking a session or migrating a record requires creating and binding in one save.
      return draft.id || draft.sessionIds.length ? ['manual'] : ['viaPlanner', 'manual']
    }

    function inTab(task, tab) {
      return task.kind === tab || (tab === 'legacy' && task.kind === 'missing')
    }

    function workspaceName(item) {
      // Keep the board usable during a staggered update from Thread Shelves 1.1.1.
      return item.workspaceLabel || item.displayTitle || item.path?.split(/[\\/]/).filter(Boolean).at(-1) || item.workspaceId
    }

    function link(task, id) {
      return { ...task, sessionIds: [...new Set([...task.sessionIds, id])] }
    }

    function memberOf(task, sessionId) {
      return task.members?.find(m => m.sessionId === sessionId) || { sessionId, role: '', contacts: [], instructions: '' }
    }

    function withMember(task, member) {
      const members = (task.members || []).filter(m => m.sessionId !== member.sessionId)
      if (member.role.trim() || member.contacts.length || member.instructions.trim()) members.push(member)
      return { ...task, members }
    }

    function unlink(task, id) {
      return { ...task, sessionIds: task.sessionIds.filter(other => other !== id),
        members: (task.members || []).filter(m => m.sessionId !== id)
          .map(m => ({ ...m, contacts: m.contacts.filter(other => other !== id) })) }
    }

    function createView() {
      let state = { workspace: '', target: null, tasks: [], projects: [], tab: 'change', loaded: false, error: '', busy: false }
      const listeners = new Set()
      function set(delta) {
        state = { ...state, ...delta }
        for (const fn of listeners) fn()
      }
      return { set, get: () => state, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) } }
    }

    async function request(input) {
      const response = await fetch('/api/local-task-board/tasks', {
        method: input ? 'POST' : 'GET', cache: 'no-store',
        headers: { 'x-task-board': '1', 'Content-Type': 'application/json' },
        body: input && JSON.stringify(input),
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}))
        throw new Error(problem.error || (response.status === 409 ? 'conflict' : 'error'))
      }
      return response.json()
    }

    // One lightweight read per visible sidebar, including changes made by
    // Planner tools in other sessions. Never mount the board or scan per row.
    function sessionMetaStore() {
      const listeners = new Set()
      let index = new Map(), pending, timer
      async function refresh() {
        if (pending || !listeners.size || window.document.hidden) return
        const token = pending = {}
        try {
          const { links } = await request({ action: 'sessionMeta' })
          if (pending !== token) return
          const next = new Map()
          for (const link of links) {
            if (!next.has(link.sessionId)) next.set(link.sessionId, [])
            next.get(link.sessionId).push(link)
          }
          for (const [id, rows] of next) {
            const previous = index.get(id)
            if (previous && JSON.stringify(previous) === JSON.stringify(rows)) next.set(id, previous)
          }
          index = next
          for (const notify of listeners) notify()
        } catch {
          // An older or restarting Host may not expose this optional read yet.
        } finally {
          if (pending === token) pending = undefined
        }
      }
      function subscribe(notify) {
        listeners.add(notify)
        if (listeners.size === 1) {
          refresh()
          timer = window.setInterval(refresh, 10000)
          window.addEventListener('focus', refresh)
          window.document.addEventListener('visibilitychange', refresh)
        }
        return () => {
          listeners.delete(notify)
          if (listeners.size) return
          pending = undefined
          index = new Map()
          window.clearInterval(timer)
          window.removeEventListener('focus', refresh)
          window.document.removeEventListener('visibilitychange', refresh)
        }
      }
      return { subscribe, get: id => index.get(id) }
    }

    function controller(ctx, send = request) {
      const view = createView()
      let generation = 0, scanning = false
      async function refresh() {
        if (view.get().busy || scanning) return
        scanning = true
        const n = ++generation
        try {
          const { tasks, projects = [], planners = [], roleLibrary } = await send()
          if (generation === n) view.set({ tasks, projects, planners, roleLibrary, loaded: true, error: '' })
        } catch {
          if (generation === n) view.set({ error: 'error' })
        } finally {
          scanning = false
        }
      }
      async function save(action, task, after, createSession = false) {
        if (view.get().busy) return
        generation++
        view.set({ busy: true, error: '' })
        let id
        try {
          if (createSession) {
            const planner = createSession === 'spec-planner'
            id = await ctx.sessions.create({ workspaceId: task.workspaceId, ...(planner ? { agentPreset: 'spec-planner' } : {}) })
            task = link(task, id)
            if (planner) task = withMember(task, { ...memberOf(task, id), role: 'Planner' })
          }
          const result = await send({ action, task })
          view.set({ tasks: result.tasks, projects: result.projects || [], planners: result.planners || [], roleLibrary: result.roleLibrary, loaded: true, busy: false })
          after(result.id)
        } catch (error) {
          view.set({ busy: false, error: createSession ? (id ? 'linkError' : 'createError') :
            Object.hasOwn(labels, error.message) ? error.message : 'error' })
          return
        }
        if (id) ctx.uiWorkspace.openSession(id)
      }
      async function explore(workspaceId, prompt, close) {
        if (view.get().busy) return
        generation++
        view.set({ busy: true, error: '' })
        try {
          // startSession can reuse a blank session already bound to another change.
          const input = ctx.get('conversation')?.input
          if (!input) throw new Error('Conversation input unavailable')
          const id = await ctx.sessions.create({ workspaceId, agentPreset: 'spec-planner' })
          const ref = ctx.sessions.retain(id, { source: 'controllerOperation', facets: { conversation: true } })
          try {
            if (input.requestDraftInitialization(ref.binding, { prompt, whenDraftExists: 'keep' }) !== 'applied') {
              throw new Error('Draft not applied')
            }
            ctx.uiWorkspace.openSession(id)
          } finally { ref.release() }
          view.set({ busy: false })
          close()
        } catch {
          view.set({ busy: false, error: 'draftError' })
        }
      }
      return { view, refresh, save, explore }
    }

    function install(ctx) {
      ctx.effect(() => ctx.locale.register(PANEL, { zh: dictionary(0), en: dictionary(1) }), 'task-board: labels')
      const t = ctx.locale.bind(PANEL)
      const { view, refresh, save, explore: openPlanner } = controller(ctx)
      const useView = () => useSyncExternalStore(view.subscribe, view.get)
      const button = (label, onClick, className = '', disabled = false) =>
        h('button', { type: 'button', className, onClick, disabled }, label)

      function BoardIcon({ size = 21 }) {
        return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
          strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
          h('path', { d: 'M8 8v8m4-8v5m4-5v3' }))
      }

      const metadata = sessionMetaStore()
      function SessionMeta({ sessionId, workspaceId }) {
        const links = useSyncExternalStore(metadata.subscribe, () => metadata.get(sessionId))
        const matches = links?.filter(link => link.workspaceId === workspaceId)
        if (!matches?.length) return null
        const { changeId, role } = matches[0]
        const title = matches.map(link => [link.changeId, link.title !== link.changeId && link.title, link.role]
          .filter(Boolean).join(' · ')).join('\n')
        return h('span', { className: 'tb-session-meta', title },
          h(BoardIcon, { size: 12 }),
          h('span', { className: 'tb-session-change', dir: 'ltr' }, changeId),
          matches.length > 1 && h('span', { className: 'tb-session-more' }, '+' + (matches.length - 1)),
          role && h('span', { className: 'tb-session-role' }, role))
      }

      // Let the shared menu render and dismiss the row, including keyboard
      // selection. Only the glyph and the action belong to this plugin.
      function registerSessionMenu() {
        const key = 'taskBoard.addSession'
        slot({ name: 'contextMenu.icon', key }, () => h(BoardIcon, { size: 14 }))
        ctx.effect(() => ctx.contextMenus.register({
          id: key, target: 'session', order: 590,
          observe: () => [ctx.locale, ctx.workspaces.list],
          resolve({ sessionId, displayTitle }) {
            if (ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)) return []
            return [{
              id: 'add', label: t('menu'), icon: { key },
              run() {
                view.set({ target: { sessionId, displayTitle }, error: '' })
                ctx.layout.selectPanel(PANEL)
              },
            }]
          },
        }), 'task-board: session menu')
      }

      const { WorkspaceIcon, useWorkspaceNavigation = items => items } = ctx.threadShelves
      const glyph = item => WorkspaceIcon && h(WorkspaceIcon, { identity: item?.workspaceStyle, size: 16 })

      function Sidebar() {
        const { workspace, tasks: allTasks, tab } = useView()
        const tasks = allTasks.filter(task => inTab(task, tab))
        const { items } = ctx.threadShelves.useWorkspaceList()
        const spaces = useWorkspaceNavigation(items)
        const scope = spaces.some(item => item.workspaceId === workspace) ? workspace : ''
        const counts = new Map()
        for (const task of tasks) counts.set(task.workspaceId, (counts.get(task.workspaceId) || 0) + 1)
        function row(item) {
          const id = item?.workspaceId || ''
          const name = item ? workspaceName(item) : t('all')
          return h('button', { type: 'button', key: id, title: item?.path || name, 'aria-pressed': scope === id,
            onClick: () => view.set({ workspace: id }) }, glyph(item),
            h('span', { className: 'tb-name' }, name), h('small', null, id ? counts.get(id) || 0 : tasks.length))
        }
        return h('nav', { className: 'tb-root tb-side', 'aria-label': t('workspace') },
          row(null), h('h4', null, t('workspace')), spaces.map(row))
      }

      function WorkspaceSelect({ items, value, onChange, disabled, filter }) {
        const selected = items.find(item => item.workspaceId === value)
        return h('span', { className: 'tb-select' }, glyph(selected),
          h('select', { value, disabled, title: selected?.path, 'aria-label': t('workspace'),
            onChange: event => onChange(event.target.value) },
            filter && h('option', { value: '' }, t('all')),
            !filter && !selected && h('option', { value }, t('missing')),
            items.map(item => h('option', { key: item.workspaceId, value: item.workspaceId, title: item.path },
              workspaceName(item)))),
          h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
            strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
            h('path', { d: 'M3 6l5 5 5-5' })))
      }

      function Modal({ title, close, children }) {
        const ref = useRef(null)
        useLayoutEffect(() => {
          const dialog = ref.current
          dialog.showModal()
          dialog.querySelector('input, textarea, [data-first]')?.focus()
          return () => dialog.close()
        }, [])
        return h('dialog', { className: 'tb-modal', ref, 'aria-label': title,
          onCancel: event => { event.preventDefault(); close() } },
          h('header', null, h('h3', null, title), h('button', { type: 'button', 'aria-label': t('close'),
            onClick: close, className: 'tb-cross' },
            h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
              strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': true }, h('path', { d: 'M3 3l10 10M13 3L3 13' })))), children)
      }

      function Editor({ draft, submit, close }) {
        const [description, setDescription] = useState(draft.description)
        const [sharedPrompt, setSharedPrompt] = useState(draft.sharedPrompt || '')
        return h('form', { onSubmit: event => {
          event.preventDefault()
          submit({ ...draft, description, sharedPrompt })
        } },
        h('strong', null, draft.changeId),
        h('label', null, t('description'), h('textarea', { rows: 3, maxLength: 8000, value: description,
          onChange: e => setDescription(e.target.value) })),
        h('label', null, t('shared'), h('textarea', { rows: 4, maxLength: 4000, value: sharedPrompt,
          onChange: e => setSharedPrompt(e.target.value) }),
          h('small', null, t('sharedHint'))),
        h('footer', null, button(t('cancel'), close),
          h('button', { className: 'tb-primary', type: 'submit' }, t('save'))))
      }

      function changeLabel(item) {
        return item.title === item.changeId ? item.title : item.title + ' · ' + item.changeId
      }

      function NewChange({ draft, items, submit, close }) {
        const [workspaceId, setWorkspace] = useState(draft.workspaceId)
        const [title, setTitle] = useState(draft.title)
        const [changeId, setId] = useState('')
        const [goal, setGoal] = useState('')
        const modes = creationModes(draft)
        const [mode, setMode] = useState(modes[0])
        const explore = mode === 'viaPlanner'
        const locked = modes.length === 1
        const valid = !!workspaceId && (explore || (title.trim() && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(changeId)))
        return h('form', { onSubmit: event => {
          event.preventDefault()
          if (!valid) return
          if (explore) {
            openPlanner(workspaceId, [t('explorePrompt'), goal].filter(Boolean).join('\n\n'), close)
          } else submit({ ...draft, workspaceId, changeId, title, goal })
        } },
        !locked && h('div', { className: 'tb-switch', role: 'group', 'aria-label': t('creationMode') }, modes.map(key =>
          h('button', { key, type: 'button', 'aria-pressed': mode === key, onClick: () => {
            if (key !== mode) {
              view.set({ error: '' })
              setMode(key)
            }
          } }, t(key)))),
        h('label', null, t('workspace'), h(WorkspaceSelect, { items, value: workspaceId, disabled: locked, onChange: setWorkspace })),
        !explore && h('label', null, t('slug'), h('input', { required: true, maxLength: 120, value: changeId,
          placeholder: 'add-excel-import', onChange: e => setId(e.target.value) }), h('small', null, t('slugHint'))),
        !explore && h('label', null, t('name'), h('input', { required: true, maxLength: 160, value: title,
          onChange: e => setTitle(e.target.value) })),
        h('label', null, t(explore ? 'requirement' : 'goal'), h('textarea', { rows: 3, maxLength: 8000, value: goal,
          onChange: e => setGoal(e.target.value) })),
        h('p', null, t(explore ? 'exploreHelp' : 'writes')),
        h('footer', null, button(t('cancel'), close),
          h('button', { className: 'tb-primary', type: 'submit', disabled: !valid }, t(explore ? 'openDraft' : 'new'))))
      }

      function Documents({ task, back }) {
        const [files, setFiles] = useState(null)
        const [name, setName] = useState('')
        const [problem, setProblem] = useState('')
        useEffect(() => {
          let live = true
          request({ action: 'documents', workspaceId: task.workspaceId, changeId: task.changeId,
            archived: task.kind === 'archive' }).then(result => {
            if (live) setFiles(result.files)
          }).catch(error => { if (live) setProblem(error.message) })
          return () => { live = false }
        }, [task.workspaceId, task.changeId, task.kind])
        const selected = files?.find(file => file.name === name) || files?.[0]
        const [raw, setRaw] = useState(false)
        const reader = useRef(null)
        const position = useRef(0)
        function togglePreview() {
          const el = reader.current
          position.current = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)
          setRaw(value => !value)
        }
        useLayoutEffect(() => {
          const el = reader.current
          if (el) el.scrollTop = position.current * (el.scrollHeight - el.clientHeight)
        }, [raw])
        const preview = React.useMemo(() => selected && !raw && documentBlocks(selected.text).map(markdownBlock),
          [selected, raw])
        return h(React.Fragment, null,
          selected ? h(React.Fragment, null,
            h('div', { className: 'tb-doc-tools' },
              h('select', { value: selected.name, 'aria-label': t('files'), onChange: e => setName(e.target.value) },
                files.map(file => h('option', { key: file.name, value: file.name }, file.name))),
              h('button', { type: 'button', 'aria-pressed': !raw, onClick: togglePreview,
                title: t(raw ? 'showPreview' : 'showSource') },
                h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                  h('path', { d: 'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12Z' }),
                  h('circle', { cx: 12, cy: 12, r: 3 }),
                  raw && h('path', { d: 'M3 3L21 21' })),
                t('preview'))),
            h('div', { className: 'tb-doc', tabIndex: 0, role: 'region', 'aria-label': selected.name,
              key: selected.name, ref: reader },
              !selected.text.trim() ? h('p', null, t('emptyFile')) :
                raw ? h('pre', { className: 'tb-source' }, selected.text) :
                  h('article', { className: 'tb-markdown' }, preview)))
            : h('p', null, t(problem ? (Object.hasOwn(labels, problem) ? problem : 'error') : files ? 'noFiles' : 'loading')),
          h('footer', null, selected && h('small', { className: 'tb-readonly' }, t('readOnly')), button(t('back'), back)))
      }

      function Progress({ task }) {
        if (task.kind !== 'change') return null
        const { done, total } = task.progress
        if (!total) return h('small', null, t('pending'))
        return h('div', { className: 'tb-progress' },
          h('progress', { max: total, value: done, 'aria-label': t('checklist') }),
          h('small', null, done + '/' + total))
      }

      function Picker({ model, task, select, back }) {
        const [query, setQuery] = useState('')
        const rows = [...model.rows.values()].filter(row => row.workspaceId === task.workspaceId
          && row.state !== 'archived' && !task.sessionIds.includes(row.id)
          && (row.title || t('untitled')).toLowerCase().includes(query.trim().toLowerCase()))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        return h(React.Fragment, null,
          task.sharedPrompt?.trim() && h('p', null, t('sharedOn')),
          h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'),
            value: query, onChange: e => setQuery(e.target.value) }),
          h('div', { className: 'tb-list' }, rows.length ? rows.map(row => h('button', { type: 'button', key: row.id,
            onClick: () => select(row.id) }, h('span', null, row.title || t('untitled') + ' · ' + row.id.slice(-6)), h('small', null, t(displayState(row)))))
            : h('p', null, t('noMatches'))), h('footer', null, button(t('back'), back)))
      }

      function MemberEditor({ draft, sessionId, model, submit, back }) {
        const roles = useView().roleLibrary
        const [member, setMember] = useState(() => memberOf(draft, sessionId))
        const patch = delta => setMember(current => ({ ...current, ...delta }))
        const contacts = draft.sessionIds.filter(id => id !== sessionId)
        const name = id => {
          const row = model.rows.get(id)
          return row?.workspaceId === draft.workspaceId && row.title ? row.title : t('untitled')
        }
        return h('form', { onSubmit: e => { e.preventDefault(); submit(withMember(draft, member)) } },
          h('div', { className: 'tb-identity' }, h('strong', null, name(sessionId)), h('small', null, sessionId)),
          h('label', null, t('role'), h('input', { value: member.role, maxLength: 48, placeholder: t('custom'),
            onChange: e => patch({ role: e.target.value }) })),
          h('div', { className: 'tb-roles' }, (roles?.names.length ? roles.names : roles?.suggested || []).map(role =>
            h('button', { type: 'button', key: role, 'aria-pressed': member.role === role,
              onClick: () => patch({ role: member.role === role ? '' : role }) }, role))),
          member.role.trim() && !roles?.names.some(name => name.toLowerCase() === member.role.trim().toLowerCase())
            && h('small', null, t('roleLabel')),
          h('fieldset', { className: 'tb-directory' },
            h('legend', null, t('contacts')),
            h('small', null, t(contacts.length ? 'contactHint' : 'noContacts')),
            h('div', { className: 'tb-options' }, contacts.map(id => {
              const row = model.rows.get(id)
              const available = row?.workspaceId === draft.workspaceId && row.state !== 'archived'
              const checked = member.contacts.includes(id)
              return h('label', { key: id, title: id },
                h('input', { type: 'checkbox', checked, disabled: !available && !checked,
                  onChange: e => patch({ contacts: e.target.checked ? [...member.contacts, id]
                    : member.contacts.filter(other => other !== id) }) }),
                h('span', null, name(id)),
                h('small', null, (available ? memberOf(draft, id).role || t('noRole') : t('missing')) + ' · ' + id.slice(-6)))
            }))),
          h('label', null, t('instructions'), h('textarea', { rows: 3, maxLength: 2000,
            placeholder: t('example'), value: member.instructions, onChange: e => patch({ instructions: e.target.value }) }),
            h('small', null, t('delivery'))),
          h('footer', null, button(t('cancel'), back), h('button', { className: 'tb-primary', type: 'submit' }, t('save'))))
      }

      function Details({ task, model, go, update, close }) {
        const available = model.workspaces.some(w => w.workspaceId === task.workspaceId)
        return h(React.Fragment, null,
          h('div', { className: 'tb-change-meta' }, h('small', null, task.changeId),
            h('small', null, t(phaseOf(task.progress))), button(t('files'), () => go('files'))),
          h(Progress, { task }),
          task.summary && h('p', { className: 'tb-notes' }, task.summary),
          task.description && h('p', { className: 'tb-notes' }, task.description),
          task.sharedPrompt?.trim() && h('details', { className: 'tb-shared' },
            h('summary', null, t('shared')), h('p', { className: 'tb-notes' }, task.sharedPrompt)),
          h('header', null, h('h4', null, t('sessions') + ' · ' + task.sessionIds.length),
            button(t('more'), () => go('more'), '', !available)),
          !available && h('p', null, t('unavailable')),
          h('div', { className: 'tb-list' }, !task.sessionIds.length && h('p', null, t('none')),
            task.sessionIds.map(id => {
              const row = localRow(task, model.rows, id)
              const state = row?.state ?? 'missing'
              const action = { active: 'settle', settled: 'unsettle', snoozed: 'wake' }[state]
              const member = memberOf(task, id)
              return h('div', { key: id, className: 'tb-line' },
                h('button', { type: 'button', title: id, disabled: ['missing', 'archived'].includes(state),
                  onClick: () => { close(); model.open(id) } },
                  h('span', null, row?.title || (row ? t('untitled') + ' · ' + id.slice(-6) : id)),
                  h('small', null, t(displayState(row)))),
                h('div', { className: 'tb-member-actions' },
                  h('small', null, (member.role || t('noRole')) + ' · ' + t('contacts') + ' ' + member.contacts.length),
                  button(t('member'), () => go('member', id)),
                  action && !(action === 'settle' && !row.canSettle) && button(t(action), () => model.change(id, action)),
                  button(t('unlink'), () => update(unlink(task, id)))))
            })),
          h('footer', null,
            button(t('edit'), () => go('edit')),
            button(t('planner'), () => save('save', task, close, 'spec-planner'), '', !available),
            button(t('start'), () => save('save', task, close, true), 'tb-primary', !available)))
      }

      function Activity({ task, rows }) {
        const { sessions, hint } = activityOf(task, rows)
        if (!sessions.length) return h('small', { className: 'tb-activity' }, t('none'))
        return h('span', { className: 'tb-activity' },
          h('span', { className: 'tb-activity-head' },
            h('span', null, t('activity') + ' · ' + sessions.length),
            hint && h('strong', { 'data-hint': hint }, t(hint))),
          sessions.slice(0, 3).map(({ id, title, role, state }) =>
            h('span', { className: 'tb-session', key: id, 'data-state': state },
              h('i'), h('span', { title: title || id }, role || title || t('untitled') + ' · ' + id.slice(-6)),
              h('span', null, t(state)))),
          sessions.length > 3 && h('span', null, '+ ' + (sessions.length - 3)))
      }

      function SwarmStatus({ teams, changeId }) {
        if (!teams.length) return null
        const members = teams.flatMap(team => team.members).filter(m => !changeId || m.changeId === changeId)
        const working = members.filter(m => m.state === 'working').length
        return h('small', { className: 'tb-swarm', title: members.map(m =>
          '@' + m.name + ' · ' + m.role + ' · ' + m.state).join('\n') },
          'Swarm · ' + working + '/' + members.length + ' ' + t('swarmRunning'))
      }

      function Card({ task, rows, name, open, teams = [] }) {
        return h('button', { className: 'tb-card', type: 'button', onClick: open },
          h('small', null, name), h('strong', null, task.title),
          task.changeId && task.changeId !== task.title && h('small', { title: task.changeId }, task.changeId),
          (task.summary || task.description) && h('span', { className: 'tb-excerpt' }, task.summary || task.description),
          h(Progress, { task }),
          h(Activity, { task, rows }), h(SwarmStatus, { teams, changeId: task.changeId }))
      }

      function CliNotice() {
        const [status, setStatus] = useState(null)
        const pending = useRef(false)
        async function check(action = 'checkCli') {
          if (pending.current) return
          pending.current = true
          const installing = action === 'installCli' || action === 'updateCli'
          if (action !== 'checkCli') setStatus({ busy: installing ? 'cliInstalling' : 'cliChecking' })
          try {
            setStatus(await request({ action, version: action === 'updateCli' ? status.latest : undefined }))
          } catch {
            setStatus({ ...status, message: installing ? 'cliFailed' : 'cliCheckFailed' })
          } finally { pending.current = false }
        }
        useEffect(() => { check() }, [])
        if (!status) return null
        if (status.busy) return h('small', { role: 'status', className: 'tb-cli-status' }, t(status.busy))
        const { state, version, latest, managed, message } = status
        if (state === 'ready' && !latest && !message && !status.skillError) {
          return button('OpenSpec ' + version + ' · ' + t('cliCheck'), () => check('checkCliUpdate'), 'tb-cli-status')
        }
        const info = message || (status.skillError ? 'cliSkills' : state === 'missing' ? 'cliMissing' :
          state === 'broken' ? 'cliBroken' : '')
        return h('div', { className: 'tb-cli', role: 'status' },
          h('span', null, version && 'OpenSpec ' + version + (info || !managed ? ' · ' : ''), info && t(info),
            latest && !managed && t('cliExternal') + ' ' + latest),
          state === 'missing' && button(t('cliInstall'), () => check('installCli'), 'tb-primary'),
          latest && managed && button(t('cliUpdate') + ' ' + latest, () => check('updateCli'), 'tb-primary'),
          button(t(state === 'ready' && !status.skillError ? 'close' : 'cliRetry'), () => check()))
      }

      function Board() {
        const model = ctx.threadShelves.useCatalog()
        const { loaded, tasks, projects, planners = [], tab, target, workspace, busy, error, roleLibrary } = useView()
        const [later, setLater] = useState(null)
        const [page, setPage] = useState(null)
        const [query, setQuery] = useState('')
        const spaces = useWorkspaceNavigation(model.workspaces)
        const names = new Map(spaces.map(w => [w.workspaceId, workspaceName(w)]))
        const scope = names.has(workspace) ? workspace : ''
        useEffect(() => {
          refresh()
          const onFocus = () => { if (!view.get().error && !document.hidden) refresh() }
          const timer = window.setInterval(onFocus, 20000)
          window.addEventListener('focus', onFocus)
          return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
        }, [])
        useEffect(() => {
          if (target) {
            setPage({ mode: 'link', target })
            view.set({ target: null })
          }
        }, [target])
        const close = () => {
          if (view.get().busy) return
          if (view.get().loaded) view.set({ error: '' })
          setPage(null)
        }
        const detail = id => setPage({ mode: 'detail', id })
        const task = tasks.find(item => item.id === page?.id)
        const update = next => save('save', next, detail)
        const create = row => setPage({ mode: 'new', draft: {
          workspaceId: row?.workspaceId || scope || spaces[0]?.workspaceId || '',
          title: (row?.title || '').slice(0, 160), description: '', sessionIds: row ? [row.id] : [],
        } })
        const reveal = (next, id) => {
          if (scope && scope !== next.workspaceId) view.set({ workspace: next.workspaceId })
          view.set({ tab: 'change' })
          setQuery('')
          detail(id)
        }
        const ready = loaded && model.ready
        const alert = error && h('div', { className: 'tb-alert', role: 'alert' }, t(error),
          button(t(page?.draft ? 'discard' : 'reload'), () => { setPage(null); refresh() }))
        function content() {
          // Preserve draft text while the Host refreshes either catalog.
          if (page.mode === 'member') return h(MemberEditor, { draft: page.draft, sessionId: page.sessionId,
            model, submit: update, back: () => detail(page.id) })
          if (page.mode === 'new') return h(NewChange, { draft: page.draft, items: spaces, close,
            submit: next => save('scaffold', next, id => reveal(next, id)) })
          if (page.draft) return h(Editor, { draft: page.draft, close, submit: update })
          if (!ready) return !error && h('p', null, t('loading'))
          if (page.mode === 'link') {
            const row = model.rows.get(page.target.sessionId)
            if (!row || row.state === 'archived') return h('p', null, t('unavailable'))
            const choices = tasks.filter(item => item.kind === 'change' && item.workspaceId === row.workspaceId)
            return h(React.Fragment, null,
              h('p', null, row.title || page.target.displayTitle || t('untitled')),
              !choices.length && h('p', null, t('noChoices')),
              h('div', { className: 'tb-list' }, choices.map(item => {
                const linked = item.sessionIds.includes(row.id)
                return h('button', { type: 'button', key: item.id, onClick: () => linked ? reveal(item, item.id)
                  : save('save', link(item, row.id), id => reveal(item, id)) },
                  h('span', null, changeLabel(item)), linked ? h('small', null, t('linked'))
                    : item.sharedPrompt?.trim() && h('small', null, t('sharedOn')))
              })), h('footer', null, button(t('createAndLink'), () => create(row), 'tb-primary')))
          }
          if (!task) return h('p', null, t('unavailable'))
          if (page.mode === 'files' && ['change', 'archive'].includes(task.kind)) {
            return h(Documents, { key: task.changeId, task, back: () => detail(task.id) })
          }
          if (task.kind === 'archive') return h(React.Fragment, null, h('p', null, t('history')),
            h('p', null, 'openspec/changes/archive/' + task.changeId),
            task.sessionIds.map(id => h('p', { key: id }, (memberOf(task, id).role || t('noRole')) + ' · ' + (localRow(task, model.rows, id)?.title || id))),
            h('footer', null, button(t('files'), () => setPage({ mode: 'files', id: task.id }), 'tb-primary')))
          if (page.mode === 'remove') return h(React.Fragment, null, h('strong', null, task.title), h('p', null, t('keep')),
            h('footer', null, button(t('cancel'), () => detail(task.id)),
              button(t('confirm'), () => save('delete', page.original, () => setPage(null)), 'tb-remove')))
          if (task.kind !== 'change') {
            const available = names.has(task.workspaceId)
            const choices = tasks.filter(item => item.kind === 'change' && item.workspaceId === task.workspaceId && item.revision === null)
            return h(React.Fragment, null,
              task.description && h('p', { className: 'tb-notes' }, task.description),
              task.kind === 'missing' && h('p', null, t('unavailableChange')),
              h('p', null, t(!available ? 'unavailable' : choices.length ? 'selectChange' : 'noChoices')),
              choices.length > 0 && h('div', { className: 'tb-list' }, choices.map(item =>
                h('button', { key: item.id, type: 'button', onClick: () =>
                  save('bind', { ...task, changeId: item.changeId }, id => reveal(task, id)) },
                h('span', null, changeLabel(item)), h('small', null, t('bind'))))),
              h('footer', null, task.kind === 'legacy' && button(t('remove'), () =>
                setPage({ mode: 'remove', id: task.id, original: task }), 'tb-remove'),
              button(t('createAndBind'), () => setPage({ mode: 'new', draft: task }), 'tb-primary', !available)))
          }
          if (page.mode === 'more') return h(Picker, { model, task, back: () => detail(task.id),
            select: id => update(link(task, id)) })
          return h(Details, { task, model, update, close,
            go: (mode, sessionId) => setPage({ mode, sessionId, id: task.id, original: task,
              draft: mode === 'edit' || mode === 'member' ? task : undefined }) })
        }
        const groups = Object.fromEntries(lanes.map(key => [key, []]))
        const needle = query.trim().toLowerCase()
        const scoped = tasks.filter(item => !scope || item.workspaceId === scope)
        const sources = projects.filter(item => !scope || item.workspaceId === scope)
        const problems = sources.filter(item => item.error || item.warnings?.length)
        const uninitialized = sources.length && sources.every(item => !item.initialized && !item.error)
        const visible = scoped.filter(item => inTab(item, tab)
          && [item.title, item.changeId, item.summary, item.description].join(' ').toLowerCase().includes(needle))
        const columns = [...lanes]
        if (tab === 'change') {
          const linked = new Set(tasks.flatMap(task => task.sessionIds))
          const teams = new Map()
          groups.discussions = []
          for (const { id, workspaceId, swarm } of planners) {
            const row = model.rows.get(id)
            if (!row || row.workspaceId !== workspaceId || (scope && scope !== workspaceId)) continue
            if (swarm) teams.set(id, swarm)
            if (linked.has(id) || row.state !== 'active') continue
            const title = row.title || t('untitled')
            if (!title.toLowerCase().includes(needle)) continue
            groups.discussions.push(h('button', { type: 'button', key: id, className: 'tb-card',
              onClick: () => model.open(id) }, h('small', null, names.get(workspaceId)),
            h('strong', null, title), h('small', null, 'Spec Planner'),
            swarm && h(SwarmStatus, { teams: [swarm] })))
          }
          if (groups.discussions.length) columns.unshift('discussions')
          for (const item of visible) {
            groups[phaseOf(item.progress)].push(h(Card, { key: item.id, task: item, rows: model.rows,
              teams: item.sessionIds.map(id => teams.get(id)).filter(Boolean),
              name: names.get(item.workspaceId) || t('missing'), open: () => detail(item.id) }))
          }
        }
        return h('section', { className: 'tb-root tb-board', 'aria-label': t('title') },
          h('header', { className: 'tb-tools' },
            h('h2', null, t('title')),
            h(WorkspaceSelect, { items: spaces, value: scope, filter: true, onChange: workspace => view.set({ workspace }) }),
            h('input', { type: 'search', value: query, placeholder: t('find'), 'aria-label': t('find'),
              onChange: e => setQuery(e.target.value) }),
            button('＋ ' + t('new'), () => create(), 'tb-primary', !ready || !spaces.length)),
          h('div', { className: 'tb-switch' },
            ['change', 'archive', 'legacy'].map(key => {
              const count = scoped.filter(item => inTab(item, key)).length
              return (key !== 'legacy' || count || tab === key) ? h('button', { type: 'button', key,
                'aria-pressed': tab === key, onClick: () => { setQuery(''); view.set({ tab: key }) } },
                t(key) + ' · ' + count) : null
            }),
            h(CliNotice), button(t('refresh'), refresh, 'tb-refresh', busy)),
          roleLibrary && !roleLibrary.registered && later !== roleLibrary.available &&
            h('div', { className: 'tb-alert', role: 'status' },
              h('span', null, roleLibrary.available ? t('roleOffer') + ' ' + roleLibrary.suggested.join(' · ') : t('roleMissing')),
              roleLibrary.available && button(t('roleRegister'), () => save('registerRoles', undefined, () => {}), 'tb-primary', busy),
              button(t('roleLater'), () => setLater(roleLibrary.available))),
          problems.length > 0 && h('div', { className: 'tb-alert', role: 'status' }, t('scanError'),
            problems.map(item => names.get(item.workspaceId)).join('、')),
          !page && alert,
          !ready ? !error && h('p', null, t('loading')) :
            !visible.length && !groups.discussions?.length ? h('div', { className: 'tb-empty' }, h('h3', null, t(needle || tab !== 'change' ? 'noMatches' : 'empty')),
              !needle && tab === 'change' && h('p', null, t(!spaces.length ? 'unavailable' : uninitialized ? 'initialize' : 'hint'))) :
              tab !== 'change' ? h('div', { className: 'tb-records' }, visible.map(item =>
                h('button', { type: 'button', key: item.id, onClick: () => detail(item.id) },
                  h('small', null, names.get(item.workspaceId) || t('missing')), h('strong', null, item.title),
                  h('span', null, t(tab === 'archive' ? 'files' : 'bind'))))) :
              h('div', { className: 'tb-lanes' }, columns.map(key =>
                h('section', { key, 'data-phase': key }, h('h3', null, h('i'), t(key), h('small', null, groups[key].length)),
                  h('div', { className: 'tb-cards' }, groups[key])))),
          page && h(Modal, { key: page.mode, close, title: page.mode === 'detail' ? task?.title || t('missing') : t(page.mode) },
            alert, busy && h('p', { role: 'status' }, t('saving')),
            page.mode === 'files' && ['change', 'archive'].includes(task?.kind)
              ? h('div', { className: 'tb-reader' }, content())
              : h('fieldset', { disabled: busy || !ready }, content())))
      }

      const slot = (options, component) => ctx.slots.inject(options.name, () => ctx.slots.register(options, component))
      // A marketplace update can activate one bundle before its companion.
      const ready = typeof ctx.threadShelves.useWorkspaceList === 'function'
        && typeof ctx.threadShelves.useCatalog === 'function'
      const UpdateNotice = () => h('section', { className: 'tb-root tb-board', role: 'status' },
        h('h2', null, t('title')), h('p', null, t('outdated')))
      slot({ name: 'main', key: PANEL, locale: PANEL }, ready ? Board : UpdateNotice)
      if (ready) {
        slot({ name: 'sidebarCompact.page', id: PANEL }, () => null)
        slot({ name: 'sidebarCompact.column', key: PANEL }, Sidebar)
        slot({ name: 'threadShelves.sessionMeta', id: 'spec-board', order: 10 }, SessionMeta)
        registerSessionMenu()
      }
      // Both sidebar-compact and the standard shell render this entry.
      slot({ name: 'sidebar.panellist', id: PANEL, order: 30, locale: PANEL, label: () => t('title') }, BoardIcon)
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = CSS
        document.head.appendChild(style)
        return () => style.remove()
      }, 'task-board: styles')
    }

    const CSS = `
.tb-session-meta {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  gap: 4px;
}
.tb-session-meta > svg, .tb-session-more { flex: none; }
.tb-session-change, .tb-session-role {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tb-session-role {
  flex: 0 0 auto;
  box-sizing: border-box;
  max-width: 45%;
  margin-inline-start: auto;
  padding-inline: 5px;
  line-height: 16px;
  border-radius: 4px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12));
  color: var(--dsw-alias-label-secondary, inherit);
}
.tb-root {
  --tb-text: var(--dsw-alias-label-primary);
  --tb-sub: var(--dsw-alias-label-secondary);
  --tb-line: var(--dsw-alias-border-l4);
  --tb-accent: var(--dsw-alias-state-business-primary);
  --tb-hover: var(--dsw-alias-interactive-bg-hover);
  --tb-surface: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, Canvas));
  font-family: var(--dsw-font-family, system-ui, sans-serif);
  color: var(--tb-text); font-size: 13px; line-height: 1.5; min-width: 0; min-height: 0;
}
.tb-root, .tb-root * { box-sizing: border-box; }
.tb-root :is(h2,h3,h4,p,fieldset) { margin: 0; padding: 0; border: 0; min-width: 0; overflow-wrap: anywhere; }
.tb-root :is(h2,h3,h4,strong) { font-weight: 600; }
.tb-root h2 { font-size: 19px; margin-right: auto; }
.tb-root h3 { font-size: 15px; }
.tb-root h4, .tb-root small { font-size: 12px; font-weight: 500; color: var(--tb-sub); }
.tb-root :is(button,input,select,textarea) {
  font: inherit; color: inherit; background: transparent; border: 1px solid var(--tb-line);
  border-radius: 8px; padding: 7px 10px; min-width: 0;
}
.tb-root button { cursor: pointer; }
.tb-root button:enabled:hover:where(:not(.tb-card)) { background: var(--tb-hover); }
.tb-root :disabled { opacity: .56; cursor: default; }
.tb-root :focus-visible { outline: 2px solid var(--tb-accent); outline-offset: -2px; }
.tb-root button.tb-primary {
  background: var(--dsw-alias-button-primary-fill, var(--tb-accent));
  color: var(--dsw-alias-label-primary-foreground); border-color: transparent;
}
.tb-root button.tb-primary:enabled:hover { background: var(--dsw-alias-button-primary-hover, var(--tb-accent)); }
.tb-root button.tb-primary:disabled { opacity: .4; }
.tb-root button.tb-primary:focus-visible { outline-color: currentColor; outline-offset: -4px; }
.tb-root .tb-remove { color: var(--dsw-alias-state-error-primary, var(--tb-text)); margin-right: auto; }
.tb-root :is(header,footer), .tb-side button, .tb-line, .tb-list button, .tb-activity-head, .tb-session, .tb-lanes h3 {
  display: flex; align-items: center; gap: 8px;
}
.tb-root header, .tb-side button, .tb-list button { justify-content: space-between; }
.tb-side, .tb-board { height: 100%; width: 100%; flex: 1; }
.tb-side { padding: 8px 10px; overflow: auto; }
.tb-side h4 { padding: 16px 10px 6px; }
.tb-side button { border: 0; width: 100%; height: 36px; text-align: start; font-size: 14px; }
.tb-side .tb-name { flex: 1; min-width: 0; }
.tb-side small { flex: none; font-variant-numeric: tabular-nums; }
.tb-side button[aria-pressed=true] { background: var(--tb-hover); font-weight: 600; }
.tb-side .tb-name, .tb-list button span, .tb-card small {
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.tb-board { display: flex; flex-direction: column; overflow: hidden; gap: 18px; padding: 22px 22px 14px; }
.tb-tools { flex-wrap: wrap; }
.tb-tools input { width: 160px; max-width: 100%; }
.tb-tools .tb-select { max-width: min(220px,100%); }
.tb-tools select { width: 100%; height: 36px; }
/* Keep a filter when the column is collapsed, unmounted or unavailable. */
:has(> [data-shell-overlay]):has(.tb-side):not([data-sidebar-collapsed]) .tb-tools .tb-select { display: none; }
.tb-empty { margin: auto; text-align: center; padding: 24px; }
.tb-empty p { margin-top: 8px; color: var(--tb-sub); }
.tb-lanes { flex: 1; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(212px,1fr); gap: 14px; overflow-x: auto; min-height: 0; }
.tb-card .tb-swarm { color: var(--tb-accent); }
.tb-lanes section { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.tb-lanes h3 { padding: 4px 5px 12px; font-size: 13px; }
.tb-root [data-phase=planning], .tb-root :is([data-state=settled],[data-state=auto],[data-state=archived],[data-state=missing]) {
  --dot: var(--dsw-alias-label-caption, var(--tb-sub));
}
.tb-root [data-phase=implementing], .tb-root [data-state=active] { --dot: var(--tb-accent); }
.tb-root [data-phase=toArchive], .tb-root [data-state=working] { --dot: var(--dsw-alias-state-success-primary, var(--tb-accent)); }
.tb-root [data-phase=ready], .tb-root :is([data-state=snoozed],[data-state=waiting]) {
  --dot: var(--dsw-alias-state-warn-primary, var(--tb-sub));
}
.tb-root i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--dot); }
.tb-cards { flex: 1; overflow-y: auto; border-radius: 12px; padding: 7px; background: color-mix(in srgb,var(--tb-text) 4%,transparent); }
.tb-root .tb-card {
  display: flex; flex-direction: column; align-items: stretch; text-align: start; gap: 6px;
  width: 100%; background: var(--tb-surface); padding: 12px; border-radius: 10px; margin-bottom: 8px;
}
.tb-root .tb-card:enabled:hover { border-color: var(--tb-accent); }
.tb-card strong { font-size: 14px; overflow-wrap: anywhere; }
.tb-excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; color: var(--tb-sub); }
.tb-card .tb-activity {
  display: flex; flex-direction: column; gap: 5px; margin-top: 4px; padding-top: 8px;
  border-top: 1px solid var(--tb-line); font-size: 12px; color: var(--tb-sub);
}
.tb-activity-head { justify-content: space-between; flex-wrap: wrap; gap: 4px; }
.tb-activity-head strong { font-size: inherit; font-weight: 500; color: var(--tb-accent); }
.tb-activity-head :is([data-hint=attention],[data-hint=stalled]) { color: var(--dsw-alias-state-warn-primary, var(--tb-text)); }
.tb-session { gap: 6px; }
.tb-session i { width: 6px; height: 6px; }
.tb-session span:first-of-type { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--tb-text); }
.tb-session span:last-child { flex: none; }
/* Match the DSH dialog surface while keeping native focus containment and Escape. */
.tb-modal {
  width: min(480px, calc(100vw - 48px)); max-height: calc(100dvh - 2 * max(24px, var(--dsh-frame-overlay-top, 24px)));
  padding: 22px 24px 24px; margin: auto; border: 0; overflow: auto;
  border-radius: var(--dsw-radius-panel, 28px); box-shadow: var(--dsw-elevation-prominent);
  background: var(--tb-surface); color: var(--tb-text); font: inherit; font-size: 14px; line-height: 22px;
}
.tb-modal::backdrop {
  inset: var(--dsh-frame-chrome-top, 0px) 0 0;
  background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur);
}
.tb-modal header { margin-bottom: 12px; }
.tb-modal > header { margin-bottom: 20px; }
.tb-modal > header h3 { font-size: 16px; font-weight: 500; line-height: 24px; }
.tb-modal .tb-cross {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: 28px; height: 28px; padding: 0; border: 0; color: var(--tb-sub); border-radius: var(--dsw-radius-sm, 8px);
}
.tb-modal form { margin: 0; }
.tb-modal label { display: flex; flex-direction: column; gap: 6px; color: var(--tb-sub); }
.tb-modal label + label { margin-top: 16px; }
.tb-modal :is(input,textarea,select) {
  display: block; width: 100%; color: var(--tb-text); background: var(--dsw-alias-bg-layer-1, var(--tb-surface));
  border: .5px solid var(--tb-line); border-radius: var(--dsw-radius-md, 12px); padding: 0 8px;
}
.tb-modal :is(input,select) { height: 32px; }
.tb-modal :is(input,textarea,select):focus { border-color: var(--tb-accent); outline: none; }
.tb-modal textarea { padding: 8px; min-height: 76px; resize: vertical; }
.tb-select { position: relative; min-width: 0; color: var(--tb-text); }
.tb-select select { appearance: none; padding-right: 32px; text-overflow: ellipsis; }
.tb-select > span + select { padding-left: 34px; }
.tb-select > span, .tb-select > svg { position: absolute; top: 50%; transform: translateY(-50%); pointer-events: none; }
.tb-select > span { left: 10px; }
.tb-select > svg { right: 10px; color: var(--tb-sub); }
.tb-modal footer { justify-content: flex-end; flex-wrap: wrap; margin-top: 20px; }
.tb-modal footer button, .tb-tools button {
  height: 36px; border-radius: var(--dsw-radius-md, 12px); padding: 0 14px; font-size: 14px; line-height: 22px;
}
.tb-modal p { margin: 10px 0; color: var(--tb-sub); }
.tb-modal .tb-notes { white-space: pre-wrap; max-height: 22vh; overflow: auto; }
.tb-list { max-height: 38vh; overflow: auto; margin-top: 8px; }
.tb-line { border-bottom: 1px solid var(--tb-line); flex-direction: column; gap: 0; padding: 4px 0 6px; }
.tb-shared { margin-bottom: 16px; background: var(--dsw-alias-bg-layer-1); border-radius: 12px; padding: 8px 10px; }
.tb-shared summary { cursor: pointer; font-weight: 500; }
.tb-member-actions, .tb-roles { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.tb-member-actions { width: 100%; padding-left: 10px; }
.tb-member-actions button, .tb-roles button { font-size: 12px; line-height: 18px; padding: 5px 8px; }
.tb-member-actions button:first-of-type { color: var(--tb-accent); }
.tb-identity { margin-bottom: 14px; overflow-wrap: anywhere; }
.tb-identity small { display: block; }
.tb-roles { margin-top: 8px; gap: 6px; }
.tb-roles button[aria-pressed=true] { border-color: var(--tb-accent); color: var(--tb-accent); }
.tb-modal .tb-directory { margin: 16px 0; }
.tb-directory legend { padding: 0; color: var(--tb-sub); }
.tb-modal small { line-height: 18px; }
.tb-options { max-height: 21vh; overflow-y: auto; margin-top: 6px; }
.tb-options label { flex-direction: row; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; cursor: pointer; }
.tb-options label + label { margin-top: 0; }
.tb-options label:hover { background: var(--tb-hover); }
.tb-options input[type=checkbox] {
  appearance: auto; flex: none; margin: 0; width: 15px; height: 15px; padding: 0; accent-color: var(--tb-accent);
}
.tb-options input[type=checkbox]:focus-visible { outline: 2px solid var(--tb-accent); outline-offset: 2px; }
.tb-options span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tb-text); }
.tb-options small { max-width: 50%; overflow-wrap: anywhere; }
.tb-list button { border: none; text-align: start; }
.tb-list > button, .tb-line > button { width: 100%; }
.tb-list small { flex: none; }
.tb-list > button span, .tb-change-meta small { min-width: 0; overflow-wrap: anywhere; white-space: normal; }
.tb-member-actions > small { flex: 1 1 90px; overflow-wrap: anywhere; }
.tb-alert { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: 8px 0; }
.tb-cli {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px;
  background: var(--tb-hover); border-radius: 10px; color: var(--tb-sub); order: 1; flex: 1 0 100%;
}
.tb-cli span { flex: 1 1 240px; overflow-wrap: anywhere; }
.tb-switch, .tb-change-meta, .tb-progress { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tb-switch button { border: 0; color: var(--tb-sub); padding: 6px 10px; }
.tb-switch button[aria-pressed=true] { color: var(--tb-text); background: var(--tb-hover); font-weight: 600; }
.tb-switch .tb-refresh { margin-left: auto; }
.tb-switch .tb-cli-status { margin-left: auto; font-size: 12px; }
.tb-switch .tb-cli-status + .tb-refresh { margin-left: 0; }
.tb-modal .tb-switch, .tb-change-meta { margin-bottom: 12px; }
.tb-change-meta { justify-content: space-between; }
.tb-progress { width: 100%; padding: 6px 0; }
.tb-progress progress { flex: 1; min-width: 60px; height: 6px; border: 0; appearance: none; }
.tb-progress progress::-webkit-progress-bar { background: var(--tb-hover); border-radius: 6px; }
.tb-progress progress::-webkit-progress-value { background: var(--tb-accent); border-radius: 6px; }
/* The dialog owns the height budget. Only the middle row scrolls. */
.tb-modal[open]:has(> .tb-reader) {
  display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box;
  width: min(860px, calc(100vw - 48px)); height: min(86dvh, 900px);
}
.tb-modal:has(> .tb-reader) > header { flex: none; margin-bottom: 14px; }
.tb-reader {
  flex: 1 1 auto; min-height: 0; min-width: 0; display: grid;
  grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto;
}
.tb-doc-tools { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; }
.tb-doc-tools select { flex: 1 1 0; min-width: 0; }
.tb-doc-tools button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none;
  height: 32px; padding: 0 10px; font-size: 13px; color: var(--tb-sub);
}
.tb-doc-tools button[aria-pressed=true] {
  background: color-mix(in srgb, var(--tb-accent) 10%, transparent);
  border-color: color-mix(in srgb, var(--tb-accent) 45%, transparent); color: var(--tb-accent);
}
.tb-reader > p { grid-row: 2; align-self: center; text-align: center; }
.tb-reader footer { grid-row: 3; margin-top: 12px; }
@media (max-height: 420px) {
  .tb-modal[open]:has(> .tb-reader) { padding: 10px 16px; }
  .tb-modal:has(> .tb-reader) > header, .tb-doc-tools { margin-bottom: 6px; }
  .tb-reader footer { margin-top: 6px; }
}
.tb-readonly { margin-inline-end: auto; }
.tb-doc {
  min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable;
  padding: 8px 12px 8px 4px; user-select: text; cursor: text; overflow-wrap: anywhere; line-height: 1.75;
}
.tb-doc :is(code,pre) { font: 13px/1.65 ui-monospace, Consolas, monospace; tab-size: 4; }
.tb-doc .tb-source { margin: 0; white-space: pre-wrap; }
.tb-markdown > * { margin: 0 0 12px; }
.tb-markdown :is(h1,h2,h3,h4,h5,h6) { color: var(--tb-text); font-size: 15px; font-weight: 600; margin: 22px 0 10px; line-height: 1.45; }
.tb-markdown h1 { font-size: 22px; }
.tb-markdown h2 { font-size: 17px; border-bottom: 1px solid var(--tb-line); padding-bottom: 6px; }
.tb-markdown > :first-child { margin-top: 0; }
.tb-markdown p { color: inherit; white-space: pre-line; }
.tb-markdown blockquote { border-inline-start: 3px solid var(--tb-line); padding-inline-start: 12px; color: var(--tb-sub); white-space: pre-line; }
.tb-markdown hr { border: 0; border-top: 1px solid var(--tb-line); }
.tb-markdown :is(ul,ol) { padding-inline-start: 1.5em; }
.tb-markdown ul { list-style: disc; }
.tb-markdown ol { list-style: decimal; }
.tb-markdown li { margin: 7px 0; white-space: pre-line; }
.tb-markdown li[data-checked] { position: relative; list-style: none; }
.tb-markdown li[data-checked=true] { color: var(--tb-sub); }
.tb-markdown li input[type=checkbox] {
  position: absolute; inset-inline-start: -1.5em; top: .33em; margin: 0; padding: 0; width: 14px; height: 14px;
  appearance: auto; accent-color: var(--tb-accent); opacity: 1;
}
.tb-markdown :not(pre) > code { border-radius: 5px; background: var(--tb-hover); padding: 2px 4px; }
.tb-markdown pre { background: var(--tb-hover); padding: 12px; border-radius: 10px; overflow: auto; white-space: pre; }
.tb-table { overflow: auto; }
.tb-table table { width: 100%; border-collapse: collapse; font-size: 13px; }
.tb-table :is(th,td) { min-width: 6em; border: 1px solid var(--tb-line); padding: 5px 10px; text-align: start; }
.tb-table th { background: var(--tb-hover); }
.tb-records { overflow: auto; display: flex; flex-direction: column; gap: 6px; }
.tb-records button { display: flex; gap: 12px; text-align: start; flex-wrap: wrap; overflow-wrap: anywhere; }
.tb-records span { margin-left: auto; color: var(--tb-accent); }
`
    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'workspaces', 'uiWorkspace', 'threadShelves', 'contextMenus'],
      apply: install,
      __test: { creationModes, documentBlocks, inlineParts, phaseOf, activityOf, link, unlink, withMember, memberOf, controller, CSS },
    }
  },
})
