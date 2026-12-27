window.__ModuleLoader__.load({
  id: '@local/role-library',
  factory(require) {
    const { createElement: h, useId, useState, useEffect, useLayoutEffect, useRef, useSyncExternalStore } = require('react')
    const { createPortal } = require('react-dom')
    const PANEL = 'local-role-library'
    const labels = {
      title: ['角色库', 'Role Library'], roles: ['角色', 'Roles'], sets: ['技能集', 'Skill sets'],
      appearance: ['图标与颜色', 'Icon and color'], icon: ['图标', 'Icon'], color: ['颜色', 'Color'],
      reset: ['恢复默认', 'Reset to defaults'], foreground: ['跟随主题', 'Theme foreground'],
      blue: ['蓝色', 'Blue'], violet: ['紫色', 'Violet'], pink: ['粉色', 'Pink'], red: ['红色', 'Red'],
      orange: ['橙色', 'Orange'], amber: ['琥珀色', 'Amber'], green: ['绿色', 'Green'], teal: ['青色', 'Teal'], slate: ['灰色', 'Slate'],
      custom: ['成员', 'People'], planner: ['剪贴板', 'Clipboard'], developer: ['代码', 'Code'],
      reviewer: ['审核', 'Review'], tester: ['烧瓶', 'Flask'], designer: ['画笔', 'Pencil'], architect: ['架构', 'Architecture'],
      'layers-outline': ['图层', 'Layers'], 'globe-outline': ['地球', 'Globe'], 'browse-outline': ['浏览器', 'Browser'],
      'deliver-doc': ['文档', 'Document'], 'context-injection-outline': ['上下文', 'Context'], 'paper-plane-outline': ['纸飞机', 'Paper plane'],
      'folder-open-outline': ['文件夹', 'Folder'], 'followsystem-outline': ['显示器', 'Display'], 'database-outline': ['数据库', 'Database'],
      'goal-outline': ['目标', 'Target'], 'inspect-outline': ['检查', 'Inspect'], 'shield-outline': ['盾牌', 'Shield'],
      'drag-handle-outline': ['点阵', 'Dots'], 'workspace-tree-outline': ['目录树', 'Tree'],
      back: ['返回列表', 'Back to list'], expand: ['展开侧栏', 'Show sidebar'],
      clearSearch: ['清空搜索', 'Clear search'],
      skillCount: ['技能数', 'Skills'], provider: ['提供商', 'Provider'], modelSettings: ['模型设置', 'Model settings'],
      findRole: ['搜索角色或技能', 'Search roles or skills'], findSet: ['搜索技能集或目录', 'Search skill sets or directories'],
      noResults: ['没有匹配的结果', 'No matching results'], selected: ['只看已选', 'Selected only'],
      provided: ['插件提供', 'Plugin source'], show: ['展开说明', 'Show description'], hide: ['收起说明', 'Collapse description'],
      noPrompt: ['未设置角色提示词', 'No role prompt'], noSkills: ['未挂载技能', 'No skills assigned'],
      details: ['技能详情', 'Skill details'], temporary: ['临时目录，重新生成后路径可能变化', 'Temporary folder. Its path may change on regeneration.'],
      noPath: ['未提供本地路径', 'No local path provided'], separate: ['各技能的文件路径见下方详情', 'See individual file paths below'],
      copyPath: ['复制路径', 'Copy path'], copied: ['已复制', 'Copied'], copyFailed: ['请选中路径手动复制', 'Select the path to copy it manually'],
      add: ['新建角色', 'New role'], newSet: ['添加目录', 'Add directory'], refresh: ['刷新技能', 'Refresh skills'],
      save: ['保存', 'Save'], cancel: ['取消', 'Cancel'], edit: ['编辑角色', 'Edit role'],
      name: ['名称', 'Name'], path: ['技能目录', 'Skill directory'],
      browse: ['选择文件夹', 'Choose folder'], pastePath: ['选择文件夹或粘贴绝对路径', 'Choose a folder or paste its absolute path'],
      manualPath: ['粘贴目录的绝对路径', 'Paste the absolute directory path'],
      pickFailed: ['无法打开目录选择器，请重试或粘贴绝对路径。', 'Could not open the folder picker. Retry or paste an absolute path.'],
      hint: ['扫描目录下的 技能名/SKILL.md 和 .md 文件。仅勾选的技能会挂载到会话。', 'Scans skill-name/SKILL.md and flat .md files. Only selected skills are added to a session.'],
      rolePrompt: ['角色提示词', 'Role Prompt'],
      model: ['默认模型', 'Default model'], effort: ['推理强度', 'Reasoning effort'],
      followDefault: ['由调用方决定', 'Use caller default'], autoEffort: ['跟随模型默认设置', 'Use model default'],
      modelHint: ['用于 Spec Swarm 新建的子代理。已有会话的模型保持不变。', 'Used for new Spec Swarm workers. Existing sessions keep their model.'],
      partial: ['部分模型未能加载，请稍后重试。', 'Some models could not be loaded. Try again later.'],
      modelUnavailable: ['该模型或推理强度已不可用，请重新选择。', 'The model or reasoning effort is no longer available. Select another option.'],
      promptHint: ['分配角色后，提示词会自动加入会话上下文。可描述角色定位、关注重点、工作方式和协作偏好。',
        'Added to the session context when this role is assigned. Describe responsibilities, priorities, working style and collaboration preferences.'],
      skills: ['挂载技能', 'Skills'], remove: ['移除', 'Remove'],
      empty: ['新建角色，或在规格看板中注册推荐角色。', 'Create a role or register suggested roles from Spec Board.'],
      noSets: ['在「技能集」添加目录，或启用提供技能的插件。', 'Add a skill directory under Skill sets or enable a skill provider.'],
      missing: ['当前不可用', 'Unavailable'], none: ['未发现技能', 'No skills found'],
      disabled: ['已停用', 'Disabled'], enable: ['启用', 'Enable'], disable: ['停用', 'Disable'],
      confirm: ['确认移除', 'Confirm removal'], keepFiles: ['保留目录中的文件，关联技能将不可用。', 'Files remain on disk. Linked skills will be unavailable.'],
      removeRole: ['将解除手动分配。看板中的角色名称保留。', 'Manual assignments will be cleared. Board labels will remain.'],
      assign: ['分配角色', 'Assign role'], clear: ['解除手动角色', 'Clear manual role'],
      manualRole: ['手动角色', 'Manual role'],
      manage: ['管理角色…', 'Manage roles…'], emptyMenu: ['暂无角色', 'No roles yet'],
      assigned: ['已分配角色', 'Role assigned'], cleared: ['已解除手动角色', 'Manual role cleared'],
      assignFailed: ['分配失败，请重新打开会话菜单后重试。', 'Could not update role. Reopen the session menu and retry.'],
      menuFailed: ['无法加载角色', 'Could not load roles'],
      loading: ['正在加载…', 'Loading…'], error: ['操作失败，请检查配置并刷新。', 'Request failed. Check the settings and refresh.'],
      directory: ['请选择可访问的文件夹，或检查填写的绝对路径。', 'Choose an accessible folder or check the absolute path.'],
      duplicate: ['名称或目录重复，请检查同名技能。', 'Duplicate name or directory. Check selected skills.'],
      conflict: ['其他窗口已更新配置，请取消编辑并刷新。', 'Settings changed. Cancel and refresh before editing.'],
      search: ['搜索技能', 'Search skills'], used: ['关联角色', 'Used by'], unavailable: ['来源不可用', 'Source unavailable'],
    }
    const dict = i => Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[i]]))
    const routeId = selection => selection ? JSON.stringify([selection.provider, selection.model]) : ''
    const modelLabel = item => [item.provider, item.model, item.reasoning_effort].filter(Boolean).join(' · ')
    const folderName = path => (path.split(/[\\/]/).filter(Boolean).at(-1) || path).slice(0, 100)
    const paths = {
      plus: 'M12 5v14M5 12h14', search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
      back: 'M20 12H4m7-7-7 7 7 7',
      refresh: 'M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6m-5 4a8 8 0 0 0 14 3l3-3m0 6v-6h-6',
      trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
      layers: 'm3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
      folder: 'M3 7V5a1 1 0 0 1 1-1h5l3 3h8a1 1 0 0 1 1 1v11H3zM3 10h18',
      copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
      planner: 'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6m-6 4h4',
      developer: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
      reviewer: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5M7.5 10.5l2 2 4-4',
      tester: 'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
      designer: 'm4 15 12-12 5 5L9 20l-6 1zM13 6l5 5M4 15l5 5',
      architect: 'M8 3h8v6H8zM2 15h8v6H2zM14 15h8v6h-8zM12 9v3m-6 3v-3h12v3',
      'globe-outline': 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',
      'browse-outline': 'M3 5h18v14H3zM3 9h18M6 7h.1M9 7h.1',
      'deliver-doc': 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4',
      'context-injection-outline': 'M8 4H4v16h4M16 4h4v16h-4M8 12h8m-4-4v8',
      'paper-plane-outline': 'M2 10 22 2l-8 20-3-9-9-3Zm9 3L22 2',
      'followsystem-outline': 'M2 4h20v13H2zM12 17v4m-5 0h10',
      'database-outline': 'M4 6a8 3 0 1 0 16 0A8 3 0 1 0 4 6Zm0 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
      'goal-outline': 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 12h.1',
      'inspect-outline': 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
      'shield-outline': 'M12 2 4 5v6q0 6 8 11 8-5 8-11V5zM8 12l3 3 5-6',
      'drag-handle-outline': 'M8 5h.5M15 5h.5M8 12h.5M15 12h.5M8 19h.5M15 19h.5',
      'workspace-tree-outline': 'M3 3h7v5H3zM6 8v11h7m-7-7h7m0-3h8v5h-8zm0 8h8v5h-8z',
    }
    paths['layers-outline'] = paths.layers
    paths['folder-open-outline'] = paths.folder
    function glyph(name, size = 16) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: paths[name] }))
    }
    // Same IDs and palette as Thread Shelves, without a runtime dependency.
    const palette = {
      foreground: 'var(--dsw-alias-label-primary, CanvasText)', blue: '#4f8cff', violet: '#8b7cf6',
      pink: '#e879b9', red: '#ef6b6b', orange: '#f0973f', amber: '#e0b23c', green: '#4fb477', teal: '#3fb8b0', slate: '#8b9098',
    }
    const roleColors = { custom: 'blue', planner: 'violet', developer: 'blue', reviewer: 'teal',
      tester: 'orange', designer: 'pink', architect: 'teal' }
    const icons = [...Object.keys(roleColors), ...Object.keys(paths).filter(id => id.endsWith('-outline') || id === 'deliver-doc')]
    function roleDefaults({ name, defaultAppearance }) {
      const key = name.trim().toLowerCase()
      const icon = Object.hasOwn(roleColors, key) ? key : 'custom'
      return { icon, color: roleColors[icon], ...defaultAppearance }
    }
    const folderDefaults = { icon: 'folder-open-outline', color: 'orange' }
    const pluginDefaults = { icon: 'layers-outline', color: 'violet' }
    const setDefaults = set => set.path ? folderDefaults : { ...pluginDefaults, ...set.defaultAppearance }
    const roleStyle = role => ({ ...roleDefaults(role), ...role.appearance })
    const artwork = (icon, size) => icon === 'custom' ? h(Icon, { size }) : glyph(icon, size)
    function tile({ icon, color }, props, size = 24) {
      return h(props ? 'button' : 'span', { className: 'rl-tile', 'data-kind': icon, 'data-color': color,
        style: { '--ink': palette[color] }, ...props }, artwork(icon, size))
    }
    function Icon({ size = 21 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', 'aria-hidden': true },
      h('circle', { cx: 9, cy: 8, r: 3.5 }), h('path', { d: 'M2 20a7 7 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14q4 1 4 6' }))
    }
    // All active rows share one snapshot. A newer read supersedes an older one,
    // including when a menu action completes while the initial read is pending.
    function sessionRoles(request) {
      const listeners = new Set()
      let index = new Map(), pending
      async function refresh() {
        if (!listeners.size || document.hidden) return
        pending?.abort()
        const controller = pending = new AbortController()
        try {
          const { badges } = await request({ action: 'sessionMeta' }, controller.signal)
          if (controller.signal.aborted) return
          const next = new Map()
          for (const badge of badges) {
            const { sessionId, name } = badge
            const { icon, color } = roleStyle(badge)
            const old = index.get(sessionId)
            next.set(sessionId, old?.name === name && old.icon === icon && old.color === color ? old : { name, icon, color })
          }
          index = next
          for (const notify of listeners) notify()
        } catch {
          // Retain the last good snapshot across Host reloads.
        } finally {
          if (pending === controller) pending = undefined
        }
      }
      function subscribe(notify) {
        listeners.add(notify)
        if (listeners.size === 1) {
          queueMicrotask(refresh)
          window.addEventListener('focus', refresh)
          document.addEventListener('visibilitychange', refresh)
        }
        return () => {
          listeners.delete(notify)
          if (listeners.size) return
          pending?.abort()
          index.clear()
          window.removeEventListener('focus', refresh)
          document.removeEventListener('visibilitychange', refresh)
        }
      }
      return { subscribe, refresh, get: id => index.get(id) }
    }
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(PANEL, { zh: dict(0), en: dict(1) }))
      const t = ctx.locale.bind(PANEL)
      const assignmentListeners = new Set()
      async function request(body, signal) {
        const response = await fetch('/api/local-role-library/settings', {
          method: body ? 'POST' : 'GET', cache: 'no-store', signal,
          headers: { 'x-role-library': '1', 'Content-Type': 'application/json' },
          body: body && JSON.stringify(body),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        return result
      }
      const button = (key, onClick, { icon, ...props } = {}) =>
        h('button', { type: 'button', onClick, ...props }, icon && glyph(icon), t(key))

      const badges = sessionRoles(request)
      function SessionRole({ sessionId, shelf, compact, row }) {
        const badge = useSyncExternalStore(badges.subscribe, () => badges.get(sessionId))
        if (!badge || compact || shelf && shelf !== 'working') return null
        return h('span', { className: 'rl-session-role', title: t('manualRole') + ' · ' + badge.name,
          style: { '--rl-ink': palette[badge.color], maxWidth: row === undefined ? '45%' : '100%' } },
          artwork(badge.icon, 12), h('span', { dir: 'auto' }, badge.name))
      }

      function Description({ text }) {
        const [expanded, setExpanded] = useState(false)
        const [clipped, setClipped] = useState(false)
        const ref = useRef(null)
        useLayoutEffect(() => {
          if (expanded) return
          const node = ref.current
          const measure = () => setClipped(node.scrollHeight > node.clientHeight + 1)
          measure()
          const observer = new ResizeObserver(measure)
          observer.observe(node)
          return () => observer.disconnect()
        }, [text, expanded])
        return h('div', { className: 'rl-description' },
          h('small', { ref, className: expanded ? '' : 'rl-clamp' }, text),
          (expanded || clipped) && button(expanded ? 'hide' : 'show', () => setExpanded(!expanded),
            { className: 'rl-link', 'aria-expanded': expanded }))
      }
      // DSH registers this slot together with the adaptive directory.browser
      // factory, including when the desktop grants or withdraws picker access.
      const pickerSlot = 'workspace.picker.directoryFlow'
      const subscribePicker = notify => ctx.slots.subscribe(pickerSlot, notify)
      const hasPicker = () => ctx.slots.entries(pickerSlot).length > 0
      // The two slots can mount in either order. Only the column owns the portal
      // target. Data, selection and drafts all stay with the main panel.
      let columnNode = null
      const columnListeners = new Set()
      function subscribeColumn(notify) {
        columnListeners.add(notify)
        return () => columnListeners.delete(notify)
      }
      function bindColumn(node) {
        columnNode = node
        for (const notify of columnListeners) notify()
      }
      function Column() {
        return h('div', { className: 'rl-column', ref: bindColumn })
      }
      function Library({ renderFactorySlot }) {
        const column = useSyncExternalStore(subscribeColumn, () => columnNode)
        const canPick = useSyncExternalStore(subscribePicker, hasPicker) && !!renderFactorySlot
        const [picking, setPicking] = useState(false)
        useEffect(() => { if (!canPick) setPicking(false) }, [canPick])
        const [data, setData] = useState(null)
        const [tab, setTab] = useState('roles')
        const [selection, setSelection] = useState({})
        const [detailOpen, setDetailOpen] = useState(false)
        const selectedEntry = useRef(null)
        const openPage = useRef(null)
        const tabsId = useId()
        const tabId = tabsId + '-' + tab
        const [draft, setDraft] = useState(null)
        const [styling, setStyling] = useState(null)
        const styleTrigger = useRef(null)
        const [query, setQuery] = useState('')
        const [filters, setFilters] = useState({ roles: '', sets: '' })
        const filter = filters[tab]
        const setFilter = value => setFilters(prev => ({ ...prev, [tab]: value }))
        const [selectedOnly, setSelectedOnly] = useState(false)
        const requestId = useRef(0)
        const [pending, setPending] = useState('load')
        const refreshing = pending === 'refresh'
        const saving = pending === 'save'
        const [error, setError] = useState('')
        const [menu, setMenu] = useState(null)
        const [copy, setCopy] = useState(null)
        useEffect(() => {
          if (!copy) return
          const timer = setTimeout(() => setCopy(null), 2200)
          return () => clearTimeout(timer)
        }, [copy])
        function open(value) { setStyling(null); setPicking(false); setDraft(value); setQuery(''); setSelectedOnly(false); setError('') }
        function matchesFilter(item, needle) {
          return !needle || [item.name, item.label, item.rootPath || item.path, ...item.skills.flatMap(s => [s.name, s.path])]
            .join(' ').toLowerCase().includes(needle)
        }
        function showItem(page, item) {
          const key = page === 'roles' ? item.name : item.id
          setFilters(prev => matchesFilter(item, prev[page].trim().toLowerCase()) ? prev : { ...prev, [page]: '' })
          setSelection(prev => ({ ...prev, [page]: key }))
          setTab(page)
          setDetailOpen(true)
          setError('')
          setCopy(null)
        }
        async function send(body) {
          const refresh = body?.action === 'refresh'
          if (saving || (refresh && pending)) return
          // A save may supersede a background refresh while the list stays interactive.
          const id = ++requestId.current
          setPending(!body ? 'load' : refresh ? 'refresh' : 'save')
          setError('')
          try {
            const result = await request(body && { ...body, revision: data?.revision })
            if (requestId.current !== id) return
            setData(result)
            if (refresh || body?.action === 'saveRole' || body?.action === 'removeRole'
              || body?.action === 'saveAppearance' && body.kind === 'role') badges.refresh()
            if (!body || refresh) return
            if (body.action === 'addDirectory') {
              const added = result.collections.find(set => set.path && !data.collections.some(old => old.id === set.id))
              if (added) showItem('sets', added)
            } else if (body.action === 'saveRole') {
              showItem('roles', { ...body.role, name: body.role.name.trim() })
            } else if (body.action === 'removeRole' || body.action === 'removeDirectory') {
              setDetailOpen(false)
            }
            open(null)
          } catch (e) {
            if (requestId.current === id) setError(Object.hasOwn(labels, e.message) ? e.message : 'error')
          } finally {
            if (requestId.current === id) setPending(null)
          }
        }
        useEffect(() => { send() }, [])
        // A context-menu change in this window must not invalidate an open editor.
        useEffect(() => {
          const update = (from, revision) => setData(prev => prev?.revision === from ? { ...prev, revision } : prev)
          assignmentListeners.add(update)
          return () => assignmentListeners.delete(update)
        }, [])
        const patch = delta => setDraft({ ...draft, ...delta })
        const action = draft?.action
        useEffect(() => {
          if (action !== 'saveRole') return
          const controller = new AbortController()
          setMenu(null)
          request({ action: 'models' }, controller.signal)
            .then(result => { if (!controller.signal.aborted) setMenu(result) })
            .catch(() => { if (!controller.signal.aborted) setMenu({ models: [], partial: true }) })
          return () => controller.abort()
        }, [action])
        const removing = action === 'removeRole' || action === 'removeDirectory'
        const field = (label, props) => h('label', null, t(label), h('input', { ...props, required: true }))
        const search = (label, value, change, disabled = false) => h('div', { className: 'rl-search' }, glyph('search'),
          h('input', { type: 'search', 'aria-label': t(label), placeholder: t(label), disabled, value, onChange: e => change(e.target.value),
            onKeyDown: e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault() } }))
        const remove = (action, id, label) => button('remove', () => open({ action, id, label }),
          { className: 'rl-remove', icon: 'trash', 'aria-label': t('remove') + ' ' + label })
        const updateRole = delta => patch({ role: { ...draft.role, ...delta } })
        function modelFields(selection) {
          const models = menu?.models ?? []
          const current = models.find(item => routeId(item) === routeId(selection))
          const efforts = current?.efforts ?? []
          const effort = selection?.reasoning_effort || ''
          const unknownEffort = effort && !efforts.some(item => item.id === effort)
          return h('div', null,
            h('div', { className: 'rl-model' },
              h('label', null, t('model'), h('select', {
                value: routeId(selection), disabled: !menu, title: selection && modelLabel(selection),
                onChange: e => {
                  const item = models.find(entry => routeId(entry) === e.target.value)
                  updateRole({ default_model: item && { provider: item.provider, model: item.model } })
                },
              }, h('option', { value: '' }, t(menu ? 'followDefault' : 'loading')),
              selection && !current && h('option', { value: routeId(selection) }, modelLabel(selection)),
              models.map(item => h('option', { key: routeId(item), value: routeId(item), title: modelLabel(item) },
                item.providerName + ' · ' + item.name)))),
              h('label', null, t('effort'), h('select', {
                value: effort, disabled: !current || !efforts.length && !effort,
                onChange: e => updateRole({ default_model: { ...selection, reasoning_effort: e.target.value || undefined } }),
              }, h('option', { value: '' }, t('autoEffort')),
              unknownEffort && h('option', { value: effort }, effort),
              efforts.map(item => h('option', { key: item.id, value: item.id }, item.name))))),
            h('small', null, t('modelHint')),
            menu?.partial && h('small', { role: 'status' }, t('partial')),
            menu && selection && (!current || unknownEffort) && h('small', { role: 'status' }, t('modelUnavailable')))
        }
        function skillList() {
          const groups = data.collections.map(set => ({ ...set, skills: [...set.skills] }))
          for (const ref of draft.role.skills) {
            let group = groups.find(item => item.id === ref.source)
            if (!group) {
              group = { id: ref.source, label: t('unavailable'), skills: [] }
              groups.push(group)
            }
            if (!group.skills.some(item => item.name === ref.name)) {
              group.skills.push({ name: ref.name, description: t('missing') })
            }
          }
          const selected = new Map(draft.role.skills.map(ref => [ref.name, ref.source]))
          const needle = query.trim().toLowerCase()
          const sections = []
          for (const set of groups) {
            const checked = skill => selected.get(skill.name) === set.id
            const skills = set.skills.filter(s => (!selectedOnly || checked(s)) &&
              [s.name, s.description, set.label].join(' ').toLowerCase().includes(needle))
            if (!skills.length) continue
            sections.push(h('section', { key: set.id, className: 'rl-group' },
              h('h4', null, set.label, h('small', null, set.skills.filter(checked).length + ' / ' + set.skills.length)),
              skills.map(skill => h('div', { key: skill.name, className: 'rl-skill' },
                h('label', { className: 'rl-check' },
                  h('input', { type: 'checkbox', checked: checked(skill),
                    disabled: selected.has(skill.name) && !checked(skill),
                    onChange: e => updateRole({ skills: e.target.checked
                      ? [...draft.role.skills, { name: skill.name, source: set.id }]
                      : draft.role.skills.filter(s => s.name !== skill.name) }) }),
                  h('span', null, skill.name)),
                skill.description && h(Description, { text: skill.description })))))
          }
          return sections.length ? sections : h('p', { className: 'rl-empty' },
            t(!groups.length ? 'noSets' : needle || selectedOnly ? 'noResults' : 'none'))
        }
        function storedStyle(kind, id) {
          const item = data.styles?.find(entry => entry.kind === kind && entry.id === id)
          return { ...(item?.icon && { icon: item.icon }), ...(item?.color && { color: item.color }) }
        }
        function stylePicker(defaults, value, change, actions) {
          const style = { ...defaults, ...value }
          function group(label, options) {
            function navigate(event) {
              const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
              if (!step) return
              event.preventDefault()
              const index = (options.indexOf(style[label]) + step + options.length) % options.length
              event.currentTarget.querySelectorAll('button')[index].focus()
              change({ ...value, [label]: options[index] })
            }
            return h('div', { className: 'rl-choices', role: 'radiogroup', 'aria-label': t(label), onKeyDown: navigate },
              h('small', null, t(label)),
              options.map(id => h('button', {
                key: id, type: 'button', title: t(id), 'aria-label': t(id), role: 'radio',
                'aria-checked': style[label] === id, tabIndex: style[label] === id ? 0 : -1,
                onClick: () => change({ ...value, [label]: id }),
              }, label === 'icon' ? artwork(id, 18) :
                h('span', { className: 'rl-swatch', 'data-color': id, style: { '--swatch': palette[id] } }))))
          }
          return h('div', { className: 'rl-appearance', role: 'group', 'aria-label': t('appearance') },
            h('header', null, h('h3', null, t('appearance')),
              button('reset', () => change({}), { className: 'rl-link' })),
            h('div', { className: 'rl-preview' }, tile(style),
              h('div', { style: { '--ink': palette[style.color] } },
                group('icon', icons), group('color', Object.keys(palette)))),
            actions)
        }
        function rowStyle(kind, id, label, defaults) {
          const active = styling?.kind === kind && styling.id === id
          const value = active ? styling.appearance : storedStyle(kind, id)
          const title = t('appearance') + ' · ' + label
          const close = () => { setStyling(null); styleTrigger.current?.focus() }
          const escape = event => { if (event.key === 'Escape') { event.stopPropagation(); close() } }
          const trigger = tile({ ...defaults, ...value }, {
            type: 'button', title, 'aria-label': title, 'aria-expanded': active,
            onKeyDown: active ? escape : undefined,
            onClick: active ? close : event => {
              styleTrigger.current = event.currentTarget
              setStyling({ kind, id, appearance: value })
            },
          })
          const panel = active && h('div', { className: 'rl-inline-style', onKeyDown: escape },
            stylePicker(defaults, value, appearance => setStyling({ kind, id, appearance }),
              h('div', { className: 'rl-actions' }, button('cancel', close),
                button('save', () => send({ action: 'saveAppearance', ...styling }), { className: 'rl-primary' }))))
          return { trigger, panel }
        }
        function editor() {
          const role = draft.role
          const heading = removing ? draft.label : t(role ? draft.edit ? 'edit' : 'add' : 'newSet')
          return h('form', { onSubmit: e => { e.preventDefault(); send(draft) } },
            h('header', { className: 'rl-edit-head' },
              h('h2', null, heading),
              h('div', { className: 'rl-actions' }, button('cancel', () => open(null), { autoFocus: removing }),
                button(removing ? 'confirm' : 'save', undefined, { type: 'submit', className: removing ? 'rl-danger' : 'rl-primary' })),
              status),
            removing ? h('p', null, t(action === 'removeRole' ? 'removeRole' : 'keepFiles')) :
              role ? h('div', { className: 'rl-fields' },
                field('name', { maxLength: 48, value: role.name, disabled: draft.edit, autoFocus: !draft.edit, onChange: e => updateRole({ name: e.target.value }) }),
                stylePicker(roleDefaults(role), draft.appearance, appearance => patch({ appearance })),
                h('div', null,
                  h('label', null, t('rolePrompt'), h('textarea', { rows: 3, value: role.role_prompt, maxLength: 1000,
                    autoFocus: draft.edit, 'aria-describedby': 'rl-prompt-hint', onChange: e => updateRole({ role_prompt: e.target.value }) })),
                  h('small', { id: 'rl-prompt-hint' }, t('promptHint'))),
                modelFields(role.default_model),
                h('div', { className: 'rl-picker' },
                  h('header', null, h('h3', null, t('skills'), h('small', null, role.skills.length)),
                    button('selected', () => setSelectedOnly(!selectedOnly), { 'aria-pressed': selectedOnly }),
                    search('search', query, setQuery)),
                  skillList())) :
              h('div', { className: 'rl-fields' },
                h('div', { className: 'rl-folder' },
                  field('path', { autoFocus: true, value: draft.path, title: draft.path, placeholder: t(canPick ? 'pastePath' : 'manualPath'),
                    onChange: e => patch({ path: e.target.value }) }),
                  canPick && button('browse', () => { setError(''); setPicking(true) }, { icon: 'folder' })),
                field('name', { value: draft.label, maxLength: 100, onChange: e => patch({ label: e.target.value }) }),
                stylePicker(folderDefaults, draft.appearance, appearance => patch({ appearance })),
                h('p', null, t('hint'))))
        }
        function related(page, item) {
          return h('button', { key: page === 'roles' ? item.name : item.id, type: 'button',
            className: 'rl-link', disabled: !!styling, onClick: () => showItem(page, item) },
            page === 'roles' ? item.name : item.label)
        }
        function roleDetail(role) {
          const model = role.default_model
          const edit = () => open({ action: 'saveRole', role, edit: true, appearance: storedStyle('role', role.name) })
          const style = rowStyle('role', role.name, role.name, roleDefaults(role))
          return h('article', null,
            style.trigger,
            h('h2', null, role.name),
            h('p', { className: 'rl-intro' }, role.role_prompt || t('noPrompt')),
            style.panel || h('div', { className: 'rl-actions' },
              button('edit', edit, { icon: 'designer', 'aria-label': t('edit') + ' ' + role.name }),
              remove('removeRole', role.name, role.name)),
            h('div', { className: 'rl-info' },
              h('section', null,
                h('h3', null, t('skills'), h('small', null, role.skills.length)),
                !role.skills.length && h('p', { className: 'rl-note' }, t('noSkills')),
                role.skills.map(ref => {
                  const set = data.collections.find(item => item.id === ref.source)
                  const skill = set?.skills.find(item => item.name === ref.name)
                  return h('section', { key: ref.name, className: 'rl-item' },
                    h('header', null, h('h4', null, ref.name),
                      set && related('sets', set)),
                    !skill ? h('small', null, t('missing')) :
                      skill.description && h(Description, { text: skill.description }))
                })),
              h('section', { className: 'rl-facts' },
                h('h3', null, t('modelSettings')),
                h('dl', null,
                  model && h('dt', null, t('provider')), model && h('dd', null, model.provider),
                  h('dt', null, t('model')), h('dd', null, model?.model || t('followDefault')),
                  h('dt', null, t('effort')), h('dd', null, model?.reasoning_effort || t('autoEffort'))))))
        }
        function pathLine(path, name) {
          const feedback = copy?.path === path && t(copy.message)
          return h('div', { className: 'rl-path' }, h('code', { title: path }, path),
            button('copyPath', async () => {
              try {
                await navigator.clipboard.writeText(path)
                setCopy({ path, message: 'copied' })
              } catch { setCopy({ path, message: 'copyFailed' }) }
            }, { className: 'rl-link', icon: 'copy', 'aria-label': t('copyPath') + ' · ' + name }),
            h('span', { 'aria-live': 'polite' }, feedback))
        }
        function setDetail(set) {
          const root = set.rootPath || set.path
          const style = rowStyle('set', set.id, set.label, setDefaults(set))
          return h('article', null,
            style.trigger,
            h('h2', null, set.label),
            !set.path && h('p', { className: 'rl-intro' }, t('provided') + ' · ' + set.id),
            root ? pathLine(root, set.label) : h('small', null, t(set.skills.some(s => s.path) ? 'separate' : 'noPath')),
            set.temporary && h('small', null, t('temporary')),
            style.panel || set.path && h('div', { className: 'rl-actions' },
              button(set.enabled ? 'disable' : 'enable', () => send({ action: 'toggleDirectory', id: set.id })),
              remove('removeDirectory', set.id, set.label)),
            !set.skills.length
              ? h('p', { className: 'rl-note' }, t(set.enabled === false ? 'disabled' : set.unavailable ? 'missing' : 'none'))
              : h('details', { open: true }, h('summary', null, t('details') + ' · ' + set.skills.length), set.skills.map(s => {
                const users = data.roles.filter(role => role.skills.some(ref => ref.source === set.id && ref.name === s.name))
                return h('section', { key: s.name, className: 'rl-item' }, h('h4', null, s.name),
                  s.description && h(Description, { text: s.description }),
                  s.path ? pathLine(s.path, s.name) : h('small', null, t('noPath')),
                  users.length > 0 && h('div', { className: 'rl-used' }, t('used'),
                    users.map(role => related('roles', role))))
              })))
        }
        const roles = tab === 'roles'
        const keyOf = item => roles ? item.name : item.id
        const needle = filter.toLowerCase().trim()
        const items = (roles ? data?.roles : data?.collections) ?? []
        const matches = needle ? items.filter(item => matchesFilter(item, needle)) : items
        // A temporary search fallback must not replace the user's selection.
        const current = matches.find(item => keyOf(item) === selection[tab]) ?? matches[0]
        const currentId = current && keyOf(current)
        const editing = !!draft || !!styling && styling.id === currentId
        const locked = editing || saving
        const showDetail = editing || !!current && detailOpen
        const choosing = action === 'addDirectory' && picking && canPick
        const status = error ? h('p', { role: 'alert' }, t(error)) :
          pending && !refreshing && h('p', { role: 'status', className: 'rl-loading' }, t('loading'))
        useEffect(() => {
          if (!column && !showDetail && openPage.current === tab) selectedEntry.current?.focus({ preventScroll: true })
          openPage.current = !column && showDetail ? tab : null
          selectedEntry.current?.scrollIntoView({ block: 'nearest' })
        }, [tab, currentId, filter, showDetail, column])
        useEffect(() => {
          if (styling && styling.id !== currentId) setStyling(null)
        }, [currentId, styling])
        function switchTab(value) {
          if (locked || value === tab) return
          setTab(value)
          setDetailOpen(false)
          setCopy(null)
        }
        function tabs() {
          const options = ['roles', 'sets']
          function navigate(event) {
            const key = event.key
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(key)) return
            event.preventDefault()
            const next = key === 'Home' ? 0 : key === 'End' ? 1 : 1 - options.indexOf(tab)
            event.currentTarget.querySelectorAll('button')[next].focus()
            switchTab(options[next])
          }
          return h('div', { role: 'tablist', 'aria-label': t('title'), className: 'rl-tabs', onKeyDown: navigate },
            options.map(value => {
              const id = tabsId + '-' + value
              return h('button', {
                type: 'button', key: value, id, role: 'tab', disabled: locked, tabIndex: value === tab ? 0 : -1,
                'aria-controls': id + '-panel', 'aria-selected': value === tab, onClick: () => switchTab(value),
              }, t(value))
            }))
        }
        // Re-selecting the current page lets DSH dismiss its narrow drawer.
        function reveal() {
          if (column) ctx.layout.selectPanel(PANEL)
        }
        function entry(item) {
          const key = keyOf(item)
          const label = roles ? item.name : item.label
          const kind = roles ? 'role' : 'set'
          const defaults = roles ? roleDefaults(item) : setDefaults(item)
          const active = item === current
          const appearance = active && styling ? styling.appearance : storedStyle(kind, key)
          const summary = roles ? item.role_prompt : item.path || t('provided') + ' · ' + item.id
          return h('button', {
            key, type: 'button', className: 'rl-entry', title: label, disabled: locked,
            ref: active ? selectedEntry : null, 'aria-current': active ? 'page' : undefined,
            onClick: () => { showItem(tab, item); reveal() },
          }, tile({ ...defaults, ...appearance }, null, 18),
          h('span', { className: 'rl-name' }, label),
          h('small', { className: 'rl-count', title: t('skillCount') }, item.enabled === false ? t('disabled') : item.unavailable ? t('missing') : item.skills.length),
          h('small', { className: 'rl-summary', 'aria-hidden': true },
            !roles && item.path ? h('code', { title: item.path }, item.path) : summary || t('noPrompt')))
        }
        const emptyState = !current && data && h('div', { className: 'rl-placeholder' },
          needle ? glyph('search', 28) : artwork(roles ? 'custom' : 'layers-outline', 28),
          h('p', null, t(needle ? 'noResults' : roles ? 'empty' : 'noSets')),
          needle && button('clearSearch', () => setFilter(''), { className: 'rl-link' }))
        const addLabel = roles ? 'add' : 'newSet'
        function create() {
          open(roles ? { action: 'saveRole', role: { name: '', role_prompt: '', skills: [] } } :
            { action: 'addDirectory', label: '', path: '' })
          reveal()
        }
        const navigation = h('nav', { className: 'rl-root rl-nav', 'aria-label': t('title') },
          tabs(),
          h('div', { className: 'rl-browser', role: 'tabpanel', 'aria-busy': !!pending,
            id: tabId + '-panel', 'aria-labelledby': tabId },
            h('header', { className: 'rl-tools' },
              search(roles ? 'findRole' : 'findSet', filter, setFilter, locked),
              button('refresh', () => send(data ? { action: 'refresh' } : undefined), {
                icon: 'refresh', className: 'rl-refresh', title: t('refresh'), 'aria-label': t('refresh'),
                'aria-busy': refreshing, disabled: locked || !!pending,
              }),
              button(addLabel, create, { icon: 'plus', title: t(addLabel), 'aria-label': t(addLabel), disabled: !data || locked }),
              !editing && error && status),
            h('div', { className: 'rl-list', key: tab },
              matches.map(entry),
              !current && data && (column ? h('p', { className: 'rl-empty' }, t(needle ? 'noResults' : roles ? 'empty' : 'noSets')) : emptyState),
              !data && !error && status)))
        return h('section', { className: 'rl-root' },
          column ? createPortal(navigation, column) : !showDetail && navigation,
          (column || showDetail) && h('fieldset', { disabled: saving || choosing },
            h('div', { className: 'rl-content', key: JSON.stringify([tab, currentId, action]), 'aria-busy': !!pending },
              !editing && h('div', { className: column ? 'rl-when-folded' : undefined },
                column
                  ? button('expand', () => ctx.layout.toggleSidebar(), { icon: 'back', className: 'rl-back' })
                  : button('back', () => setDetailOpen(false), { icon: 'back', className: 'rl-back', autoFocus: true }),
                column && (!data || error) && status),
              !draft && (saving || styling || !column) && status,
              draft ? editor() : !current ? emptyState : roles ? roleDetail(current) : setDetail(current))),
          choosing && renderFactorySlot('directory.browser', {
            open: true, busy: false,
            onCancel: () => setPicking(false),
            onError: () => { setPicking(false); setError('pickFailed') },
            onPicked: path => {
              setPicking(false)
              const autoName = !draft.label.trim() || draft.label === folderName(draft.path)
              patch({ path, label: autoName ? folderName(path) : draft.label })
            },
          }))
      }
      const slot = (options, component) => ctx.slots.inject(options.name, () => ctx.slots.register(options, component))
      slot({ name: 'main', key: PANEL, locale: PANEL }, Library)
      slot({ name: 'sidebarCompact.page', id: PANEL }, () => null)
      slot({ name: 'sidebarCompact.column', key: PANEL }, Column)
      slot({ name: 'sidebar.panellist', id: PANEL, order: 31, locale: PANEL, label: () => t('title') }, Icon)
      // Resolve the optional service on each slot declaration, including late installs.
      ctx.slots.inject('threadShelves.sessionMeta', () => {
        const register = ctx.get?.('threadShelves')?.registerSessionMeta
        const meta = { id: 'role-library', row: 20, order: 10, locale: PANEL }
        return register ? register(ctx.slots, meta, SessionRole)
          : ctx.slots.register({ name: 'threadShelves.sessionMeta', id: meta.id, order: 20, locale: PANEL }, SessionRole)
      })
      const key = 'roleLibrary.assign'
      slot({ name: 'contextMenu.icon', key }, ({ icon }) => icon?.appearance
        ? h('span', { style: { display: 'inline-flex', color: palette[icon.appearance.color] } }, artwork(icon.appearance.icon, 15))
        : h(Icon, { size: 14 }))
      ctx.effect(() => ctx.contextMenus.register({
        id: key, target: 'session', order: 591, observe: () => [ctx.locale, ctx.workspaces.list],
        async resolve({ sessionId }, signal) {
          if (ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)) return []
          const children = []
          try {
            const { roles, current, revision } = await request({ action: 'roleMenu', id: sessionId }, signal)
            const assign = role => async () => {
              const saved = await request({ action: 'assign', id: sessionId, role, revision, compact: true })
              badges.refresh()
              for (const update of assignmentListeners) update(revision, saved.revision)
              ctx.contextMenus.notify?.(role ? t('assigned') + ' · ' + role : t('cleared'), true)
            }
            for (const role of roles) {
              const active = role.name === current
              children.push({
                id: 'role-' + role.name, label: role.name + (active ? '  ✓' : ''),
                icon: { key, appearance: roleStyle(role) },
                disabled: active, run: active ? undefined : assign(role.name), failureLabel: t('assignFailed'),
              })
            }
            if (!roles.length) children.push({ id: 'empty', label: t('emptyMenu'), disabled: true })
            if (current) children.push({ id: 'clear', label: t('clear'), separatorBefore: true,
              run: assign(''), failureLabel: t('assignFailed') })
          } catch {
            if (signal?.aborted) return []
            children.push({ id: 'unavailable', label: t('menuFailed'), disabled: true })
          }
          children.push({ id: 'manage', label: t('manage'), icon: { key }, separatorBefore: true,
            run: () => ctx.layout.selectPanel(PANEL) })
          return [{ id: 'assign', label: t('assign'), icon: { key }, children }]
        },
      }))
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = CSS
        document.head.appendChild(style)
        return () => style.remove()
      })
    }

    const CSS = `
.rl-session-role {
  display: inline-flex; align-items: center; gap: 3px; flex: 0 1 auto; min-width: 0;
  box-sizing: border-box; line-height: 16px; border-radius: 4px; padding-inline: 4px;
  color: color-mix(in srgb, var(--rl-ink) 72%, var(--dsw-alias-label-primary, CanvasText));
  background: color-mix(in srgb, var(--rl-ink) 11%, transparent);
}
.rl-session-role > svg { flex: none; }
.rl-session-role > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rl-root {
  --rl-line: var(--dsw-alias-border-l3);
  --rl-hover: var(--dsw-alias-interactive-bg-hover);
  --rl-accent: var(--dsw-alias-state-business-primary);
  --rl-muted: var(--dsw-alias-label-secondary);
  --rl-subtle: var(--dsw-alias-label-tertiary);
  --rl-danger: var(--dsw-alias-state-error-primary);
  --rl-surface: var(--dsw-alias-bg-base);
  --rl-inset: clamp(20px, 4vw, 40px);
  flex: 1; width: 100%; height: 100%; min-height: 0; overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font: 13px/20px var(--dsw-font-family, system-ui, sans-serif);
}
.rl-root, .rl-root * { box-sizing: border-box; min-width: 0; overflow-wrap: anywhere; }
.rl-root fieldset { border: 0; width: 100%; height: 100%; padding: 0; margin: 0; }
.rl-root :is(h2, h3, h4, p, form) { margin: 0; }
.rl-root :is(h2, h3, h4) { font-weight: 500; }
.rl-root h2 { font-size: 20px; line-height: 28px; }
.rl-root h3 { font-size: 14px; line-height: 20px; }
.rl-root h4 { font-size: 13px; line-height: 20px; }
.rl-root p { color: var(--rl-muted); }
.rl-root small { display: block; font-size: 12px; line-height: 18px; font-weight: 400; color: var(--rl-subtle); }
.rl-root svg { flex: none; }
.rl-root :is(header, .rl-actions) { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.rl-root header > :first-child { margin-inline-end: auto; }
.rl-root :is(button:where(:not([role=tab])), input:where(:not([type=checkbox])), textarea, select) {
  font: inherit; color: inherit; border: 1px solid var(--rl-line);
  background: transparent; border-radius: var(--dsw-radius-md, 8px); padding: 7px 10px;
}
.rl-root button:where(:not([role=tab])) {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 32px; padding: 5px 12px; font-weight: 500;
}
.rl-root :is(button, summary, select, .rl-check) { cursor: pointer; }
.rl-root :is(input, button, textarea, select):disabled:where(:not([role=tab])) { cursor: default; opacity: .64; }
.rl-root :focus-visible:where(:not([role=tab])) { outline: 2px solid var(--rl-accent); outline-offset: 2px; }
.rl-root button.rl-primary, .rl-root button.rl-danger {
  border-color: transparent; color: var(--dsw-alias-label-primary-foreground, var(--rl-surface));
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, CanvasText));
}
.rl-root button.rl-danger { background: var(--rl-danger); color: white; }
.rl-root .rl-remove { color: var(--rl-muted); }
@keyframes rl-refresh { to { transform: rotate(360deg); } }
@keyframes rl-wait { from { visibility: hidden; } to { visibility: visible; } }
.rl-root .rl-loading { animation: rl-wait 150ms step-end; }
@media (prefers-reduced-motion: no-preference) {
  .rl-root .rl-refresh[aria-busy=true] svg { animation: rl-refresh 900ms linear 150ms infinite; }
  .rl-root .rl-tabs::after { transition: transform 160ms ease; }
}
.rl-root .rl-tabs {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 3px;
  position: relative; background: var(--rl-hover); border-radius: var(--dsw-radius-md, 8px);
}
.rl-root .rl-tabs button {
  position: relative; z-index: 1; height: 28px; font: inherit; font-weight: 500;
  border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--rl-muted);
}
.rl-root .rl-tabs button[aria-selected=true] { color: var(--dsw-alias-label-primary); }
.rl-root .rl-tabs button:disabled { cursor: default; opacity: .64; }
.rl-root .rl-tabs button:focus-visible { outline: 2px solid var(--rl-accent); }
.rl-root .rl-tabs::after {
  content: ''; position: absolute; inset: 3px auto 3px 3px; width: calc(50% - 3px);
  background: var(--dsw-alias-bg-layer-1, var(--rl-surface)); border-radius: var(--dsw-radius-sm, 6px);
  box-shadow: var(--dsw-elevation-soft, 0 1px 3px #0002); pointer-events: none;
}
.rl-root .rl-tabs:has(button:last-child[aria-selected=true])::after { transform: translateX(100%); }
.rl-root button[aria-pressed=true] { background: var(--rl-hover); color: var(--dsw-alias-label-primary); }
.rl-root .rl-search { position: relative; flex: 0 1 270px; }
.rl-root .rl-search svg { position: absolute; top: 8px; left: 9px; color: var(--rl-subtle); pointer-events: none; }
.rl-root .rl-search input[type=search] { width: 100%; height: 32px; padding-left: 30px; }
.rl-root input::placeholder { color: var(--rl-subtle); }
.rl-root :is([role=alert], [role=status]) { margin-bottom: 16px; }
.rl-root [role=alert] { color: var(--rl-danger); }
.rl-root .rl-empty { text-align: center; padding: 30px 12px; color: var(--rl-subtle); }
.rl-root .rl-placeholder {
  display: grid; place-items: center; align-content: center; gap: 12px; padding: 32px 12px;
  height: 100%; text-align: center; color: var(--rl-subtle);
}
/* DSH supplies the bounded sidebar scroll region and controls its width and folding. */
.rl-column .rl-nav { flex: none; height: auto; max-height: calc(100cqh - 10px); }
[data-sidebar-collapsed] .rl-column { display: none; }
.rl-nav, .rl-root .rl-browser { display: flex; flex-direction: column; min-height: 0; gap: 8px; }
.rl-nav { padding: 2px var(--dsh-sidebar-paint-inset, 3px) 6px; }
.rl-root > .rl-nav { max-width: 640px; margin-inline: auto; padding: 24px var(--rl-inset); }
.rl-root .rl-browser { flex: 1 1 auto; }
.rl-root .rl-tools { gap: 2px; }
.rl-root .rl-tools .rl-search { flex: 1; margin-inline-end: 4px; }
.rl-root .rl-tools .rl-search svg { top: 6px; }
.rl-root .rl-tools input[type=search] {
  height: 28px; background: var(--rl-hover); border: none; border-radius: var(--dsw-radius-sm, 6px);
}
.rl-root .rl-tools button {
  flex: none; width: 28px; height: 28px; min-height: 28px; padding: 0; gap: 0; border: none;
  border-radius: var(--dsw-radius-sm, 6px); font-size: 0; color: var(--rl-muted);
}
.rl-root .rl-tools [role=alert] { flex-basis: 100%; margin: 6px 0 0; }
.rl-root .rl-list, .rl-root .rl-content { overflow-y: auto; min-height: 0; }
.rl-root .rl-list { flex: 1 1 auto; scroll-padding: 4px; }
/* On web, let DSH scroll its panel icons out of the way before scrolling the cards. */
@container scroll-state(scrollable: bottom) {
  .rl-column .rl-list { overflow-y: hidden; }
}
.rl-root .rl-list .rl-loading { padding: 12px; }
.rl-root button.rl-entry {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; width: 100%;
  padding: 8px; gap: 2px 8px; text-align: start; border: 0; font-weight: 400;
}
.rl-root .rl-entry + .rl-entry { margin-top: 2px; }
.rl-root .rl-entry[aria-current] { background-color: var(--rl-hover); }
.rl-root .rl-entry:focus-visible { outline-offset: -2px; }
.rl-root .rl-entry :is(.rl-name, .rl-summary) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rl-root .rl-entry .rl-name { font-size: 14px; font-weight: 500; }
.rl-root .rl-entry .rl-count { font-variant-numeric: tabular-nums; }
.rl-root .rl-entry .rl-summary { grid-column: 2 / -1; }
.rl-root .rl-summary code { font: 12px/18px var(--ds-font-family-code, monospace); }
.rl-root .rl-entry .rl-tile { grid-row: 1 / 3; width: 32px; height: 32px; border-radius: var(--dsw-radius-md, 8px); }
.rl-root .rl-content {
  height: 100%; container: role-detail / inline-size; padding: 0 var(--rl-inset) 36px;
  scroll-padding-top: 84px; overscroll-behavior: contain;
}
.rl-root .rl-content > * { max-width: 960px; margin-inline: auto; }
.rl-root .rl-content > article { padding-top: 32px; }
.rl-root .rl-content > :is([role=alert], [role=status]) { margin: 24px auto 0; }
.rl-root button.rl-back { display: flex; padding-inline: 0; border: 0; margin-block: 14px 0; color: var(--rl-muted); }
.rl-root .rl-when-folded { display: none; }
[data-sidebar-collapsed] .rl-root .rl-when-folded { display: block; }
.rl-root article h2 { margin: 14px 0 8px; font-size: 22px; line-height: 30px; letter-spacing: -.015em; }
.rl-root .rl-intro { white-space: pre-wrap; font-size: 14px; line-height: 1.7; user-select: text; }
.rl-root article > .rl-actions { margin-top: 16px; gap: 10px; }
.rl-root article > .rl-actions button { min-height: 36px; }
.rl-root .rl-info { display: grid; grid-template-columns: minmax(0, 1fr) 27%; gap: clamp(28px, 6cqw, 64px); margin-top: 44px; }
.rl-root .rl-info h3, .rl-root summary {
  display: flex; align-items: center; gap: 8px; padding-bottom: 12px;
  font-size: 15px; font-weight: 500; line-height: 22px; border-bottom: .5px solid var(--rl-line);
}
.rl-root .rl-note { margin-top: 18px; }
.rl-root .rl-facts dl { margin: 0; }
.rl-root .rl-facts dt { margin: 18px 0 4px; color: var(--rl-subtle); }
.rl-root .rl-facts dd { margin: 0; user-select: text; }
.rl-root .rl-item { padding-block: 16px; border-bottom: .5px solid var(--rl-line); }
.rl-root .rl-item h4 { font-size: 14px; user-select: text; }
.rl-root .rl-item .rl-description { margin-top: 6px; }
.rl-root .rl-item .rl-description small { font-size: 13px; line-height: 20px; }
.rl-root .rl-item .rl-link { flex-shrink: 0; max-width: 100%; }
.rl-root .rl-tile {
  display: grid; place-items: center; width: 48px; height: 48px; flex: none;
  border-radius: var(--dsw-radius-lg, 12px);
  color: color-mix(in srgb, var(--ink) 80%, var(--dsw-alias-label-primary));
  border: .5px solid color-mix(in srgb, var(--ink) 18%, transparent);
  background: color-mix(in srgb, var(--ink) 10%, transparent);
}
.rl-root button.rl-tile { position: relative; z-index: 1; padding: 0; }
.rl-root button.rl-tile[aria-expanded=true], .rl-root button.rl-tile:hover { box-shadow: inset 0 0 0 1.5px var(--ink); }
.rl-root .rl-inline-style { margin: 16px 0; }
.rl-root .rl-appearance { padding: 12px 16px; border: 1px solid var(--rl-line); border-radius: var(--dsw-radius-lg, 12px); }
.rl-root .rl-preview { display: flex; gap: 16px; align-items: center; margin-top: 8px; }
.rl-root .rl-choices { display: flex; align-items: center; flex-wrap: wrap; gap: 3px; }
.rl-root .rl-choices + .rl-choices { margin-top: 6px; }
.rl-root .rl-choices small { width: 40px; color: var(--rl-muted); }
.rl-root .rl-choices button {
  width: 32px; height: 32px; padding: 0; border: 0;
  color: color-mix(in srgb, var(--ink) 75%, var(--dsw-alias-label-primary));
}
.rl-root .rl-choices button[aria-checked=true] { box-shadow: inset 0 0 0 1.5px var(--rl-accent); }
.rl-root .rl-swatch { width: 18px; height: 18px; border-radius: 50%; background: var(--swatch); }
.rl-root .rl-swatch[data-color=foreground] {
  background: linear-gradient(90deg, var(--swatch) 50%, var(--rl-surface) 50%);
  box-shadow: inset 0 0 0 1px var(--rl-line);
}
.rl-root .rl-appearance .rl-actions { justify-content: flex-end; margin-top: 10px; }
.rl-root details { margin-top: 38px; }
.rl-root summary { gap: 6px; }
.rl-root summary::before { content: ''; width: 6px; height: 6px; border-right: 1.5px solid; border-bottom: 1.5px solid; transform: rotate(-45deg); margin-inline: 3px 5px; }
.rl-root details[open] summary::before { transform: rotate(45deg); margin-top: -3px; }
.rl-root .rl-path { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; margin-top: 6px; font-size: 12px; color: var(--rl-muted); }
.rl-root .rl-path code {
  font-family: var(--ds-font-family-code, monospace); font-size: 12px; line-height: 18px;
  white-space: pre-wrap; user-select: text; cursor: text;
}
.rl-root .rl-path button { flex: none; }
.rl-root .rl-used { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 6px; color: var(--rl-muted); }

/* Keep actions within reach even when the skill catalogue is long. */
.rl-root .rl-edit-head {
  position: sticky; top: 0; z-index: 1; background: var(--rl-surface);
  padding: 22px 0 16px; border-bottom: 1px solid var(--rl-line); margin-bottom: 22px;
}
.rl-root .rl-edit-head p { flex-basis: 100%; margin: 0; }
.rl-root .rl-fields { display: grid; gap: 18px; }
.rl-root .rl-folder { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
.rl-root .rl-folder label { flex: 1 1 220px; }
.rl-root .rl-folder button { min-height: 36px; }
.rl-root .rl-fields label { display: block; font-weight: 500; }
.rl-root label > :is(input:not([type=checkbox]), textarea, select) {
  width: 100%; display: block; margin-top: 6px; font-weight: 400; text-overflow: ellipsis;
}
.rl-root textarea { resize: vertical; min-height: 80px; }
.rl-root .rl-model { display: flex; flex-wrap: wrap; gap: 14px; }
.rl-root .rl-model label { flex: 1 1 165px; }
.rl-root .rl-model label:first-child { flex: 2 1 235px; }
.rl-root option { background: var(--dsw-alias-bg-layer-2, Canvas); color: var(--dsw-alias-label-primary, CanvasText); }
.rl-root .rl-fields > div > small { margin: 6px 0 0; }
.rl-root .rl-fields [role=status] { color: var(--dsw-alias-state-warn-primary, var(--rl-muted)); }
.rl-root .rl-picker { padding-top: 20px; border-top: 1px solid var(--rl-line); }
.rl-root .rl-picker h3 { font-size: 16px; }
.rl-root .rl-picker :is(h3, h4) { display: flex; align-items: baseline; gap: 8px; }
.rl-root .rl-group { margin-top: 20px; }
.rl-root .rl-group h4 { margin-bottom: 6px; color: var(--rl-muted); }
.rl-root .rl-skill { position: relative; margin-inline: -8px; padding: 9px 8px; border-radius: 9px; }
.rl-root .rl-skill + .rl-skill { margin-top: 2px; }
.rl-root .rl-skill:has(input:checked) { background: color-mix(in srgb, var(--rl-accent) 6%, transparent); }
.rl-root label.rl-check { display: flex; gap: 10px; align-items: flex-start; }
.rl-root .rl-check::after { content: ''; position: absolute; inset: 0; }
.rl-root .rl-check:has(:disabled) { cursor: default; color: var(--rl-subtle); }
.rl-root .rl-check > input[type=checkbox] {
  appearance: auto; flex: none; width: 18px; height: 18px; margin: 1px 0 0; padding: 0;
  accent-color: var(--rl-accent); cursor: inherit; outline-offset: 2px;
}
.rl-root .rl-skill .rl-description { margin-left: 28px; }
.rl-root .rl-description { margin-top: 3px; }
.rl-root .rl-description small { color: var(--rl-muted); }
.rl-root .rl-clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.rl-root button.rl-link { position: relative; min-height: 20px; padding: 0 2px; border: 0; font-size: 12px; line-height: 18px; color: var(--rl-accent); }
@media (hover: hover) {
  .rl-root .rl-skill:hover, .rl-root button:enabled:where(:not(.rl-primary,.rl-danger,[aria-pressed=true],[role=tab],.rl-tile)):hover { background-color: var(--rl-hover); }
  .rl-root .rl-tabs button:enabled:hover { color: var(--dsw-alias-label-primary); }
  .rl-root button:is(.rl-primary, .rl-danger):enabled:hover { opacity: .84; }
  .rl-root button.rl-remove:enabled:hover { color: var(--rl-danger); background: var(--dsw-alias-interactive-bg-hover-danger); }
}
@container role-detail (width < 580px) {
  .rl-root .rl-info { grid-template-columns: minmax(0, 1fr); gap: 24px; margin-top: 28px; }
  .rl-root .rl-facts { order: -1; }
  .rl-root .rl-facts dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 16px; margin-top: 12px; }
  .rl-root .rl-facts dt { margin: 0; }
  .rl-root .rl-preview { gap: 8px; align-items: start; }
  .rl-root .rl-choices small { width: 100%; }
  .rl-root .rl-picker .rl-search { flex-basis: 100%; }
  .rl-root .rl-edit-head h2 { font-size: 16px; }
}
`
    return { inject: ['locale', 'slots', 'layout', 'workspaces', 'contextMenus'], apply }
  },
})
