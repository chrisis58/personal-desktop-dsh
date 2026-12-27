window.__ModuleLoader__.load({
  id: '@local/thread-shelves',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React
    const h = React.createElement

    const NS = 'threadShelves'
    const META_SLOT = 'threadShelves.sessionMeta'
    const DEFAULT_META_ROW = 10
    // SlotCore only retains native list options. Key the extra row number by
    // registration, so the same component can contribute to different rows.
    const metaRowNumbers = new WeakMap()
    function registerSessionMeta(slots, { row = DEFAULT_META_ROW, ...options }, Component) {
      const Entry = props => h(Component, props)
      metaRowNumbers.set(Entry, Number.isSafeInteger(row) ? row : DEFAULT_META_ROW)
      return slots.register({ ...options, name: META_SLOT }, Entry)
    }

    function groupSessionMeta(entries) {
      const groups = new Map()
      for (const { component, options } of entries) {
        const row = metaRowNumbers.get(component) ?? DEFAULT_META_ROW
        if (!groups.has(row)) groups.set(row, [])
        groups.get(row).push(options)
      }
      return [...groups].sort(([a], [b]) => a - b).map(([row, items]) => ({
        row, ids: items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map(item => item.id),
      }))
    }

    const subscribeMeta = notify => clientCtx.slots.subscribe(META_SLOT, notify)
    const metaVersion = () => clientCtx.slots.getVersion?.(META_SLOT) ?? 0
    function useMetaRows() {
      const version = React.useSyncExternalStore(subscribeMeta, metaVersion)
      return useMemo(() => {
        const entries = clientCtx.slots.entriesOfSlot?.(META_SLOT)
        return entries && groupSessionMeta(entries)
      }, [version])
    }

    function renderSessionMeta({ renderSlot, metaRows }, props) {
      if (!renderSlot) return []
      // Older slot registries can still dispatch the original single list.
      if (!metaRows) return [h('span', { className: 'ts-session-meta', key: 'meta' }, renderSlot(META_SLOT, props))]
      return metaRows.map(({ row, ids }) => {
        const owner = { ...props, row }
        return h('span', { className: 'ts-session-meta', key: 'meta-' + row, 'data-row': row },
          ids.map(id => h(React.Fragment, { key: id }, renderSlot(META_SLOT, owner, { only: id }))))
      })
    }
    // Survives component remounts so switching sessions never replays the reveal.
    let lastStaggerFilter
    const WORKING_DIVIDER = Symbol('working divider')
    const QUEUE_EASING = 'cubic-bezier(0.22, 0.61, 0.36, 1)'
    const QUEUE_SLIDE = { duration: 260, easing: QUEUE_EASING, fill: 'backwards' }
    const QUEUE_SHIFT = { ...QUEUE_SLIDE, duration: 300 }
    const QUEUE_REBOUND_RATIO = 0.02
    // Working-queue bookkeeping survives component remounts (session switches),
    // otherwise every remount re-orders the rows and replays the slide.
    const busySinceStore = new Map()
    const busyHoldStore = new Map()
    /**
     * Client context, captured in apply. The component reads the takeover slot
     * through it: a registration is a declaration, so "the column is claimed"
     * must be knowable even when the claiming component renders nothing.
     */
    let clientCtx
    const SNOOZE_KEY = 'dsh.thread-shelves.snooze.v1'
    const PRESETS_KEY = 'dsh.thread-shelves.presets.v1'
    const COLLAPSE_KEY = 'dsh.thread-shelves.collapsed.v1'
    const SETTLED_KEY = 'dsh.thread-shelves.settled.v1'
    const KEPT_ACTIVE_KEY = 'dsh.thread-shelves.active.v1'
    const WOKE_KEY = 'dsh.thread-shelves.woke.v1'
    const FILTER_KEY = 'dsh.thread-shelves.filter.v1'
    const WORKSPACE_PINS_KEY = 'dsh.thread-shelves.workspace-pins.v1'
    const WORKSPACE_STYLE_KEY = 'dsh.thread-shelves.workspaces.v1'
    /** Inactivity that auto-settles a quiet thread; 0 disables auto-settling. */
    const AUTO_SETTLE_DAYS = 7
    const DAY_MS = 24 * 60 * 60 * 1000

    /* ---- Workspace identity -------------------------------------------- */

    /** The native glyphs a Workspace can wear, all drawn in the foreground color by default. */
    const WORKSPACE_ICONS = [
      'layers-outline',
      'globe-outline',
      'browse-outline',
      'deliver-doc',
      'context-injection-outline',
      'paper-plane-outline',
      'folder-open-outline',
      'followsystem-outline',
      'database-outline',
      'goal-outline',
      'inspect-outline',
      'shield-outline',
      'drag-handle-outline',
      'workspace-tree-outline',
    ]
    const FOREGROUND_COLOR = 'foreground'
    /** Fixed identity of the "All workspaces" entry; `enhance-outline` is reserved for it. */
    const ALL_STYLE = { icon: 'enhance-outline', color: 'slate' }
    const MULTI_STYLE = { icon: 'layers-outline', color: FOREGROUND_COLOR }
    /**
     * Fixed identity of the Host's default Workspace: a queue glyph in the
     * theme's foreground color and not user-editable.
     */
    const DEFAULT_WORKSPACE_STYLE = { icon: 'queue-outline', color: FOREGROUND_COLOR }

    /** Fixed identity palette; colors are identity artwork, not theme chrome. */
    const PALETTE = [
      { id: 'blue', hex: '#4f8cff' },
      { id: 'violet', hex: '#8b7cf6' },
      { id: 'pink', hex: '#e879b9' },
      { id: 'red', hex: '#ef6b6b' },
      { id: 'orange', hex: '#f0973f' },
      { id: 'amber', hex: '#e0b23c' },
      { id: 'green', hex: '#4fb477' },
      { id: 'teal', hex: '#3fb8b0' },
      { id: 'slate', hex: '#8b9098' },
    ]

    function colorHexOf(colorId) {
      const found = PALETTE.find((entry) => entry.id === colorId)
      return found === undefined ? null : found.hex
    }

    /** One of the identity glyphs, picked for a newly created Workspace. */
    function randomWorkspaceIcon() {
      return WORKSPACE_ICONS[Math.floor(Math.random() * WORKSPACE_ICONS.length)]
    }

    /** One of the palette colors, picked for a newly created Workspace. */
    function randomWorkspaceColor() {
      return PALETTE[Math.floor(Math.random() * PALETTE.length)].id
    }

    /** Stable pseudo-random preset identity for a Workspace without an explicit style. */
    function defaultWorkspaceStyle(workspaceId) {
      let hash = 2166136261
      for (let index = 0; index < workspaceId.length; index++) {
        hash ^= workspaceId.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
      }
      return {
        icon: WORKSPACE_ICONS[(hash >>> 0) % WORKSPACE_ICONS.length],
        color: PALETTE[Math.floor((hash >>> 0) / WORKSPACE_ICONS.length) % PALETTE.length].id,
      }
    }

    /* ---- dictionaries -------------------------------------------------- */

    const en = {
      'shelf.working': 'Working',
      'shelf.snoozed': 'Snoozed',
      'shelf.settled': 'Settled',
      'session.new': 'New session',
      'session.untitled': 'Untitled',
      'time.now': 'now',
      'action.snooze': 'Snooze',
      'action.wake': 'Wake now',
      'action.settle': 'Settle',
      'action.unsettle': 'Unsettle',
      'action.pin': 'Pin',
      'action.unpin': 'Unpin',
      'snooze.minute': 'In 1 minute',
      'snooze.hour': 'In 1 hour',
      'snooze.day': 'In 1 day',
      'snooze.minutes': 'In {count} minutes',
      'snooze.hours': 'In {count} hours',
      'snooze.days': 'In {count} days',
      'snooze.unit.minutes': 'Minutes',
      'snooze.unit.hours': 'Hours',
      'snooze.unit.days': 'Days',
      'snooze.unit': 'Unit or day',
      'snooze.duration': 'Duration',
      'snooze.datetime': 'Date and time',
      'snooze.edit': 'Edit presets',
      'snooze.add': 'Add',
      'snooze.remove': 'Remove preset',
      'snooze.invalid': 'Choose a future time.',
      'snooze.invalidDuration': 'Enter a positive whole number.',
      'snooze.duplicate': 'Remove duplicate presets.',
      'snooze.indefinite': 'Wake manually',
      'snooze.custom': 'Custom…',
      'snooze.customConfirm': 'Set',
      'snooze.customCancel': 'Cancel',
      'snooze.today': 'Today',
      'snooze.tomorrow': 'Tomorrow',
      'snooze.date': 'Date',
      'snooze.time': 'Time',
      'snooze.reminder': 'DSH · Snooze ended',
      'status.running': 'Working',
      'status.woke': 'Woke',
      'status.waiting': 'Needs you',
      'status.unread': 'Done',
      'status.idle': 'Idle',
      'status.settled': 'Settled',
      'status.settledAuto': 'Auto-settled after {days} days idle',
      'status.snoozed': 'Snoozed until {time}',
      'settled.hint': 'Settled sessions can be reopened or archived at any time.',
      'empty.all': 'No sessions yet.',
      'empty.workspace': 'No sessions in this workspace yet.',
      'empty.workspaces': 'No sessions in the selected workspaces.',
      'empty.active.all': 'No active sessions.',
      'empty.active.workspace': 'No active sessions in this workspace.',
      'empty.active.workspaces': 'No active sessions in the selected workspaces.',
      'search.placeholder': 'Search',
      'search.clear': 'Clear search',
      'search.empty': 'No matching sessions',
      'search.searching': 'Searching…',
      'search.error': 'Search failed',
      'search.more': 'More matches — narrow the search.',
      'action.archive': 'Archive',
      'archive.confirm.title': 'Archive while running?',
      'archive.confirm.body': 'This session is still working. Archiving stops the run.',
      'archive.confirm.cancel': 'Cancel',
      'archive.confirm.accept': 'Stop and archive',
      'error.archive': 'Could not archive that session.',
      'workspace.all': 'All workspaces',
      'workspace.filter': 'Filter by workspace',
      'workspace.search': 'Search name or path',
      'workspace.noMatch': 'No matching workspaces',
      'workspace.clear': 'Clear workspace filter',
      'workspace.clearLabel': 'Clear filter',
      'workspace.multi': 'Multi-select',
      'workspace.multiHint': 'Shift + click or Shift + Enter to toggle a workspace',
      'workspace.selected': '{count} selected',
      'workspace.running': 'Running',
      'workspace.noActivity': 'No active sessions',
      'workspace.idleHint': 'Idle includes sessions waiting for a reply and completed sessions still on the main shelf.',
      'workspace.review': 'To review',
      'workspace.reviewHint': 'To review includes approvals and plan reviews.',
      'workspace.reviewScope': 'Sessions awaiting approval or plan review in the current workspace filter',
      'workspace.checked': 'Selected in the workspace filter',
      'workspace.folders': '{count} folders',
      'workspace.extra': 'Extra folder',
      'workspace.startPath': 'New sessions start in {path}',
      'workspace.edit': 'Edit name and folders',
      'workspace.pin': 'Pin workspace',
      'workspace.unpin': 'Unpin workspace',
      'workspace.add': 'Add workspace…',
      'workspace.addShort': 'Add…',
      'workspace.chooseFolder': 'Choose folder',
      'workspace.newSession': 'New session in {name}',
      'workspace.defaultName': 'Default workspace',
      'workspace.style': 'Icon and color',
      'workspace.styleShortcut': 'Right-click to edit icon and color',
      'workspace.pickForSession': 'New session in…',
      'style.icon': 'Icon',
      'style.name': 'Workspace name',
      'style.color': 'Color',
      'style.foreground': 'Theme foreground',
      'style.reset': 'Reset',
      'style.done': 'Done',
      'style.save': 'Save',
      'style.cancel': 'Cancel',
      'action.newSession': 'New session',
      'error.pin': 'Could not update the pin.',
      'error.search': 'Search is unavailable right now.',
      'error.workspace': 'Could not add that workspace.',
      'error.rename': 'Could not rename the workspace.',
    }

    const zh = {
      'shelf.working': '进行中',
      'shelf.snoozed': '稍后提醒',
      'shelf.settled': '已收尾',
      'session.new': '新会话',
      'session.untitled': '未命名',
      'time.now': '刚刚',
      'action.snooze': '稍后提醒',
      'action.wake': '现在唤醒',
      'action.settle': '收尾',
      'action.unsettle': '重新激活',
      'action.pin': '置顶',
      'action.unpin': '取消置顶',
      'snooze.minute': '1 分钟后',
      'snooze.hour': '1 小时后',
      'snooze.day': '1 天后',
      'snooze.minutes': '{count} 分钟后',
      'snooze.hours': '{count} 小时后',
      'snooze.days': '{count} 天后',
      'snooze.unit.minutes': '分钟',
      'snooze.unit.hours': '小时',
      'snooze.unit.days': '天',
      'snooze.unit': '单位或日期',
      'snooze.duration': '时长',
      'snooze.datetime': '日期和时间',
      'snooze.edit': '编辑预设',
      'snooze.add': '添加',
      'snooze.remove': '移除预设',
      'snooze.invalid': '请选择未来的时间',
      'snooze.invalidDuration': '请输入正整数',
      'snooze.duplicate': '请移除重复预设',
      'snooze.indefinite': '手动唤醒',
      'snooze.custom': '自定义…',
      'snooze.customConfirm': '确定',
      'snooze.customCancel': '取消',
      'snooze.today': '今天',
      'snooze.tomorrow': '明天',
      'snooze.date': '日期',
      'snooze.time': '时间',
      'snooze.reminder': 'DSH · 会话提醒到期',
      'status.running': '运行中',
      'status.woke': '已到期',
      'status.waiting': '待处理',
      'status.unread': '已完成',
      'status.idle': '空闲',
      'status.settled': '已收尾',
      'status.settledAuto': '闲置 {days} 天后自动收尾',
      'status.snoozed': '提醒时间 {time}',
      'settled.hint': '已收尾的会话随时可以重新激活，也可以归档。',
      'empty.all': '还没有会话。',
      'empty.workspace': '这个工作区还没有会话。',
      'empty.workspaces': '所选工作区还没有会话。',
      'empty.active.all': '暂无活跃会话。',
      'empty.active.workspace': '这个工作区暂无活跃会话。',
      'empty.active.workspaces': '所选工作区暂无活跃会话。',
      'search.placeholder': '搜索',
      'search.clear': '清除搜索',
      'search.empty': '没有匹配的会话',
      'search.searching': '搜索中…',
      'search.error': '搜索失败',
      'search.more': '还有更多匹配，请缩小搜索范围。',
      'action.archive': '归档',
      'archive.confirm.title': '运行中也要归档？',
      'archive.confirm.body': '这个会话仍在运行，归档会先停止它。',
      'archive.confirm.cancel': '取消',
      'archive.confirm.accept': '停止并归档',
      'error.archive': '无法归档这个会话。',
      'workspace.all': '全部工作区',
      'workspace.filter': '按工作区筛选',
      'workspace.search': '搜索工作区或目录',
      'workspace.noMatch': '没有匹配的工作区',
      'workspace.clear': '清除工作区筛选',
      'workspace.clearLabel': '清除筛选',
      'workspace.multi': '多选',
      'workspace.multiHint': '按住 Shift 点击或按 Shift + Enter 增减工作区',
      'workspace.selected': '已选 {count} 个工作区',
      'workspace.running': '进行中',
      'workspace.noActivity': '暂无活跃会话',
      'workspace.idleHint': '等待你回答问题或已完成但尚未收尾的会话也计为空闲。',
      'workspace.review': '待审核',
      'workspace.reviewHint': '待审核包含操作审批和计划审阅。',
      'workspace.reviewScope': '当前工作区筛选范围内等待操作审批或计划审阅的会话',
      'workspace.checked': '已选中此工作区',
      'workspace.folders': '{count} 个目录',
      'workspace.extra': '附加目录',
      'workspace.startPath': '新会话从 {path} 启动',
      'workspace.edit': '编辑名称和目录',
      'workspace.pin': '置顶工作区',
      'workspace.unpin': '取消置顶工作区',
      'workspace.add': '添加工作区…',
      'workspace.addShort': '添加…',
      'workspace.chooseFolder': '选择文件夹',
      'workspace.newSession': '在 {name} 新建会话',
      'workspace.defaultName': '默认工作区',
      'workspace.style': '图标与颜色',
      'workspace.styleShortcut': '右键修改图标与颜色',
      'workspace.pickForSession': '选择工作区新建会话',
      'style.icon': '图标',
      'style.name': '工作区名称',
      'style.color': '颜色',
      'style.foreground': '主题前景色',
      'style.reset': '恢复默认',
      'style.done': '完成',
      'style.save': '保存',
      'style.cancel': '取消',
      'action.newSession': '新建会话',
      'error.pin': '无法更新置顶状态。',
      'error.search': '搜索暂时不可用。',
      'error.workspace': '无法添加这个工作区。',
      'error.rename': '重命名工作区失败。',
    }

    /* ---- small helpers ------------------------------------------------- */

    const EMPTY_WS = { items: [], archivedSessionIds: [], pinnedSessionIds: [] }
    const EMPTY_STATUSES = new Map()

    function readJson(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key)
        if (!raw) return fallback
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' ? parsed : fallback
      } catch {
        return fallback
      }
    }

    function writeJson(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch {
        /* storage unavailable: keep working with in-memory state */
      }
    }

    function useStoredJson(key, fallback) {
      const [value, setValue] = useState(() => readJson(key, fallback))
      const update = useCallback((producer) => {
        setValue((previous) => {
          const next = typeof producer === 'function' ? producer(previous) : producer
          writeJson(key, next)
          return next
        })
      }, [key])
      return [value, update]
    }

    /* ---- thread lifecycle --------------------------------------------- */

    // A single snapshot commits a wake and the removal of its snooze together.
    // Leave the four v1 maps untouched. Even an empty v2 map takes precedence.
    const LIFECYCLE_KEY = 'dsh.thread-shelves.lifecycle.v2'
    const EMPTY_THREAD = Object.freeze({})

    function loadThreads() {
      const saved = readJson(LIFECYCLE_KEY, null)
      if (saved && !Array.isArray(saved)) return saved
      const settled = readJson(SETTLED_KEY, {})
      const active = readJson(KEPT_ACTIVE_KEY, {})
      const snoozes = readJson(SNOOZE_KEY, {})
      const wakes = readJson(WOKE_KEY, {})
      const threads = Object.create(null)
      for (const id of new Set([settled, active, snoozes, wakes].flatMap(Object.keys))) {
        const record = {}
        const snooze = snoozes[id]
        const until = typeof snooze === 'number' ? snooze : snooze?.until
        if (Number.isFinite(settled[id])) {
          record.settledAt = settled[id]
        } else {
          if (Number.isFinite(active[id])) record.keptActiveAt = active[id]
          if (Number.isFinite(until) && until >= 0) {
            record.snooze = { until, at: Number.isFinite(snooze?.at) ? snooze.at : undefined }
          } else if (Number.isFinite(wakes[id]?.at)) {
            record.woke = { at: wakes[id].at, seen: wakes[id].seen === true }
          }
        }
        if (Object.keys(record).length) threads[id] = record
      }
      return threads
    }

    function wakeThread(thread, at, seen) {
      const next = { woke: { at, seen } }
      if (thread.keptActiveAt !== undefined) next.keptActiveAt = thread.keptActiveAt
      return next
    }

    function transitionThread(thread, event) {
      switch (event.type) {
        case 'settle':
          return { settledAt: event.at }
        case 'unsettle':
          return { keptActiveAt: event.at }
        case 'snooze': {
          const { until, at, turn, running, unread } = event
          const next = { snooze: { until, at, turn, running, unread } }
          if (thread.keptActiveAt !== undefined) next.keptActiveAt = thread.keptActiveAt
          return next
        }
        case 'wake':
          return wakeThread(thread, event.at, true)
        case 'visit':
          return thread.woke && !thread.woke.seen ? wakeThread(thread, thread.woke.at, true) : thread
        case 'archive':
          return EMPTY_THREAD
        default:
          return thread
      }
    }

    // The Host's updatedAt follows user prompts. A completion can advance the
    // reading cursor without changing updatedAt or showing an unread reminder.
    function observeThread(thread, updatedAt, status, turn, now) {
      if (thread.settledAt !== undefined) {
        if (updatedAt > thread.settledAt) return EMPTY_THREAD
        if (status?.running || status?.pendingInteraction) return wakeThread(thread, now, true)
        return thread
      }
      const snooze = thread.snooze
      if (!snooze) return thread
      if (snooze.at !== undefined && updatedAt > snooze.at) return wakeThread(thread, updatedAt, true)

      const unread = Boolean(status?.completionUnread)
      const completed = turn !== undefined && snooze.turn !== undefined && turn > snooze.turn
      const stopped = snooze.running && status?.running === false && !status.pendingInteraction
      if (completed || (unread && !snooze.unread) || (stopped && turn === undefined && snooze.turn === undefined)) {
        return wakeThread(thread, now, true)
      }
      if (snooze.until !== 0 && snooze.until <= now) return wakeThread(thread, snooze.until, false)

      // Establish missing baselines for v1 data without treating historical
      // completions as new. A pre-existing unread flag must first clear.
      const running = snooze.running || status?.running === true
      const cleared = snooze.unread && status?.completionUnread === false
      if (snooze.at === undefined || (snooze.turn === undefined && turn !== undefined)
        || (running && !snooze.running) || cleared) {
        const baseline = { ...snooze, at: snooze.at ?? updatedAt, turn: snooze.turn ?? turn, running }
        if (cleared) baseline.unread = false
        return { ...thread, snooze: baseline }
      }
      return thread
    }

    function completedTurn(reading, id) {
      return reading?.ready ? reading.items[id]?.completedTurn ?? 0 : undefined
    }

    // Reconcile every saved Session, including those outside the current
    // workspace. A missing row is never proof of deletion, even after ready.
    function reconcileThreads(threads, byId, statuses, reading, now) {
      let next = threads
      for (const [id, thread] of Object.entries(threads)) {
        const summary = byId[id]
        if (!summary || !thread) continue
        const status = statuses.get(id) ?? summary
        const observed = observeThread(thread, summary.updatedAt || 0, status, completedTurn(reading, id), now)
        if (observed === thread) continue
        if (next === threads) next = { ...threads }
        if (observed === EMPTY_THREAD) delete next[id]
        else next[id] = observed
      }
      return next
    }

    function resolveThreadShelf(thread, updatedAt, status, pinned, now) {
      const attention = status?.pendingInteraction || status?.completionUnread
      if (thread.settledAt !== undefined && !status?.running && !status?.pendingInteraction) {
        return { shelf: 'settled', settledAt: thread.settledAt }
      }
      if (thread.snooze && !attention) {
        return { shelf: 'snoozed', wakeAt: thread.snooze.until }
      }
      const activityAt = Math.max(updatedAt, thread.woke?.at ?? 0)
      if (!pinned && !attention && !status?.running && thread.keptActiveAt === undefined
        && AUTO_SETTLE_DAYS > 0 && activityAt < now - AUTO_SETTLE_DAYS * DAY_MS) {
        return { shelf: 'settled', settledAt: activityAt, autoSettled: true }
      }
      return { shelf: 'working', wokeAt: thread.woke?.seen ? undefined : thread.woke?.at }
    }

    // React calls both callbacks as plain functions. WorkspaceSource and other
    // Host stores may implement them as prototype methods that use this.
    function useSource(store) {
      const subscribe = useCallback(listener => store ? store.subscribe(listener) : () => {}, [store])
      return React.useSyncExternalStore(subscribe, () => store?.getSnapshot())
    }

    // The session column can unmount while a different panel owns the sidebar.
    // Share identities independently of its lifetime and keep the existing storage format.
    const styleListeners = new Set()
    let currentStyles
    const getWorkspaceStyles = () => currentStyles ??= readJson(WORKSPACE_STYLE_KEY, {})
    function subscribeStyles(listener) {
      styleListeners.add(listener)
      return () => styleListeners.delete(listener)
    }
    function setWorkspaceStyles(update) {
      currentStyles = update(getWorkspaceStyles())
      writeJson(WORKSPACE_STYLE_KEY, currentStyles)
      for (const listener of styleListeners) listener()
    }
    function useWorkspaceStyles() {
      return React.useSyncExternalStore(subscribeStyles, getWorkspaceStyles)
    }

    function workspaceStyle(id, defaultId, styles) {
      if (id === defaultId) return DEFAULT_WORKSPACE_STYLE
      const explicit = styles[id]
      if (!WORKSPACE_ICONS.includes(explicit?.icon)) return defaultWorkspaceStyle(id)
      if (explicit.color === FOREGROUND_COLOR || PALETTE.some(entry => entry.id === explicit.color)) return explicit
      return { icon: explicit.icon, color: defaultWorkspaceStyle(id).color }
    }

    function WorkspaceIcon({ identity = ALL_STYLE, size = 14 }) {
      return h(NativeIcon, { name: identity.icon, color: colorHexOf(identity.color), size })
    }

    function workspaceLabel(item, defaultId, t) {
      return item.workspaceId === defaultId ? t('workspace.defaultName')
        : (item.title || item.displayTitle || basename(item.path) || item.workspaceId)
    }

    // Keep v1 single-workspace filters readable in both directions.
    function workspaceIds(values) {
      return Array.isArray(values) ? [...new Set(values.filter(id => typeof id === 'string' && id))] : []
    }

    function workspaceFilter(ids) {
      return ids.length > 1 ? { workspaceId: null, workspaceIds: ids } : { workspaceId: ids[0] ?? null }
    }

    function toggleWorkspace(ids, id) {
      return ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id]
    }

    function orderedWorkspaces(items, defaultId) {
      const index = items.findIndex(item => item.workspaceId === defaultId)
      return index <= 0 ? items : [items[index], ...items.slice(0, index), ...items.slice(index + 1)]
    }

    const workspaceSearchText = text => text.toLowerCase().replaceAll('\\', '/')

    // Workspace ids, not folder paths, identify rows. A 0.4 environment can
    // own several directories and multiple workspaces can share a main one.
    function workspaceChoices(items, environments, pins, defaultId, t) {
      const folders = new Map(environments?.map(env => [env.environmentId, env.resources]))
      const pinned = new Set(pins)
      const names = new Map()
      const duplicates = new Map()
      const choices = orderedWorkspaces(items, defaultId).map(item => {
        const id = item.workspaceId
        const name = workspaceLabel(item, defaultId, t)
        const resources = folders.get(item.defaultEnvironmentId) || []
        const paths = [...new Set([item.path, ...resources.filter(r => r.kind === 'dir').map(r => r.path)].filter(Boolean))]
        const choice = { id, name, paths, pinned: pinned.has(id) }
        const sameName = names.get(name)
        if (sameName) sameName.showPath = choice.showPath = true
        else names.set(name, choice)
        const key = JSON.stringify([name, paths[0]])
        const peer = duplicates.get(key)
        if (peer) {
          peer.suffix = peer.id.slice(-6)
          choice.suffix = id.slice(-6)
        } else duplicates.set(key, choice)
        return choice
      })
      return choices.sort((a, b) => Number(b.pinned) - Number(a.pinned))
    }

    function matchingWorkspaces(choices, query) {
      const needle = workspaceSearchText(query.trim())
      return choices.flatMap(choice => {
        const path = choice.paths.find(value => workspaceSearchText(value).includes(needle))
        if (!path && !workspaceSearchText(choice.name).includes(needle)) return []
        return [{ ...choice, path: path || choice.paths[0], showPath: choice.showPath || !!(needle && path) }]
      })
    }

    let defaultLookup
    function lookupDefaultWorkspace() {
      // The board and its navigation may mount together. Share the Host lookup.
      return defaultLookup ??= Promise.resolve().then(async () => {
        const view = await clientCtx.workspaces.initializeDefault()
        return view?.workspaceId
      }).catch(error => {
        console.warn('thread-shelves: default workspace lookup failed', error)
      }).finally(() => { defaultLookup = undefined })
    }

    function useDefaultWorkspaceId(items, resolve) {
      const [id, setId] = useState(null)
      useEffect(() => {
        if (typeof resolve !== 'function') return
        let alive = true
        resolve().then(value => {
          if (alive && typeof value === 'string') setId(value)
        })
        return () => { alive = false }
      }, [resolve])
      // Localize the standard directory even before the Host responds.
      return id ?? items.find(item => (item.title || item.displayTitle) === 'default-workspace'
        || basename(item.path) === 'default-workspace')?.workspaceId ?? null
    }

    function useWorkspaceNavigation(items) {
      const defaultId = useDefaultWorkspaceId(items, lookupDefaultWorkspace)
      const styles = useWorkspaceStyles()
      const t = clientCtx.locale.bind(NS)
      return orderedWorkspaces(items, defaultId).map(item => ({
        ...item, workspaceLabel: workspaceLabel(item, defaultId, t),
        workspaceStyle: workspaceStyle(item.workspaceId, defaultId, styles),
      }))
    }

    function useWorkspaceList() {
      return useSource(clientCtx.workspaces.list)
    }

    // The rail can unmount the sidebar entirely. Every mounted consumer reads
    // the same immutable snapshot and may drive reconciliation on its own.
    let snapshot
    const listeners = new Set()
    const getSnapshot = () => snapshot ??= loadThreads()
    function subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
    function commit(next) {
      snapshot = next
      writeJson(LIFECYCLE_KEY, next)
      for (const listener of listeners) listener()
    }
    function dispatchThread(id, event) {
      const previous = getSnapshot()
      const current = previous[id] || EMPTY_THREAD
      const record = transitionThread(current, event)
      if (current === record) return
      const next = { ...previous }
      if (record === EMPTY_THREAD) delete next[id]
      else next[id] = record
      commit(next)
    }

    function useModel(list, workspaceState, statuses, reading, open, t) {
      const byId = list?.byId ?? {}
      const [now, setNow] = useState(() => Date.now())
      const saved = React.useSyncExternalStore(subscribe, getSnapshot)
      const ready = list?.phase === 'ready'
      const threads = useMemo(() => ready
        ? reconcileThreads(saved, byId, statuses, reading, now)
        : saved, [saved, byId, statuses, reading, now, ready])

      // Never overwrite a newer action or persist an abandoned render.
      useLayoutEffect(() => {
        if (saved !== snapshot) return
        if (threads !== saved) commit(threads)
        else if (readJson(LIFECYCLE_KEY, null) === null) writeJson(LIFECYCLE_KEY, threads)
      }, [saved, threads, ready])

      useEffect(() => {
        const tick = () => setNow(Date.now())
        const timer = window.setInterval(tick, 30000)
        const onVisible = () => { if (!document.hidden) tick() }
        document.addEventListener('visibilitychange', onVisible)
        window.addEventListener('focus', onVisible)
        return () => {
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
          window.removeEventListener('focus', onVisible)
        }
      }, [])
      // Cover the gap before the next 30s tick with one timer, including
      // deadlines outside the selected Workspace. Never spin on a missing row.
      useEffect(() => {
        const stamp = Date.now()
        let next = Infinity
        for (const thread of Object.values(threads)) {
          const until = thread?.snooze?.until
          if (until > now && until < next) next = until
        }
        if (next > stamp + 30000) return undefined
        const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, next - stamp))
        return () => window.clearTimeout(timer)
      }, [threads, now])

      const openRow = useCallback((row) => {
        if (!row || typeof open !== 'function') return
        dispatchThread(row.id, { type: 'visit' })
        open(row.id)
      }, [open, dispatchThread])

      useSnoozeReminders(saved, threads, byId, workspaceState, t, openRow)

      function change(id, type, until) {
        const summary = byId[id]
        if (!summary || workspaceState.archivedSessionIds?.includes(id)) return
        const status = statuses.get(id) ?? summary
        if (type === 'settle' && (status.running || status.pendingInteraction)) return
        const at = Math.max(Date.now(), summary.updatedAt || 0)
        if (type === 'snooze') {
          if (!Number.isFinite(until) || until < 0) return
          dispatchThread(id, { type, until, at, turn: completedTurn(reading, id),
            running: Boolean(status.running), unread: Boolean(status.completionUnread) })
        } else if (['settle', 'unsettle', 'wake'].includes(type)) {
          dispatchThread(id, { type, at })
        }
      }
      return { threads, now, setNow, openRow, change }
    }

    function catalogState(shelf, status) {
      if (shelf !== 'working') return shelf
      return isBusyRow({ status }) ? 'working' : 'active'
    }

    // Give each session exactly one picker status. A running turn can pause
    // for approval, a plan review or an ordinary question.
    function workspaceSessionState(shelf, status) {
      if (shelf !== 'working') return shelf
      const kind = status.pendingInteraction?.kind
      if (kind === 'approval' || kind === 'plan-review') return 'review'
      return isBusyRow({ status }) ? 'running' : 'idle'
    }

    // Public hook for alternate views. Independent of sidebar search, workspace
    // filter and the cosmetic 800 ms delay before a completed row slides up.
    function useCatalog() {
      const ctx = clientCtx
      const statusStore = ctx.get('uiSession.sessionStatus')
      const list = useSource(ctx.sessions.list)
      const workspace = useWorkspaceList()
      const statuses = useSource(statusStore)
      const reading = useSource(statusStore.reading?.state)
      const open = id => ctx.uiWorkspace.openSession(id)
      const { threads, now, openRow, change } = useModel(list, workspace, statuses, reading, open, ctx.locale.bind(NS))
      const rows = useMemo(() => {
        const result = new Map()
        const archived = new Set(workspace.archivedSessionIds)
        const pinned = new Set(workspace.pinnedSessionIds)
        for (const item of workspace.items) {
          for (const id of item.sessionIds) {
            const summary = list.byId[id]
            if (!summary || summary.origin === 'subagent') continue
            const status = statuses.get(id) ?? summary
            const info = resolveThreadShelf(threads[id] || EMPTY_THREAD, summary.updatedAt || 0, status, pinned.has(id), now)
            const state = archived.has(id) ? 'archived' : catalogState(info.shelf, status)
            result.set(id, { id, workspaceId: item.workspaceId, title: summary.displayTitle,
              blank: summary.blank, updatedAt: summary.updatedAt, state, autoSettled: info.autoSettled,
              canSettle: !status.running && !status.pendingInteraction })
          }
        }
        return result
      }, [list, workspace, statuses, threads, now])
      return { rows, workspaces: workspace.items, ready: list.phase === 'ready' && workspace.phase === 'ready',
        open: id => openRow({ id }), change }
    }

    // dsh-notify-me 1.28 exposes channel availability through debug(), but
    // has no generic send API. Keep its optional desktop routes isolated here.
    async function notifySnooze(id, summary, t, onOpen) {
      try {
        const notify = window.__dshNotifyMe
        const config = notify?.config
        if (config?.enabled !== true || config.mutedSessions?.includes(id)) return
        const state = notify.debug()
        if (!state.enabled || (!state.away && (config.attentionHiddenOnly
          || (config.currentHiddenOnly && state.onScreenSession === id)))) return

        const title = t('snooze.reminder')
        const body = displayTitleOf({ summary }, t)
        const sound = config.sound && config.soundAttention === 'system'
        const persist = config.autoDismiss === 'never'
        if (state.winNative || state.macNative) {
          const route = state.winNative ? 'win-toast' : 'mac-notify'
          const intent = state.winNative ? { 'x-dsh-notify-me-win': 'toast' } : { 'x-dsh-notify-me-mac': 'notify' }
          await window.fetch('/__dsh-notify-me/' + route, {
            method: 'POST', cache: 'no-store', redirect: 'error',
            headers: { 'content-type': 'application/json', ...intent },
            body: JSON.stringify({ title, body, sessionId: id, sound, persist }),
          })
          return
        }

        // A page notification can only use permission already granted to DSH.
        if (window.Notification?.permission !== 'granted') return
        const toast = new window.Notification(title, { body, silent: !sound, requireInteraction: persist })
        toast.onclick = () => {
          toast.close()
          window.focus()
          onOpen()
        }
      } catch {
        // A missing/disabled provider or a failed delivery never blocks a wake.
      }
    }

    const notifiedSnoozes = new WeakSet()
    function useSnoozeReminders(saved, threads, byId, workspaceState, t, openRow) {
      // Start with the pre-reconciliation snapshot so a deadline missed while
      // closed fires once. An existing Woke marker is never a new reminder.
      const previous = useRef(saved)
      useLayoutEffect(() => {
        if (previous.current === threads || workspaceState?.phase !== 'ready') return
        const before = previous.current
        previous.current = threads
        for (const [id, thread] of Object.entries(before)) {
          const until = thread?.snooze?.until
          const wake = threads[id]?.woke
          if (!(until > 0) || wake?.at !== until || wake.seen) continue
          const summary = byId[id]
          if (!summary || summary.origin === 'subagent' || workspaceState.archivedSessionIds?.includes(id)) continue
          if (notifiedSnoozes.has(thread.snooze)) continue
          notifiedSnoozes.add(thread.snooze)
          void notifySnooze(id, summary, t, () => openRow({ id }))
        }
      }, [threads, byId, workspaceState, t, openRow])
    }

    function relativeTime(timestamp, now, nowLabel) {
      if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) return ''
      const minutes = Math.floor(Math.max(0, now - timestamp) / 60000)
      if (minutes < 1) return nowLabel || 'now'
      if (minutes < 60) return minutes + 'm'
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return hours + 'h'
      const days = Math.floor(hours / 24)
      if (days < 7) return days + 'd'
      return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    }

    function clockTime(timestamp) {
      return new Date(timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    }

    function wakeTimeLabel(until, now) {
      const date = new Date(until)
      const clock = clockTime(until)
      if (localDayKey(date) === localDayKey(new Date(now))) return clock
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + clock
    }

    function basename(path) {
      if (typeof path !== 'string' || path.length === 0) return ''
      const trimmed = path.replace(/[\\/]+$/, '')
      const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
      return index === -1 ? trimmed : trimmed.slice(index + 1)
    }

    /* ---- icons --------------------------------------------------------- */
    // Reuse the app's own icon artwork (the `dsw-icon-*` set shipped with the
    // Web client) instead of hand-drawn lookalikes, so weights and shapes match.
    const NATIVE_ICON_SVG = {
      'search': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M6.58727 11.8586C9.55061 11.8586 11.9529 9.45637 11.9529 6.49304C11.9529 3.5297 9.55061 1.12744 6.58727 1.12744C3.62394 1.12744 1.22168 3.5297 1.22168 6.49304C1.22168 9.45637 3.62394 11.8586 6.58727 11.8586Z" stroke="currentColor"></path><path d="M10.2991 10.3933L14.7783 14.8725" stroke="currentColor"></path></svg>`,
      'close': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M2.5 2.5L13.5 13.5" stroke="currentColor"></path><path d="M13.5 2.5L2.5 13.5" stroke="currentColor"></path></svg>`,
      'plus': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M8 2V14" stroke="currentColor"></path><path d="M2 8H14" stroke="currentColor"></path></svg>`,
      'check': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M2.25 8.5L5.49732 11.7473C5.90519 12.1552 6.57263 12.1344 6.95426 11.7018L13.75 4" stroke="currentColor"></path></svg>`,
      'check-circle': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M12.5303 6.53027L8.80273 10.2578C8.54967 10.5109 8.31796 10.7439 8.10645 10.9141C7.88375 11.0932 7.616 11.2602 7.27344 11.3145C7.09229 11.3431 6.90771 11.3431 6.72656 11.3145C6.384 11.2602 6.11625 11.0932 5.89355 10.9141C5.68204 10.7439 5.45033 10.5109 5.19727 10.2578L3.46973 8.53027L4.53027 7.46973L6.25781 9.19727C6.53457 9.47402 6.70036 9.63859 6.83398 9.74609C6.95637 9.84453 6.98241 9.83644 6.96094 9.83301C6.98679 9.83709 7.01321 9.83709 7.03906 9.83301C7.01759 9.83644 7.04363 9.84453 7.16602 9.74609C7.29964 9.63859 7.46543 9.47402 7.74219 9.19727L11.4697 5.46973L12.5303 6.53027Z" fill="currentColor"></path><path d="M14.5996 8C14.5996 4.35492 11.6451 1.40039 8 1.40039C4.35492 1.40039 1.40039 4.35492 1.40039 8C1.40039 11.6451 4.35492 14.5996 8 14.5996C11.6451 14.5996 14.5996 11.6451 14.5996 8ZM15.9004 8C15.9004 12.363 12.363 15.9004 8 15.9004C3.63695 15.9004 0.0996094 12.363 0.0996094 8C0.0996094 3.63695 3.63695 0.0996094 8 0.0996094C12.363 0.0996094 15.9004 3.63695 15.9004 8Z" fill="currentColor"></path></svg>`,
      'chevron-right': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M6 12L9.29289 8.70711C9.68342 8.31658 9.68342 7.68342 9.29289 7.29289L6 4" stroke="currentColor"></path></svg>`,
      'clock': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M8 14C11.3137 14 14 11.3137 14 8C14 4.68629 11.3137 2 8 2C4.68629 2 2 4.68629 2 8C2 11.3137 4.68629 14 8 14Z" stroke="currentColor"></path><path d="M8 4.31V8.46L11 10.08" stroke="currentColor"></path></svg>`,
      'play': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M8 14.5C11.5899 14.5 14.5 11.5899 14.5 8C14.5 4.41015 11.5899 1.5 8 1.5C4.41015 1.5 1.5 4.41015 1.5 8C1.5 11.5899 4.41015 14.5 8 14.5Z" stroke="currentColor"></path><path d="M10.3329 7.91346C10.3996 7.95195 10.3996 8.04818 10.3329 8.08667L6.78304 10.1362C6.71638 10.1747 6.63304 10.1266 6.63304 10.0496L6.63304 5.95055C6.63304 5.87357 6.71638 5.82546 6.78304 5.86395L10.3329 7.91346Z" stroke="currentColor"></path></svg>`,
      'refresh': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5C9.9001 1.5 11.7001 2.3 13.0001 3.6L14.5001 5.1" stroke="currentColor"></path><path d="M14.4999 1.5V5.1H10.8999" stroke="currentColor"></path></svg>`,
      'archive': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M13.5 2.5H2.5C1.94772 2.5 1.5 2.94772 1.5 3.5V4.5C1.5 5.05228 1.94772 5.5 2.5 5.5H13.5C14.0523 5.5 14.5 5.05228 14.5 4.5V3.5C14.5 2.94772 14.0523 2.5 13.5 2.5Z" stroke="currentColor"></path><path d="M2.5 5.5V13.5C2.5 13.7652 2.60536 14.0196 2.79289 14.2071C2.98043 14.3946 3.23478 14.5 3.5 14.5H12.5C12.7652 14.5 13.0196 14.3946 13.2071 14.2071C13.3946 14.0196 13.5 13.7652 13.5 13.5V5.5" stroke="currentColor"></path><path d="M6.5 9.5H9.5" stroke="currentColor"></path></svg>`,
      'pin': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M9.96976 1.70572L13.1554 3.93629L10.9019 8.12317L11.5158 11.605L10.7192 12.7427L2.52767 7.00693L3.3243 5.86922L6.80612 5.25528L9.96976 1.70572Z" stroke="currentColor" stroke-linejoin="round"></path><path d="M6.05285 9.47511C6.27284 9.16094 6.70586 9.08458 7.02003 9.30457C7.3342 9.52455 7.41055 9.95757 7.19057 10.2717L3.98587 14.4708L3.21223 13.9291L6.05285 9.47511Z" fill="currentColor"></path></svg>`,
      'pin-fill': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M9.96976 1.70572L13.1554 3.93629L10.9019 8.12317L11.5158 11.605L10.7192 12.7427L2.52767 7.00693L3.3243 5.86922L6.80612 5.25528L9.96976 1.70572Z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"></path><path d="M6.05285 9.47511C6.27284 9.16094 6.70586 9.08458 7.02003 9.30457C7.3342 9.52455 7.41055 9.95757 7.19057 10.2717L3.98587 14.4708L3.21223 13.9291L6.05285 9.47511Z" fill="currentColor"></path></svg>`,
      'new-chat': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M2.37091 11.2501C1.58745 9.89288 1.32067 8.29835 1.61969 6.76006C1.91872 5.22177 2.76342 3.8433 3.99826 2.87846C5.2331 1.91362 6.77494 1.42737 8.33988 1.50925C9.90482 1.59113 11.3875 2.23562 12.5149 3.32406C13.6425 4.41269 14.3387 5.87206 14.4754 7.4334C14.612 8.99474 14.18 10.5529 13.2587 11.8209C12.3375 13.0888 10.9891 13.9813 9.46194 14.3337C8.18691 14.628 6.85895 14.5294 5.64989 14.0605C5.1712 13.8748 4.76962 13.4932 4.26534 13.3967C3.67413 13.2835 2.95257 13.5598 2.03794 14.3337" stroke="currentColor"></path><path d="M8 5V11" stroke="currentColor"></path><path d="M5 8H11" stroke="currentColor"></path></svg>`,
      'alarm-clock-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 17" fill="none" stroke-width="1.3"><path d="M4.09372 11.9895L3.11865 14.0387" stroke="currentColor"></path><path d="M12.1392 11.9895L13.1143 14.0387" stroke="currentColor"></path><path d="M8.11646 4.78442V8.03442L10.6165 9.53442" stroke="currentColor"></path><path d="M8.11646 13.4094C11.154 13.4094 13.6165 10.947 13.6165 7.90942C13.6165 4.87186 11.154 2.40942 8.11646 2.40942C5.07889 2.40942 2.61646 4.87186 2.61646 7.90942C2.61646 10.947 5.07889 13.4094 8.11646 13.4094Z" stroke="currentColor"></path><path d="M1.75952 4.74323C2.30657 3.65639 3.12646 2.73047 4.12926 2.05542" stroke="currentColor"></path><path d="M14.3345 4.74323C13.7874 3.65639 12.9675 2.73047 11.9647 2.05542" stroke="currentColor"></path></svg>`,
      'chevron-down-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6" stroke="currentColor"></path></svg>`,
      'edit-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M8.85596 2.69971H4.19971C3.37141 2.69971 2.69992 3.37146 2.69971 4.19971V11.8003C2.69992 12.6285 3.37141 13.3003 4.19971 13.3003H11.8003C12.6283 13.2999 13.3001 12.6283 13.3003 11.8003V7.89893H14.3003V11.8003C14.3001 13.1806 13.1806 14.2999 11.8003 14.3003H4.19971C2.81913 14.3003 1.69992 13.1808 1.69971 11.8003V4.19971C1.69992 2.81918 2.81913 1.69971 4.19971 1.69971H8.85596V2.69971Z" fill="currentColor"></path><path d="M7.7849 8.23878L13.888 2.13574" stroke="currentColor"></path></svg>`,
      'layers-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8.481371 2.304371 a1.159971 1.159971 0 0 0-.962742 0 L2.547971 4.566371 a.580029 .580029 0 0 0 0 1.0614 l4.9764 2.267829 a1.159971 1.159971 0 0 0 .962829 0 l4.9764-2.262 a.580029 .580029 0 0 0 0-1.0614Z" stroke="currentColor"></path><path d="M2.199971 8 a.580029 .580029 0 0 0 .336429 .527829 l4.987971 2.267742 a1.159971 1.159971 0 0 0 .957 0 l4.9764-2.262 A.580029 .580029 0 0 0 13.800029 8" stroke="currentColor"></path><path d="M2.199971 10.899971 a.580029 .580029 0 0 0 .336429 .527829 l4.987971 2.267829 a1.159971 1.159971 0 0 0 .957 0 l4.9764-2.262 A.580029 .580029 0 0 0 13.800029 10.899971" stroke="currentColor"></path></svg>`,
      'globe-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M7.99986 14.0887C11.3626 14.0887 14.0886 11.3627 14.0886 7.99998C14.0886 4.63727 11.3626 1.91125 7.99986 1.91125C4.63715 1.91125 1.91113 4.63727 1.91113 7.99998C1.91113 11.3627 4.63715 14.0887 7.99986 14.0887Z" stroke="currentColor"></path><path d="M2.34619 8H13.6538" stroke="currentColor" stroke-linecap="square"></path><path d="M7.99976 14.0889C9.23509 14.0889 10.1743 11.3629 10.1743 8.00006C10.1743 4.63739 9.23509 1.91138 7.99976 1.91138" stroke="currentColor"></path><path d="M7.99973 14.0889C6.76445 14.0889 5.8252 11.3629 5.8252 8.00006C5.8252 4.63739 6.76445 1.91138 7.99973 1.91138" stroke="currentColor"></path></svg>`,
      'browse-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M4.9375 5.90295H11.0625" stroke="currentColor"></path><path d="M4.9375 9.02991H8.27841" stroke="currentColor"></path><path d="M12.5 1.32617C13.3039 1.32617 14 1.95171 14 2.77637V13.2246C13.9996 14.0489 13.3036 14.6738 12.5 14.6738H3.5C2.69637 14.6738 2.00042 14.0489 2 13.2246V2.77637C2 1.95171 2.69613 1.32617 3.5 1.32617H12.5ZM3.5 2.32617C3.1993 2.32617 3 2.55186 3 2.77637V13.2246C3.00044 13.4489 3.19963 13.6738 3.5 13.6738H12.5C12.8004 13.6738 12.9996 13.4489 13 13.2246V2.77637C13 2.55186 12.8007 2.32617 12.5 2.32617H3.5Z" fill="currentColor"></path></svg>`,
      'deliver-doc': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M6.15479 4.91687H9.84543" stroke="currentColor"></path><path d="M11.8798 9.55347V2.71525C11.8798 2.37416 11.564 2.09766 11.1744 2.09766H4.82577C4.43618 2.09766 4.12036 2.37416 4.12036 2.71525V9.55347" stroke="currentColor"></path><path d="M2.28735 13.8022V8.84792C2.28735 8.77514 2.36262 8.72673 2.42884 8.75693L13.2936 13.7112C13.3914 13.7558 13.3596 13.9022 13.2521 13.9022H2.38735C2.33213 13.9022 2.28735 13.8575 2.28735 13.8022Z" stroke="currentColor"></path><path d="M7.46929 10.979L13.5783 8.7416C13.6435 8.7177 13.7126 8.76601 13.7126 8.83551L13.7125 13.8022C13.7125 13.8574 13.6678 13.9022 13.6125 13.9022H7.99999" stroke="currentColor"></path><path d="M6.15479 7.2395H9.05644" stroke="currentColor"></path></svg>`,
      'context-injection-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M5 2.5H3.5C3.23478 2.5 2.98043 2.60536 2.79289 2.79289C2.60536 2.98043 2.5 3.23478 2.5 3.5V13.5C2.5 13.7652 2.60536 14.0196 2.79289 14.2071C2.98043 14.3946 3.23478 14.5 3.5 14.5H12.5C12.7652 14.5 13.0196 14.3946 13.2071 14.2071C13.3946 14.0196 13.5 13.7652 13.5 13.5V3.5C13.5 3.23478 13.3946 2.98043 13.2071 2.79289C13.0196 2.60536 12.7652 2.5 12.5 2.5H11" stroke="currentColor"></path><path d="M8 0.5V7.5" stroke="currentColor"></path><path d="M5.5 5L8 7.5L10.5 5" stroke="currentColor"></path><path d="M5.5 11H10.5" stroke="currentColor"></path></svg>`,
      'enhance-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M1.98486 2.95374H14.0151" stroke="currentColor"></path><path d="M1.98486 6.31787H14.0151" stroke="currentColor"></path><path d="M1.98486 9.68213H14.0151" stroke="currentColor"></path><path d="M1.98486 13.0463H8.4627" stroke="currentColor"></path></svg>`,
      'paper-plane-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M4.74024 9.11029L1.82882 7.79865C1.75022 7.76323 1.75026 7.65161 1.82889 7.61626L12.9665 2.60943C13.0354 2.57846 13.1125 2.63213 13.1073 2.70749L12.3914 13.1388C12.3864 13.2117 12.3073 13.2548 12.2433 13.2194L6.12677 9.83657" stroke="currentColor"></path><path d="M8.44336 11.0825L6.2832 13.2843C6.22048 13.3482 6.11182 13.3038 6.11182 13.2143V9.86772C6.11182 9.84165 6.122 9.8166 6.1402 9.79793L12.972 2.78748" stroke="currentColor"></path></svg>`,
      'folder-open-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M12.3994 13.5986H2.04956C1.49728 13.5986 1.04956 13.1509 1.04956 12.5986V3.40137C1.04956 2.84908 1.49728 2.40137 2.04956 2.40137H4.76632C5.01016 2.40137 5.24561 2.49046 5.42836 2.6519L6.94088 3.98799C7.12364 4.14943 7.35908 4.23852 7.60293 4.23852H12.3994C12.9517 4.23852 13.3994 4.68624 13.3994 5.23852V7.16991" stroke="currentColor"></path><path d="M2.55911 7.93683C2.67584 7.49906 3.07229 7.19446 3.52536 7.19446H13.6491C14.3061 7.19446 14.7846 7.81725 14.6153 8.45209L13.4411 12.856C13.3244 13.2938 12.9279 13.5984 12.4748 13.5984H2.35113C1.69411 13.5984 1.21562 12.9756 1.38489 12.3407L2.55911 7.93683Z" stroke="currentColor"></path></svg>`,
      'followsystem-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M13.5 2.5H2.5C1.94772 2.5 1.5 2.94772 1.5 3.5V11.5C1.5 12.0523 1.94772 12.5 2.5 12.5H13.5C14.0523 12.5 14.5 12.0523 14.5 11.5V3.5C14.5 2.94772 14.0523 2.5 13.5 2.5Z" stroke="currentColor"></path><path d="M5 14.5H11" stroke="currentColor"></path></svg>`,
      'database-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M13.1967 5.1869C13.7232 4.77378 14.0003 4.30517 14.0001 3.82819C14.0003 3.3512 13.7232 2.88259 13.1967 2.46947C12.6702 2.05635 11.9128 1.71328 11.0006 1.47475C10.0885 1.23621 9.05371 1.11062 8.00039 1.1106C6.94707 1.11057 5.9123 1.23612 5.00009 1.47461C4.08742 1.71301 3.32948 2.05604 2.80249 2.46919C2.2755 2.88235 1.99805 3.35106 1.99805 3.82819C1.99805 4.30531 2.2755 4.77402 2.80249 5.18718C3.32948 5.60033 4.08742 5.94336 5.00009 6.18176C5.9123 6.42025 6.94707 6.5458 8.00039 6.54578C9.05371 6.54575 10.0885 6.42016 11.0006 6.18163C11.9128 5.94309 12.6702 5.60002 13.1967 5.1869Z" stroke="currentColor"></path><path d="M2 3.80371V11.7848" stroke="currentColor"></path><path d="M14 3.80371V11.7848" stroke="currentColor"></path><path d="M2 7.81396C2 8.60524 2.63214 9.36411 3.75736 9.92363C4.88258 10.4832 6.4087 10.7975 8 10.7975C9.5913 10.7975 11.1174 10.4832 12.2426 9.92363C13.3679 9.36411 14 8.60524 14 7.81396" stroke="currentColor"></path><path d="M2 11.7847C2 12.6081 2.63214 13.3977 3.75736 13.98C4.88258 14.5622 6.4087 14.8893 8 14.8893C9.5913 14.8893 11.1174 14.5622 12.2426 13.98C13.3679 13.3977 14 12.6081 14 11.7847" stroke="currentColor"></path></svg>`,
      'queue-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M5 6.75H11" stroke="currentColor"></path><path d="M5 9H8" stroke="currentColor"></path><path d="M2.37067 11.2497C1.5872 9.89252 1.32042 8.29798 1.61945 6.7597C1.91847 5.22141 2.76317 3.84293 3.99801 2.87809C5.23285 1.91325 6.7747 1.427 8.33964 1.50888C9.90458 1.59076 11.3873 2.23526 12.5147 3.32369C13.6422 4.41232 14.3384 5.8717 14.4751 7.43304C14.6118 8.99438 14.1797 10.5525 13.2585 11.8205C12.3372 13.0885 10.9889 13.9809 9.4617 14.3334C8.18666 14.6277 6.8587 14.529 5.64964 14.0601C5.17095 13.8745 4.76937 13.4929 4.26509 13.3963C3.67389 13.2832 2.95232 13.5595 2.0377 14.3334" stroke="currentColor"></path></svg>`,
      'goal-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5" stroke="currentColor"></path><path d="M11.5 8C11.5001 8.69227 11.2948 9.36901 10.9102 9.94463C10.5257 10.5202 9.97901 10.9689 9.33944 11.2338C8.69986 11.4987 7.99609 11.5681 7.31712 11.433C6.63816 11.2979 6.01449 10.9645 5.52501 10.475C5.03548 9.98552 4.70209 9.36185 4.56702 8.68289C4.43195 8.00392 4.50127 7.30015 4.76619 6.66057C5.03112 6.021 5.47976 5.47436 6.05538 5.08978C6.631 4.70519 7.30774 4.49995 8.00001 4.5" stroke="currentColor"></path><path d="M8.00024 7.99976L11.2 4.80005" stroke="currentColor"></path><path d="M12.4719 5.62245C12.4246 5.66972 12.3569 5.69025 12.2913 5.67715L10.7814 5.37555C10.7022 5.35972 10.6402 5.29781 10.6244 5.2186L10.3228 3.70866C10.3097 3.6431 10.3302 3.57533 10.3775 3.52806L12.1826 1.723C12.2863 1.61929 12.4627 1.65879 12.5122 1.79684L12.9271 2.95225C12.9472 3.00847 12.9915 3.05272 13.0477 3.07291L14.2031 3.48774C14.3412 3.5373 14.3807 3.71368 14.277 3.81739L12.4719 5.62245Z" stroke="currentColor"></path></svg>`,
      'inspect-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M4.67398 4.25061L1.36094 7.86484C1.29085 7.9413 1.29085 8.05866 1.36094 8.13513L4.67398 11.7494" stroke="currentColor"></path><path d="M11.3262 4.25061L14.6392 7.86484C14.7093 7.9413 14.7093 8.05866 14.6392 8.13513L11.3262 11.7494" stroke="currentColor"></path><path d="M9.56222 3.62573L6.43774 12.3743" stroke="currentColor"></path></svg>`,
      'shield-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke-width="1.3"><path d="M6.80132 2.14853C7.70663 1.80917 8.70422 1.80919 9.60952 2.14859L14.1296 3.84317V7.11961C14.1296 11.6089 10.7615 13.5975 8.20543 14.5779C5.64931 13.5975 2.28052 11.6089 2.28052 7.11961V3.84317L6.80132 2.14853Z" stroke="currentColor" stroke-linejoin="round"></path></svg>`,
      'drag-handle-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.3"><path d="M4 5h8M4 8h8M4 11h8"></path></svg>`,
      'workspace-tree-outline': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.3"><path d="M14 12.05c0 .8-.65 1.45-1.46 1.45H3.46C2.65 13.5 2 12.85 2 12.05v-8.1c0-.8.65-1.45 1.46-1.45h2.4c.49 0 .94.24 1.21.65l.5.73c.27.4.73.65 1.21.65h3.76c.8 0 1.46.65 1.46 1.45v6.02Z"></path><path d="M8.7 8.1v3M11.2 8.1v3"></path></svg>`,
    }

    /** Render one native icon at a fixed size; the markup is static and trusted. */
    function NativeIcon({ name, size, className, color }) {
      const markup = NATIVE_ICON_SVG[name]
      if (markup === undefined) return null
      const px = size === undefined ? 14 : size
      const sized = markup.replace('<svg ', `<svg width="${px}" height="${px}" `)
      return h('span', {
        className: className === undefined ? 'ts-native-icon' : 'ts-native-icon ' + className,
        style: color === undefined || color === null ? undefined : { color },
        'aria-hidden': true,
        dangerouslySetInnerHTML: { __html: sized },
      })
    }

    /** Snooze uses the native alarm clock, matching the Woke marker. */
    function ClockIcon() {
      return h(NativeIcon, { name: 'alarm-clock-outline', size: 14 })
    }

    function WakeIcon() {
      return h(NativeIcon, { name: 'play', size: 14 })
    }

    /** Settle: the native check, distinct from the archive tray. */
    function SettleIcon() {
      return h(NativeIcon, { name: 'check', size: 14 })
    }

    /** Unsettle: reopen the thread. */
    function UnsettleIcon() {
      return h(NativeIcon, { name: 'refresh', size: 14 })
    }

    function PinIcon({ filled }) {
      return h(NativeIcon, { name: filled === true ? 'pin-fill' : 'pin', size: 12 })
    }

    function SearchIcon() {
      return h(NativeIcon, { name: 'search', size: 13 })
    }

    function ClearIcon() {
      return h(NativeIcon, { name: 'close', size: 11 })
    }

    function NewSessionIcon() {
      return h(NativeIcon, { name: 'new-chat', size: 14 })
    }

    function PlusIcon() {
      return h(NativeIcon, { name: 'plus', size: 13 })
    }

    function CheckIcon() {
      return h(NativeIcon, { name: 'check', size: 12 })
    }

    function ArchiveIcon() {
      return h(NativeIcon, { name: 'archive', size: 14 })
    }

    function ChevronIcon({ open }) {
      return h(NativeIcon, {
        name: 'chevron-right',
        size: 12,
        className: 'ts-chevron' + (open ? ' ts-chevron-open' : ''),
      })
    }

    /* ---- styles -------------------------------------------------------- */

    const CSS = `
.ts-root {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  height: 100cqh;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 2px 0 6px;
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ts-main {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  /* Dynamic rows must not make the browser shift the scroll position. */
  overflow-anchor: none;
  padding-bottom: 4px;
  scrollbar-width: none;
}
.ts-main::-webkit-scrollbar { display: none; }
.ts-active-queue,
.ts-working-group {
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ts-active-queue:empty,
.ts-working-rows:empty { display: none; }
.ts-queue-exit {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
  z-index: 1;
}
.ts-queue-exit > .ts-row {
  position: absolute;
  left: 0;
  width: 100%;
}
/* The working queue hugs the bottom, above the parked shelves. */
.ts-working-group {
  /* The Working queue is inverted: it hangs from the divider and its front is
     the bottom edge, so the group is pinned just above the parked shelves. */
  margin-top: auto;
  /* Capped share of the sidebar height; longer queues scroll inside. */
  max-height: 45cqh;
}
/* Keep the divider outside the scrollport so even translucent sidebars
   clip the rows below the caption. */
.ts-working-rows {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 0 1 auto;
  min-height: 0;
  padding-bottom: 8px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  /* Scrolls without a visible bar. */
  scrollbar-width: none;
}
.ts-working-rows::-webkit-scrollbar { display: none; }
.ts-working-group[data-empty='true'] .ts-divider { margin: 0; opacity: 0; }
/* The working group's separator: a 1px rule with a centered caption, using the
   same 4px rhythm as the Snoozed/Settled section border. */
.ts-divider {
  position: relative;
  opacity: 1;
  transition: opacity 300ms ${QUEUE_EASING};
  z-index: 1;
  flex: none;
  height: 1px;
  /* Symmetric: 8px above and below, plus the list's 4px gap, matches the 8px
     group padding below the last working row. */
  margin: 8px 6px;
  background: var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.10));
  color: var(--dsw-alias-label-caption, #8b9098);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.ts-divider-label {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 0 8px;
  background: var(--dsw-specific-sidebar-fill, var(--dsw-alias-bg-elevated, #fff));
  white-space: nowrap;
  /* The queue itself breathes while sessions are working. */
  animation: ts-breathe 2.8s ease-in-out infinite;
}
@keyframes ts-breathe {
  0%, 100% { color: var(--dsw-alias-label-caption, #8b9098); }
  50% { color: var(--dsw-alias-label-secondary, #4b5563); }
}
@media (prefers-reduced-motion: reduce) {
  .ts-divider-label { animation: none; }
  .ts-divider { transition: none; }
}
.ts-bottom {
  flex: none;
  max-height: 55cqh;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding-top: 4px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.06));
  scrollbar-width: thin;
}
.ts-section { display: flex; flex-direction: column; gap: 4px; padding: 0 0 4px; flex: none; }
/* Collapse/expand animates the shelf body with a 0fr → 1fr grid row. */
.ts-shelf-body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 180ms var(--ds-ease-in-out, ease);
}
.ts-shelf-body[data-open='true'] { grid-template-rows: 1fr; }
.ts-shelf-body-inner {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  overflow: hidden;
  visibility: hidden;
  transition: visibility 0s linear 180ms;
}
.ts-shelf-body[data-open='true'] .ts-shelf-body-inner {
  visibility: visible;
  transition: visibility 0s linear 0s;
}
@media (prefers-reduced-motion: reduce) {
  .ts-shelf-body { transition: none; }
  .ts-shelf-body-inner { transition: none; }
}
.ts-toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  height: 36px;
  /* Same 3px paint inset as the rows, so search and list share an edge. */
  padding: 0 calc(var(--dsh-sidebar-paint-inset, 3px));
  box-sizing: border-box;
}
.ts-search {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  /* 3px toolbar inset + 9px here lands the icon on the row text edge (12px). */
  padding: 0 6px 0 9px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
  color: var(--dsw-alias-label-tertiary, #6b7280);
}
.ts-search:focus-within { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
.ts-search-input {
  flex: 1 1 auto;
  min-width: 0;
  border: none;
  padding: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit;
  font-size: 13px;
  outline: none;
}
.ts-search-input::placeholder { color: var(--dsw-alias-label-tertiary, #6b7280); }
.ts-search-clear,
.ts-toolbar-button {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-xs, 4px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4b5563);
  cursor: pointer;
}
.ts-toolbar-button { width: 28px; height: 28px; }
.ts-search-clear:hover,
.ts-toolbar-button:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ts-search-clear:focus-visible,
.ts-toolbar-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
.ts-scope-trigger { position: relative; }
.ts-scope-trigger[data-active=true] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06));
}
.ts-scope-trigger:has(.ts-scope-count) .ts-native-icon { transform: translate(-2px, -2px); }
.ts-scope-count {
  position: absolute;
  right: 1px;
  bottom: 1px;
  min-width: 12px;
  padding: 0 2px;
  box-sizing: border-box;
  border-radius: 6px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2f6feb) 90%, var(--dsw-alias-label-primary, #1f2328));
  color: var(--dsw-alias-label-primary-foreground, #fff);
  font: 600 10px/12px system-ui, sans-serif;
  pointer-events: none;
}
.ts-ws-title, .ts-ws-path {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.ts-menu.ts-workspaces {
  box-sizing: border-box;
  width: min(320px, 100vw - 16px);
  min-width: 0;
  padding: 5px;
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-button-elevated-fill, #fff));
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ts-ws-header, .ts-ws-footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.ts-ws-header { padding: 3px 3px 7px; }
.ts-ws-header .ts-search { height: 30px; }
.ts-ws-header .ts-ws-multi { flex: none; padding: 0 7px; border-color: transparent; }
.ts-ws-header .ts-ws-multi:is(:hover, [aria-pressed=true]) {
  color: var(--dsw-alias-state-business-primary, #2f6feb);
  background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06));
}
.ts-ws-list, .ts-style-panel {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, #888) transparent;
}
.ts-ws-list { min-height: 0; }
.ts-ws-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  position: relative;
  align-items: center;
  column-gap: 4px;
  padding: 0 5px;
  border-radius: var(--dsw-radius-sm, 6px);
}
.ts-ws-row[data-all=true] { margin-bottom: 4px; }
.ts-ws-row[data-pinned=true] + .ts-ws-row[data-pinned=false] {
  margin-top: 5px;
}
.ts-ws-row[data-pinned=true] + .ts-ws-row[data-pinned=false]::before {
  content: "";
  position: absolute;
  left: 6px;
  right: 6px;
  top: -3px;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(0,0,0,.1));
}
.ts-ws-row:is([data-highlighted=true], :focus-within) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06));
}
.ts-ws-glyph, .ts-ws-actions, .ts-ws-action, .ts-ws-check {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ts-ws-glyph, .ts-ws-action { width: 24px; height: 24px; }
.ts-ws-action { position: relative; z-index: 1; }
.ts-ws-action, .ts-ws-select {
  background: transparent;
  border: none;
  padding: 0;
  border-radius: var(--dsw-radius-xs, 4px);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.ts-ws-action:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.08));
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ts-workspaces button:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb);
  outline-offset: -2px;
}
/* Share the action column with the name line only. Hovering a row must not
   narrow the counts below it and push the next workspace down. */
.ts-ws-main, .ts-ws-select {
  display: grid;
  grid-template-columns: subgrid;
  min-width: 0;
}
.ts-ws-main { grid-area: 1 / 2 / 2 / -1; }
.ts-ws-select {
  grid-column: 1 / -1;
  align-content: center;
  min-height: 32px;
  padding: 5px 2px;
  text-align: left;
}
/* Let the primary button cover the row except its explicit action buttons. */
.ts-ws-select::before { content: ""; position: absolute; inset: 0; }
.ts-ws-heading { grid-column: 1; display: flex; align-items: center; gap: 6px; }
.ts-ws-activity, .ts-ws-path { grid-column: 1 / -1; }
.ts-ws-title { flex: 1; font-size: 13px; line-height: 18px; font-weight: 500; }
.ts-ws-check, .ts-ws-count { position: relative; }
.ts-ws-path, .ts-ws-suffix, .ts-ws-count, .ts-ws-activity {
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.ts-ws-activity {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  column-gap: 10px;
  font-variant-numeric: tabular-nums;
}
.ts-ws-activity > span { white-space: nowrap; }
.ts-ws-review, .ts-ws-idle, .ts-ws-running { display: inline-flex; align-items: center; gap: 4px; }
.ts-ws-review::before, .ts-ws-idle::before, .ts-ws-running::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-business-primary, #2f6feb);
}
.ts-ws-review::before { background: var(--dsw-alias-state-warn-primary, #d99119); }
.ts-ws-idle::before { background: var(--dsw-alias-label-tertiary, #9ca3af); }
/* Truncate the parent segments first. The inner bdi keeps Windows paths LTR. */
.ts-ws-path { direction: rtl; text-align: left; }
.ts-ws-count {
  flex: none;
  padding: 0 4px;
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06));
}
.ts-ws-count[data-extra=true] { color: var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-ws-check { width: 16px; color: var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-ws-glyph, .ts-ws-actions {
  align-self: start;
  margin-top: 2px;
  min-height: 24px;
}
.ts-ws-actions {
  grid-area: 1 / 3;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
@media (hover: hover) {
  .ts-ws-row:not([data-highlighted=true], :focus-within) .ts-ws-actions .ts-ws-action { display: none; }
  .ts-ws-row[data-pinned=true] .ts-ws-actions .ts-ws-action:last-child { display: inline-flex; }
}
.ts-ws-empty, .ts-ws-footer {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.ts-ws-empty { padding: 16px 8px; text-align: center; }
.ts-ws-footer {
  flex-wrap: wrap;
  border-top: 1px solid var(--dsw-alias-border-l4, rgba(0,0,0,.1));
  margin-top: 5px;
  padding-top: 5px;
}
.ts-ws-footer .ts-menu-item { height: 36px; font-size: 12px; padding: 0 6px; gap: 6px; }
.ts-ws-footer .ts-ws-add { flex: 1 1 auto; padding: 0 10px; gap: 12px; white-space: nowrap; }
.ts-ws-add-hint {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
}
.ts-ws-footer .ts-ws-clear { color: var(--dsw-alias-label-secondary, #6b7280); }
.ts-ws-footer-end { margin-left: auto; display: flex; align-items: center; gap: 6px; }
.ts-ws-footer-end::before {
  content: "";
  height: 18px;
  border-left: 1px solid var(--dsw-alias-border-l3, rgba(0,0,0,.14));
}
.ts-ws-footer-end > span { font-size: 11px; white-space: nowrap; }
.ts-style-panel { border: 0; margin: 0; padding: 6px; min-width: 0; }
.ts-style-preview { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.ts-style-name {
  min-width: 0;
  flex: 1;
  box-sizing: border-box;
  height: 28px;
  margin: 0;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.15));
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  /* Fill the 26px content box so the title sits vertically centered. */
  line-height: 26px;
  outline: none;
}
.ts-style-name:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
.ts-style-label { padding: 2px 2px 4px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption, #8b9098); }
.ts-style-icons { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; padding-bottom: 6px; }
.ts-style-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4b5563);
  cursor: pointer;
}
.ts-style-icon:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06)); }
.ts-style-icon.ts-style-selected { box-shadow: inset 0 0 0 1.5px var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-style-colors { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 5px 6px 12px; }
.ts-style-color {
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: 50%;
  cursor: pointer;
}
.ts-style-color.ts-style-selected {
  box-shadow: 0 0 0 2px var(--dsw-specific-sidebar-fill, #fff), 0 0 0 3.5px var(--dsw-alias-label-secondary, #4b5563);
}
/* Theme foreground: a half-filled swatch that reads as "follow the theme". */
.ts-style-color-default {
  background: linear-gradient(90deg, var(--dsw-alias-label-secondary, #4b5563) 50%, var(--dsw-specific-sidebar-fill, #fff) 50%);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.18));
}
.ts-style-actions { display: flex; justify-content: flex-end; gap: 8px; padding-top: 4px; }
.ts-style-actions .ts-button:first-child { margin-right: auto; }
.ts-style-actions .ts-button:disabled { opacity: .5; cursor: default; }
.ts-shelf-head {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  margin: 0;
  padding: 0 calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px));
  border: none;
  border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  background-clip: padding-box;
  color: var(--dsw-alias-label-tertiary, #6b7280);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-align: left;
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
}
.ts-shelf-head:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.05)); }
.ts-shelf-head:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
.ts-chevron { flex: none; transition: transform 150ms var(--ds-ease-in-out, ease); }
.ts-chevron-open { transform: rotate(90deg); }
@media (prefers-reduced-motion: reduce) {
  .ts-chevron { transition: none; }
}
.ts-native-icon { flex: none; display: inline-flex; align-items: center; justify-content: center; line-height: 0; }
.ts-native-icon > svg { display: block; }
.ts-shelf-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ts-shelf-count {
  flex: none;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.06));
  color: var(--dsw-alias-label-caption, #8b9098);
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.ts-row {
  position: relative;
  flex: none;
  min-width: 0;
  border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent;
  border-radius: var(--dsw-radius-md, 8px);
  background-clip: padding-box;
  box-sizing: border-box;
  -webkit-user-select: none;
  user-select: none;
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ts-row:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.05)); }
.ts-row:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
/* The highlight lives on the sliding content, so it travels with the row. */
.ts-row[data-selected='true'] .ts-open { background-color: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.05)); }
.ts-open {
  width: 100%;
  display: flex;
  gap: 7px;
  margin: 0;
  padding: 8px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px));
  border: none;
  border-radius: inherit;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.ts-open:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
/* Compact single-line row for Snoozed and Settled shelves. */
.ts-open-compact {
  align-items: center;
  gap: 6px;
  padding: 6px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px));
}
.ts-open-compact .ts-title { flex: 1 1 auto; }
/* On hover the two action buttons take the right end of the single line; drop
   the slot and reserve room so a long title truncates before them instead of
   running underneath. */
.ts-row[data-compact='true']:is(:hover, :has(button:focus-visible)) .ts-open-compact :is(.ts-slot, .ts-pin) { display: none; }
.ts-row[data-compact='true']:is(:hover, :has(button:focus-visible)) .ts-open-compact .ts-title { margin-right: 54px; }
.ts-ws-mark {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.ts-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; row-gap: 2px; }
/* DSH keeps the slot and its item anchors mounted when providers return null.
   Remove the whole empty row from flex layout so it contributes no gap. */
.ts-session-meta:empty,
.ts-session-meta:has(> [data-slot]):not(:has([data-slot-item]:not(:empty))) { display: none; }
.ts-session-meta {
  display: flex;
  align-items: center;
  column-gap: 6px;
  min-width: 0;
  height: 18px;
  overflow: hidden;
  white-space: nowrap;
  color: var(--dsw-alias-label-tertiary, #6b7280);
  font-size: 11px;
  line-height: 18px;
}
.ts-line-top { display: flex; align-items: center; gap: 6px; min-height: 24px; min-width: 0; }
.ts-ws-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 15px;
  /* Optically center the text with the identity glyph beside it. */
  position: relative;
  top: -1px;
  color: var(--dsw-alias-label-tertiary, #6b7280);
}
.ts-meta {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  max-width: 55%;
}
.ts-meta .ts-slot { max-width: none; min-width: 0; }
.ts-slot {
  flex: none;
  max-width: 46%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 15px;
  color: var(--dsw-alias-label-tertiary, #6b7280);
  font-variant-numeric: tabular-nums;
}
.ts-slot[data-tone='running'] { color: var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-slot[data-tone='waiting'] { color: var(--dsw-alias-state-warning-primary, #d99a2b); }
.ts-meta-icon { color: var(--dsw-alias-state-warning-primary, #d99a2b); }
.ts-title-row { display: flex; align-items: center; gap: 4px; min-height: 20px; min-width: 0; }
.ts-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: transparent;
}
.ts-dot[data-state='running'] {
  background: var(--dsw-alias-state-business-primary, #2f6feb);
  animation: ts-pulse 1.5s ease-in-out infinite;
}
.ts-dot[data-state='waiting'] { background: var(--dsw-alias-state-warning-primary, #d99a2b); }
.ts-dot[data-state='unread'] { background: var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-dot[data-state='snoozed'] { background: var(--dsw-alias-label-caption, #8b9098); }
@keyframes ts-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) { .ts-dot[data-state='running'] { animation: none; } }
.ts-title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  line-height: 20px;
}
.ts-row[data-attention='true'] .ts-title { font-weight: 500; }
.ts-row[data-settled='true'] .ts-title { color: var(--dsw-alias-label-caption, #8b9098); }
.ts-pin { flex: none; display: inline-flex; margin-left: 0; color: var(--dsw-alias-label-caption, #8b9098); }
.ts-actions {
  position: absolute;
  top: 8px;
  right: calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px));
  /* Keep buttons in the tab order while focus moves from Open to Pin. */
  display: inline-flex;
  opacity: 0;
  pointer-events: none;
  align-items: center;
  gap: 2px;
}
/* The shared menu restores focus to the row itself on dismissal. Keep its
   status visible until the pointer hovers or a button gets keyboard focus. */
.ts-row:is(:hover, :has(button:focus-visible)) .ts-actions { opacity: 1; pointer-events: auto; }
.ts-row[data-compact='true'] .ts-actions { top: 50%; transform: translateY(-50%); }
.ts-row:is(:hover, :has(button:focus-visible)) :is(.ts-slot, .ts-meta) { visibility: hidden; }
@media (hover: none) {
  .ts-actions { opacity: 1; pointer-events: auto; }
  .ts-slot { visibility: hidden; }
}
.ts-icon-button {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-xs, 4px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #6b7280);
  cursor: pointer;
}
.ts-icon-button:hover { color: var(--dsw-alias-label-primary, #1f2328); }
.ts-icon-button-active { color: var(--dsw-alias-label-primary, #1f2328); }
.ts-icon-button:focus-visible { outline-offset: -2px; outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-empty {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 18px 16px 40px;
  text-align: center;
  color: var(--dsw-alias-label-tertiary, #6b7280);
}
.ts-empty-title { font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary, #4b5563); }
.ts-empty-action {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: center;
  margin-top: 10px;
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-state-business-primary, #2f6feb);
  color: #fff;
  font-size: 12px;
  line-height: 28px;
  cursor: pointer;
}
.ts-empty-action:hover { filter: brightness(1.06); }
.ts-empty-action:focus-visible { outline: 2px solid var(--dsw-alias-label-primary, #1f2328); outline-offset: 2px; }
.ts-search-more {
  flex: none;
  padding: 6px calc(var(--dsh-sidebar-row-padding, 12px) + 5px) 8px;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-caption, #8b9098);
}
.ts-banner {
  flex: none;
  margin: 2px 8px 8px;
  padding: 10px;
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
  color: var(--dsw-alias-label-primary, #1f2328);
}
.ts-banner-title { font-size: 13px; line-height: 18px; font-weight: 600; }
.ts-banner-thread { margin-top: 2px; font-size: 13px; line-height: 18px; font-weight: 500; overflow-wrap: anywhere; }
.ts-banner-body { margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, #4b5563); }
.ts-banner-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.ts-button {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.12));
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font-size: 12px;
  cursor: pointer;
}
.ts-button-primary {
  border-color: transparent;
  background: var(--dsw-alias-state-business-primary, #2f6feb);
  color: #fff;
}
.ts-notice {
  flex: none;
  margin: 2px 8px 6px;
  padding: 8px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-state-warning-fill, rgba(224, 163, 62, 0.16));
  color: var(--dsw-alias-label-primary, #1f2328);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.ts-backdrop { position: fixed; inset: 0; z-index: 60; }
.ts-menu {
  position: fixed;
  z-index: 61;
  min-width: 192px;
  padding: 4px;
  border: 0.5px solid var(--dsw-alias-border-l4, rgba(0,0,0,0.12));
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-button-elevated-fill, #fff));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
}
.ts-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.ts-menu-item:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.06)); }
.ts-snooze-list { display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: thin; }
.ts-snooze-list > * { flex: none; }
.ts-snooze-when {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary, #6b7280);
  white-space: nowrap;
}
.ts-snooze-custom { display: flex; flex-direction: column; gap: 8px; padding: 6px; }
.ts-snooze-custom .ts-button:disabled { opacity: .45; cursor: default; }
.ts-snooze-modes { display: flex; padding: 2px; border-radius: 8px; background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06)); }
.ts-snooze-modes .ts-button { flex: 1; border-color: transparent; padding: 0; }
.ts-snooze-modes .ts-button[aria-pressed=true] {
  background: var(--dsw-alias-bg-elevated, #fff);
  box-shadow: 0 1px 3px rgba(0,0,0,.12);
}
.ts-snooze-custom .ts-menu-title { padding: 0; text-align: center; font-variant-numeric: tabular-nums; }
.ts-snooze-custom .ts-menu-item { justify-content: center; font-size: 12px; }
.ts-snooze-edit { overflow-y: auto; scrollbar-width: thin; }
.ts-snooze-edit > * { flex: none; }
.ts-snooze-parts { display: flex; gap: 6px; }
.ts-snooze-parts > input, .ts-snooze-parts > select { flex: 1; min-width: 0; }
.ts-snooze-parts > .ts-icon-button { align-self: center; flex: none; }
.ts-pick { position: relative; flex: 1 1 0; min-width: 0; display: inline-flex; }
.ts-pick-date { flex: 2 1 0; }
.ts-pick-button {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  height: 30px;
  padding: 0 6px 0 8px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.16));
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-button-elevated-fill, #fff));
  color: var(--dsw-alias-label-primary, #1f2328);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}
.ts-pick-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); outline-offset: -2px; }
.ts-pick-value {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  font-variant-numeric: tabular-nums;
}
.ts-pick-chevron { flex: none; color: var(--dsw-alias-label-caption, #8b9098); }
/* Same surface, radius, shadow and row metrics as the workspace menu. */
.ts-pick-pop {
  position: absolute;
  left: 0;
  top: calc(100% + 4px);
  z-index: 2;
  display: flex;
  flex-direction: column;
  min-width: 100%;
  width: max-content;
  max-width: 240px;
  max-height: 220px;
  overflow-y: auto;
  padding: 4px;
  border: 0.5px solid var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.12));
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-button-elevated-fill, #fff));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
  scrollbar-width: thin;
}
/* Rounded, theme-toned scrollbar for the popup lists. */
.ts-pick-pop::-webkit-scrollbar { width: 10px; }
.ts-pick-pop::-webkit-scrollbar-track { margin: 6px 0; background: transparent; }
.ts-pick-pop::-webkit-scrollbar-thumb {
  border: 3px solid transparent;
  border-radius: var(--dsw-radius-sm, 6px);
  background-clip: padding-box;
  background-color: rgba(128, 134, 142, 0.45);
}
.ts-pick-pop::-webkit-scrollbar-thumb:hover { background-color: rgba(128, 134, 142, 0.7); }
.ts-pick-option {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2328);
  font-family: inherit;
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.ts-pick-option:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06)); }
.ts-pick-option-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ts-pick-option-check { flex: none; display: inline-flex; color: var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-snooze-actions { display: flex; gap: 6px; }
.ts-snooze-actions .ts-button { flex: 1 1 0; height: 26px; padding: 0 8px; font-size: 12px; }
.ts-menu-title { padding: 4px 8px 6px; font-size: 11px; line-height: 14px; color: var(--dsw-alias-label-caption, #8b9098); }
.ts-menu-item:focus-visible { outline-offset: -2px; outline: 2px solid var(--dsw-alias-state-business-primary, #2f6feb); }
.ts-menu-sep { height: 1px; margin: 4px 6px; background: var(--dsw-alias-border-l4, rgba(0,0,0,0.08)); }
`

    /* ---- row menu ------------------------------------------------------ */

    const UNIT_MINUTES = { minutes: 1, hours: 60, days: 1440 }
    const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
    const PRESET_LIMIT = 8
    const SNOOZE_PRESETS = [
      { unit: 'minutes', value: '5' },
      { unit: 'minutes', value: '15' },
      { unit: 'minutes', value: '30' },
      { unit: 'hours', value: '1' },
      { unit: 'hours', value: '3' },
      { unit: 'today', value: '18:00' },
      { unit: 'tomorrow', value: '09:00' },
      { unit: 'mon', value: '09:00' },
    ]

    function isDuration(unit) {
      return Object.hasOwn(UNIT_MINUTES, unit)
    }

    function presetKey(preset) {
      if (typeof preset?.value !== 'string' || typeof preset.unit !== 'string') return null
      const { unit, value } = preset
      if (isDuration(unit)) {
        const minutes = Number(value) * UNIT_MINUTES[unit]
        return /^\d+$/.test(value) && minutes > 0 && Number.isFinite(new Date(Date.now() + minutes * 60000).getTime())
          ? 'after:' + minutes : null
      }
      if (unit !== 'today' && unit !== 'tomorrow' && !WEEKDAYS.includes(unit)) return null
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? unit + ':' + value : null
    }

    function validPresets(presets) {
      if (!Array.isArray(presets) || presets.length > PRESET_LIMIT) return false
      const keys = presets.map(presetKey)
      return !keys.includes(null) && new Set(keys).size === keys.length
    }

    function presetTime({ unit, value }, now) {
      if (isDuration(unit)) return now + Number(value) * UNIT_MINUTES[unit] * 60000
      const date = new Date(now)
      const delta = unit === 'today' ? 0 : unit === 'tomorrow' ? 1
        : ((WEEKDAYS.indexOf(unit) - date.getDay() + 7) % 7 || 7)
      const [hour, minute] = value.split(':').map(Number)
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta, hour, minute).getTime()
    }

    function snoozeChoices(presets, now) {
      const seen = new Set()
      return presets.map(preset => ({ preset, until: presetTime(preset, now) }))
        .filter(choice => choice.until > now)
        .sort((a, b) => a.until - b.until)
        .filter(({ until }) => {
          const minute = Math.floor(until / 60000)
          if (seen.has(minute)) return false
          seen.add(minute)
          return true
        })
    }

    function unitLabel(unit, t) {
      if (isDuration(unit)) return t('snooze.unit.' + unit)
      if (!WEEKDAYS.includes(unit)) return t('snooze.' + unit)
      // 1 January 2023 was a Sunday.
      return new Date(2023, 0, 1 + WEEKDAYS.indexOf(unit)).toLocaleDateString(undefined, { weekday: 'long' })
    }

    function presetLabel({ unit, value }, t) {
      if (!isDuration(unit)) return unitLabel(unit, t)
      const count = Number(value)
      return t('snooze.' + (count === 1 ? unit.slice(0, -1) : unit), { count })
    }

    /* ---- component ----------------------------------------------------- */

    const NO_CONTEXT_MENU = { getTriggerProps: () => ({}) }
    function useNoContextMenu() {
      return NO_CONTEXT_MENU
    }

    function ThreadShelves(props) {
      const {
        useSessions,
        useSessionStatus,
        useWorkspaces,
        useContextMenu,
        open,
        pin,
        unpin,
        archive,
        searchSessions,
        startSession,
        createWorkspace,
        defaultWorkspace,
        wide,
        t: translate,
        usePanelInfo,
        renderSlot,
      } = props
      const t = typeof translate === 'function' ? translate : (key) => key
      // Global slot props supply the app's menu bindings; keep the shelves usable
      // in hosts that do not mount the context-menu plugin.
      const useContextMenuBindings = typeof useContextMenu === 'function' ? useContextMenu : useNoContextMenu
      const { getTriggerProps } = useContextMenuBindings()

      const list = useSessions((state) => state)
      const statuses = useSessionStatus
        ? useSessionStatus((state) => state)
        : EMPTY_STATUSES
      const workspaceState = useWorkspaces
        ? useWorkspaces((state) => state)
        : EMPTY_WS

      // Optional Host reading model. Older clients only expose the status hook.
      const reading = useSource(props.readingStore)
      const [collapsed, setCollapsed] = useStoredJson(COLLAPSE_KEY, {})
      const [filter, setFilter] = useStoredJson(FILTER_KEY, { workspaceId: null })
      const [workspacePins, setWorkspacePins] = useStoredJson(WORKSPACE_PINS_KEY, [])
      const workspaceStyles = useWorkspaceStyles()
      const defaultWorkspaceId = useDefaultWorkspaceId(workspaceState?.items || [], defaultWorkspace)
      const { threads, now, setNow, openRow, change } = useModel(list, workspaceState, statuses, reading, open, t)
      const [menu, setMenu] = useState(null)
      const [wsMenu, setWsMenu] = useState(null)
      const [query, setQuery] = useState('')
      const [remote, setRemote] = useState({ query: '', status: 'idle', items: [], hasMore: false })
      const [archiveAsk, setArchiveAsk] = useState(null)
      // Keeps the Working divider mounted while it slides down after the last
      // working Session left, then removes it.
      const [notice, setNotice] = useState(null)
      const menuRef = useRef(null)

      /* ---- page takeover ------------------------------------------------ */
      // A main page that registered into threadShelves.sidebar claims the whole
      // column while it is active; the shelves then stand down. A registration
      // is a declaration, so the claim is read from the slot registry rather
      // than from what the component renders.
      const [, bumpTakeover] = useState(0)
      const metaRows = useMetaRows()
      useEffect(() => {
        if (clientCtx === undefined) return undefined
        return clientCtx.slots.subscribe('threadShelves.sidebar', () => { bumpTakeover(n => n + 1) })
      }, [])
      const panelId = typeof usePanelInfo === 'function'
        ? usePanelInfo((info) => (info === undefined ? null : info.activePanelId))
        : null
      const pageClaimsColumn = panelId !== null
        && clientCtx !== undefined
        && clientCtx.slots.entriesOfSlot('threadShelves.sidebar').some((entry) => entry.options.key === panelId)
      const rootRef = useRef(null)
      const mainRef = useRef(null)
      const activeQueueRef = useRef(null)
      const workingQueueRef = useRef(null)
      const queueMotion = useRef({ previous: null, live: new WeakMap(), exits: new Map() })

      const [pendingWorkspaces, setPendingWorkspaces] = useState([])
      const startingRef = useRef(false)
      const addingRef = useRef(false)

      useEffect(() => {
        if (notice === null) return undefined
        const timer = window.setTimeout(() => setNotice(null), 6000)
        return () => window.clearTimeout(timer)
      }, [notice])

      useEffect(() => {
        if (menu === null) return undefined
        const onKey = (event) => {
          if (event.key === 'Escape') setMenu(null)
        }
        document.addEventListener('keydown', onKey)
        const focus = menuRef.current
        if (focus) focus.focus()
        return () => document.removeEventListener('keydown', onKey)
      }, [menu])

      useEffect(() => {
        if (wide === false || pageClaimsColumn) setWsMenu(null)
      }, [wide, pageClaimsColumn])

      const sessions = (list && list.ids) || []
      const byId = (list && list.byId) || {}
      const archivedIds = (workspaceState && workspaceState.archivedSessionIds) || []
      const pinnedIds = (workspaceState && workspaceState.pinnedSessionIds) || []
      const archived = useMemo(() => new Set(archivedIds), [archivedIds])
      const pinnedRank = useMemo(() => {
        const map = new Map()
        pinnedIds.forEach((id, index) => map.set(id, index))
        return map
      }, [pinnedIds])
      // create() may resolve before the Host's next list snapshot. Include
      // the returned workspace immediately so the filter never flashes All.
      const delivered = workspaceState?.items || EMPTY_WS.items
      const pending = useMemo(() => pendingWorkspaces.filter(created =>
        !delivered.some(item => item.workspaceId === created.workspaceId)), [pendingWorkspaces, delivered])
      const workspaces = useMemo(() => pending.length ? [...delivered, ...pending] : delivered, [delivered, pending])
      const workspaceById = useMemo(() => {
        const map = new Map()
        for (const item of workspaces) map.set(item.workspaceId, item)
        return map
      }, [workspaces])
      const workspaceOf = useMemo(() => {
        const map = new Map()
        for (const item of workspaces) {
          for (const id of item.sessionIds || []) map.set(id, item.workspaceId)
        }
        return map
      }, [workspaces])
      const selectedIds = useMemo(() => workspaceIds(filter.workspaceIds ?? [filter.workspaceId]), [filter])
      const pinnedWorkspaces = useMemo(() => workspaceIds(workspacePins), [workspacePins])
      const selection = useMemo(() => selectedIds.filter(id => workspaceById.has(id)), [selectedIds, workspaceById])
      const activeIds = useMemo(() => new Set(selection), [selection])
      // Queue transitions compare values across remounts, not Set identities.
      const activeFilter = useMemo(() => selection.length ? JSON.stringify([...selection].sort()) : null, [selection])
      const singleWorkspace = selection.length === 1 ? selection[0] : null
      const workspaceNameOf = useCallback((workspaceId) => {
        const item = workspaceById.get(workspaceId)
        return item ? workspaceLabel(item, defaultWorkspaceId, t) : ''
      }, [workspaceById, defaultWorkspaceId, t])
      const styleOf = useCallback(workspaceId =>
        workspaceStyle(workspaceId, defaultWorkspaceId, workspaceStyles), [workspaceStyles, defaultWorkspaceId])

      // Only scan while the picker is open. Count real sessions across all
      // workspaces, independently of both search boxes and the visible queue.
      const listsReady = list?.phase === 'ready' && (!useWorkspaces || workspaceState?.phase === 'ready')
      const showActivity = wsMenu !== null && !wsMenu.editId && listsReady
      const workspaceActivity = useMemo(() => {
        if (!showActivity) return null
        const empty = () => ({ review: 0, idle: 0, running: 0, snoozed: 0, settled: 0 })
        const total = empty()
        const counts = new Map([[null, total]])
        for (const item of workspaces) counts.set(item.workspaceId, empty())
        for (const id of sessions) {
          const summary = byId[id]
          if (!summary || summary.blank || summary.origin === 'subagent' || archived.has(id)) continue
          const status = statuses.get(id) ?? summary
          const info = resolveThreadShelf(threads[id] || EMPTY_THREAD, summary.updatedAt || 0, status, pinnedRank.has(id), now)
          const state = workspaceSessionState(info.shelf, status)
          total[state]++
          const count = counts.get(workspaceOf.get(id))
          if (count) count[state]++
        }
        return counts
      }, [showActivity, workspaces, sessions, byId, archived, statuses, threads, pinnedRank, now, workspaceOf])

      // A partial startup snapshot must never erase saved preferences.
      useEffect(() => {
        if (workspaceState?.phase !== 'ready') return
        if (pending.length !== pendingWorkspaces.length) setPendingWorkspaces(pending)
        if (selection.length !== selectedIds.length) setFilter(workspaceFilter(selection))
        const pins = pinnedWorkspaces.filter(id => workspaceById.has(id))
        if (pins.length !== pinnedWorkspaces.length) setWorkspacePins(pins)
        const stale = Object.keys(workspaceStyles).filter(id => !workspaceById.has(id))
        if (stale.length === 0) return
        setWorkspaceStyles((previous) => {
          const next = { ...previous }
          for (const id of stale) delete next[id]
          return next
        })
      }, [workspaceState?.phase, workspaceById, workspaceStyles, selectedIds, selection, pinnedWorkspaces,
        pending, pendingWorkspaces.length, setFilter, setWorkspacePins])

      const trimmedQuery = query.trim()
      useEffect(() => {
        if (trimmedQuery === '') {
          setRemote({ query: '', status: 'idle', items: [], hasMore: false })
          return undefined
        }
        const controller = new AbortController()
        setRemote({ query: trimmedQuery, status: 'loading', items: [], hasMore: false })
        const timer = window.setTimeout(() => {
          if (typeof searchSessions !== 'function') {
            setRemote({ query: trimmedQuery, status: 'ready', items: [], hasMore: false })
            return
          }
          Promise.resolve()
            .then(() => searchSessions(trimmedQuery, controller.signal))
            .then((result) => {
              if (controller.signal.aborted) return
              setRemote({
                query: trimmedQuery,
                status: 'ready',
                items: (result && result.items) || [],
                hasMore: Boolean(result && result.hasMore),
              })
            })
            .catch((error) => {
              if (controller.signal.aborted) return
              console.warn('thread-shelves: search failed', error)
              setRemote({ query: trimmedQuery, status: 'error', items: [], hasMore: false })
              setNotice(t('error.search'))
            })
        }, 250)
        return () => {
          window.clearTimeout(timer)
          controller.abort()
        }
      }, [trimmedQuery, searchSessions])

      useLayoutEffect(() => {
        const motion = queueMotion.current
        const active = activeQueueRef.current
        const working = workingQueueRef.current
        const main = mainRef.current
        if (main === null || active === null || working === null || typeof working.animate !== 'function') {
          resetQueueMotion(motion)
          motion.previous = null
          return
        }

        const filterChanged = motion.previous !== null && motion.previous.filter !== activeFilter
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const allowMotion = !reduced && !document.hidden
        const reveal = allowMotion && (filterChanged || lastStaggerFilter !== activeFilter)
        lastStaggerFilter = activeFilter
        // Reopening the rail needs a baseline but no entrance animation.
        // Let the shell commit its new width before reading every row's offsets.
        if (!reveal && motion.previous === null) {
          const frame = window.requestAnimationFrame(() => {
            animateQueues(motion, main, active, working, activeFilter, false, false)
          })
          return () => window.cancelAnimationFrame(frame)
        }
        animateQueues(motion, main, active, working, activeFilter, allowMotion, reveal)
      })

      const shelves = useMemo(() => {
        const working = []
        const snoozed = []
        const settledRows = []
        for (const id of sessions) {
          const summary = byId[id]
          if (!summary || summary.origin === 'subagent') continue
          // Archived threads are out of the way — archived is not a shelf.
          if (archived.has(id)) continue
          const workspaceId = workspaceOf.get(id)
          if (activeIds.size && !activeIds.has(workspaceId)) continue
          const isBlank = summary.blank === true
          if (isBlank && !((summary.retainedBy && summary.retainedBy.mainView) > 0)) continue
          const status = statuses.get(id) ?? summary
          const entry = {
            id,
            summary,
            status,
            blank: isBlank,
            pinned: pinnedRank.has(id),
            workspaceId,
            workspace: workspaceNameOf(workspaceId) || basename(summary.cwd),
          }
          const state = resolveThreadShelf(threads[id] || EMPTY_THREAD, summary.updatedAt || 0, status, entry.pinned, now)
          Object.assign(entry, state)
          if (state.shelf === 'settled') settledRows.push(entry)
          else if (state.shelf === 'snoozed') snoozed.push(entry)
          else working.push(entry)
        }
        working.sort((left, right) => {
          if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
          if (left.pinned && right.pinned) return pinnedRank.get(left.id) - pinnedRank.get(right.id)
          return (right.summary.updatedAt || 0) - (left.summary.updatedAt || 0)
        })
        snoozed.sort((left, right) => {
          const leftAt = left.wakeAt || Number.MAX_SAFE_INTEGER
          const rightAt = right.wakeAt || Number.MAX_SAFE_INTEGER
          return leftAt - rightAt
        })
        settledRows.sort((left, right) => (right.settledAt || 0) - (left.settledAt || 0))
        return { working, snoozed, settled: settledRows }
      }, [sessions, byId, statuses, archived, threads, now, pinnedRank, workspaceNameOf, activeIds, workspaceOf])

      // Hold a Session in the Working queue for a moment after it stops running,
      // so a turn that reports idle between steps cannot bounce the row.
      const busySet = useMemo(() => {
        const next = new Set()
        const hold = busyHoldStore
        const stamp = Date.now()
        for (const entry of shelves.working) {
          if (isBusyRow(entry)) {
            hold.set(entry.id, stamp)
            next.add(entry.id)
            continue
          }
          if (entry.status?.pendingInteraction) continue
          const last = hold.get(entry.id)
          if (last !== undefined && stamp - last < 800) next.add(entry.id)
          else hold.delete(entry.id)
        }
        for (const id of [...hold.keys()]) {
          if (!next.has(id)) hold.delete(id)
        }
        return next
      }, [shelves])




      // Wake a re-render when the last held row's grace period ends, so a
      // finished Session does not linger in the Working queue until the 30s tick.
      useEffect(() => {
        const stamp = Date.now()
        let wait = Number.POSITIVE_INFINITY
        for (const last of busyHoldStore.values()) {
          const remain = 800 - (stamp - last)
          if (remain > 0 && remain < wait) wait = remain
        }
        if (!Number.isFinite(wait)) return undefined
        const timer = window.setTimeout(() => setNow(Date.now()), wait + 20)
        return () => window.clearTimeout(timer)
      }, [busySet, now])


      // Local title/Workspace matches merged with the Host's content hits.
      const searchResults = useMemo(() => {
        if (trimmedQuery === '') return null
        const needle = trimmedQuery.toLowerCase()
        const entries = [...shelves.working, ...shelves.snoozed, ...shelves.settled]
        const byIdMap = new Map(entries.map((entry) => [entry.id, entry]))
        const hits = []
        const seen = new Set()
        for (const entry of entries) {
          if (entry.blank) continue
          const title = displayTitleOf(entry, t).toLowerCase()
          const workspaceName = (entry.workspace || '').toLowerCase()
          if (title.includes(needle) || workspaceName.includes(needle)) {
            hits.push(entry)
            seen.add(entry.id)
          }
        }
        if (remote.query === trimmedQuery) {
          for (const item of remote.items) {
            if (seen.has(item.sessionId)) continue
            const entry = byIdMap.get(item.sessionId)
            if (entry === undefined) continue
            seen.add(item.sessionId)
            hits.push(entry)
          }
        }
        return hits
      }, [trimmedQuery, shelves, remote, t])

      const searching = trimmedQuery !== '' && (remote.query !== trimmedQuery || remote.status === 'loading')
      const searchError = trimmedQuery !== '' && remote.query === trimmedQuery && remote.status === 'error'
      const searchHasMore = trimmedQuery !== '' && remote.query === trimmedQuery && remote.status === 'ready' && remote.hasMore

      const isCollapsed = (key) => collapsed[key] === true
      const toggle = (key) => setCollapsed((previous) => ({ ...previous, [key]: !previous[key] }))

      const settleRow = row => change(row.id, 'settle')
      const unsettleRow = row => change(row.id, 'unsettle')

      const archiveRow = useCallback(async (row, stopActivity) => {
        if (!row || typeof archive !== 'function') return
        try {
          await archive(row.id, stopActivity === true)
          setArchiveAsk(null)
          dispatchThread(row.id, { type: 'archive' })
        } catch (error) {
          const message = String((error && error.message) || error)
          if (stopActivity !== true && /session-active|still running|running work/i.test(message)) {
            setArchiveAsk({ id: row.id, title: displayTitleOf(row, t) })
            return
          }
          console.warn('thread-shelves: archive failed', error)
          setNotice(t('error.archive'))
        }
      }, [archive, t, dispatchThread])

      const openWorkspaceMenu = (event, creating = false) => {
        setWsMenu({ anchor: event.currentTarget, creating })
      }

      const openWorkspaceStyle = event => {
        event.preventDefault()
        event.stopPropagation()
        setWsMenu({ anchor: event.currentTarget, creating: false, editId: singleWorkspace })
      }

      const closeWorkspaceMenu = () => {
        setWsMenu(null)
        wsMenu?.anchor.focus?.({ preventScroll: true })
      }

      const startSessionIn = (workspaceId) => {
        if (typeof startSession !== 'function' || startingRef.current) return
        // A double click must not start two Sessions.
        startingRef.current = true
        window.setTimeout(() => { startingRef.current = false }, 600)
        setWsMenu(null)
        try {
          startSession(workspaceId)
          // Keep a newly opened draft in view, even when using another
          // workspace's inline "+" from a filtered list.
          setQuery('')
          if (activeIds.size && !activeIds.has(workspaceId)) {
            setFilter(workspaceFilter(activeIds.size > 1 ? [...activeIds, workspaceId] : [workspaceId]))
          }
        } catch (error) {
          console.warn('thread-shelves: new session failed', error)
        }
      }

      const openNewSessionMenu = (event) => {
        if (singleWorkspace) return startSessionIn(singleWorkspace)
        if (!activeIds.size && total === 0 && defaultWorkspaceId) return startSessionIn(defaultWorkspaceId)
        openWorkspaceMenu(event, true)
      }

      const addWorkspace = async () => {
        if (typeof createWorkspace !== 'function' || addingRef.current) return
        // One picker at a time; the Host refuses concurrent directory flows.
        addingRef.current = true
        closeWorkspaceMenu()
        try {
          const created = await createWorkspace()
          const id = created?.workspaceId
          if (!id) return
          // create() can resolve an existing folder. Preserve its identity.
          if (!workspaceById.has(id)) {
            setPendingWorkspaces(previous => [...previous, created])
            setWorkspaceStyles(previous => previous[id] ? previous : {
              ...previous, [id]: { icon: randomWorkspaceIcon(), color: randomWorkspaceColor() },
            })
          }
          if (wsMenu.creating) startSessionIn(id)
          setFilter(workspaceFilter([id]))
        } catch (error) {
          console.warn('thread-shelves: add workspace failed', error)
          setNotice(t('error.workspace'))
        } finally {
          addingRef.current = false
        }
      }

      const snoozeRow = (row, until) => {
        change(row.id, 'snooze', until)
        setMenu(null)
      }
      const wakeRow = row => {
        change(row.id, 'wake')
        setMenu(null)
      }

      const togglePin = useCallback(async (row) => {
        if (!row) return
        try {
          if (row.pinned && typeof unpin === 'function') await unpin(row.id)
          else if (typeof pin === 'function') await pin(row.id)
        } catch (error) {
          console.warn('thread-shelves: pin toggle failed', error)
          setNotice(t('error.pin'))
        }
      }, [pin, unpin, t])

      const currentId = useMemo(() => {
        for (const id of sessions) {
          const summary = byId[id]
          if (summary && summary.retainedBy && (summary.retainedBy.mainView || 0) > 0) return id
        }
        return undefined
      }, [sessions, byId])

      const { activeRows, workingRows } = useMemo(() => {
        const activeRows = []
        const workingRows = []
        for (const row of shelves.working) {
          if (busySet.has(row.id)) workingRows.push(row)
          else activeRows.push(row)
        }

        // Stamp new rows oldest first. Streaming updates leave their queue order intact.
        const stamp = Date.now()
        const byRecency = [...workingRows].sort((left, right) => (left.summary.updatedAt || 0) - (right.summary.updatedAt || 0))
        for (const [index, row] of byRecency.entries()) {
          if (!busySinceStore.has(row.id)) busySinceStore.set(row.id, stamp + index)
        }
        for (const id of busySinceStore.keys()) {
          if (!busySet.has(id)) busySinceStore.delete(id)
        }
        workingRows.sort((left, right) => {
          if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
          return busySinceStore.get(left.id) - busySinceStore.get(right.id)
        })
        return { activeRows, workingRows }
      }, [shelves.working, busySet])

      // Use the whole shelf before the visual split so starting a turn never shows the empty state.
      const activeCount = shelves.working.length
      const total = activeCount + shelves.snoozed.length + shelves.settled.length
      const emptyScope = !activeIds.size ? 'all' : singleWorkspace ? 'workspace' : 'workspaces'
      const canEditStyle = singleWorkspace && singleWorkspace !== defaultWorkspaceId
      const filterStyle = singleWorkspace ? styleOf(singleWorkspace) : activeIds.size ? MULTI_STYLE : ALL_STYLE
      const scopeLabel = singleWorkspace ? workspaceNameOf(singleWorkspace)
        : activeIds.size ? t('workspace.selected', { count: activeIds.size }) : ''
      const filterTitle = [t('workspace.filter'), scopeLabel].filter(Boolean).join(' · ')
      const scopePaths = selection.map(id => {
        const path = workspaceById.get(id).path
        return singleWorkspace ? path : [workspaceNameOf(id), path].filter(Boolean).join(' · ')
      })
      const filterHint = [filterTitle, ...scopePaths,
        canEditStyle && t('workspace.styleShortcut')].filter(Boolean).join('\n')
      const chooseTarget = !singleWorkspace && (activeIds.size > 0 || total > 0 || !defaultWorkspaceId)

      // Fill exactly the visible part of the sidebar viewport, so the bottom
      // shelves (Snoozed, Settled) sit on its bottom edge even while the
      // navigation above still occupies the scrollport. Without the stable
      // scrollport marker the CSS `100cqh` fallback applies.
      useEffect(() => {
        const root = rootRef.current
        if (root === null) return undefined
        const scrollport = typeof root.closest === 'function' ? root.closest('[data-sidebar-scrollport]') : null
        if (scrollport === null) return undefined
        let frame = 0
        const apply = () => {
          const rootTop = root.getBoundingClientRect().top
          const portRect = scrollport.getBoundingClientRect()
          const available = Math.min(scrollport.clientHeight, Math.max(140, portRect.bottom - rootTop))
          const next = Math.round(available) + 'px'
          if (root.style.height !== next) root.style.height = next
        }
        const schedule = () => {
          if (frame !== 0) return
          frame = window.requestAnimationFrame(() => { frame = 0; apply() })
        }
        schedule()
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : undefined
        if (observer !== undefined) observer.observe(scrollport)
        scrollport.addEventListener('scroll', schedule, { passive: true })
        window.addEventListener('resize', schedule)
        return () => {
          if (frame !== 0) window.cancelAnimationFrame(frame)
          if (observer !== undefined) observer.disconnect()
          scrollport.removeEventListener('scroll', schedule)
          window.removeEventListener('resize', schedule)
        }
      }, [wide, total])

      if (wide === false) return null

      // The claiming page renders in place of the shelves, and a component that
      // returns null is a valid "just hide the list" claim. Without a slot
      // renderer (an older host) we fail open and keep the shelves rather than
      // blank the column.
      if (pageClaimsColumn && typeof renderSlot === 'function') {
        const claimed = renderSlot('threadShelves.sidebar', { wide, panelId }, { entryKey: panelId })
        return claimed === undefined ? null : claimed
      }

      const rowCtx = {
        t, now, currentId, openRow, settleRow, unsettleRow, wakeRow, togglePin, archiveRow, setMenu,
        getTriggerProps, renderSlot, metaRows,
        styleForWorkspace: styleOf,
        busySet,
      }

      const renderSection = (key, label, rows, description) => {
        const expanded = !isCollapsed(key)
        return h('div', { className: 'ts-section', key },
          h('button', {
            type: 'button',
            className: 'ts-shelf-head',
            'aria-expanded': expanded,
            title: description,
            onClick: () => toggle(key),
          },
            h(ChevronIcon, { open: expanded }),
            h('span', { className: 'ts-shelf-label' }, label),
            h('span', { className: 'ts-shelf-count' }, String(rows.length)),
          ),
          // Always mounted: the wrapper animates 0fr → 1fr, and `visibility`
          // removes the collapsed rows from focus and pointer input.
          h('div', {
            className: 'ts-shelf-body',
            'data-open': expanded ? 'true' : 'false',
            'aria-hidden': expanded ? 'false' : 'true',
          },
            h('div', { className: 'ts-shelf-body-inner' },
              rows.map((row) => renderRow(row, key, rowCtx)),
            ),
          ),
        )
      }

      return h('div', {
        className: 'ts-root',
        ref: rootRef,
        onKeyDown: (event) => {
          if (event.key !== 'Escape') return
          if (archiveAsk !== null) {
            setArchiveAsk(null)
            return
          }
          if (query === '' || menu !== null || wsMenu !== null) return
          setQuery('')
        },
      },
        h('div', { className: 'ts-toolbar', key: 'toolbar' },
          h('div', { className: 'ts-search' },
            h(SearchIcon, { key: 'icon' }),
            h('input', {
              className: 'ts-search-input',
              type: 'text',
              value: query,
              maxLength: 500,
              spellCheck: false,
              autoComplete: 'off',
              placeholder: t('search.placeholder'),
              'aria-label': t('search.placeholder'),
              onChange: (event) => setQuery(event.target.value),
              onKeyDown: (event) => { if (event.key === 'Escape') setQuery('') },
            }),
            query !== '' && h('button', {
              type: 'button',
              className: 'ts-search-clear',
              title: t('search.clear'),
              'aria-label': t('search.clear'),
              onClick: () => setQuery(''),
            }, h(ClearIcon)),
          ),
          h('button', {
            type: 'button',
            className: 'ts-toolbar-button ts-scope-trigger',
            'data-active': activeIds.size > 0,
            'aria-haspopup': 'dialog',
            'aria-expanded': wsMenu?.creating === false,
            'aria-label': filterTitle,
            title: filterHint,
            onClick: event => openWorkspaceMenu(event),
            onContextMenu: canEditStyle ? openWorkspaceStyle : undefined,
            onKeyDown: canEditStyle ? event => {
              if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) openWorkspaceStyle(event)
            } : undefined,
          },
            h(WorkspaceIcon, { identity: filterStyle, size: 15 }),
            activeIds.size > 1 && h('span', { className: 'ts-scope-count', 'aria-hidden': true },
              activeIds.size > 9 ? '9+' : String(activeIds.size)),
          ),
          h('button', {
            type: 'button',
            className: 'ts-toolbar-button',
            'aria-haspopup': chooseTarget ? 'dialog' : undefined,
            'aria-expanded': chooseTarget ? wsMenu?.creating === true : undefined,
            title: singleWorkspace
              ? t('workspace.newSession', { name: workspaceNameOf(singleWorkspace) })
              : t('action.newSession'),
            'aria-label': t('action.newSession'),
            onClick: openNewSessionMenu,
          }, h(NewSessionIcon)),
        ),
        notice !== null && h('div', {
          className: 'ts-notice',
          role: 'status',
          key: 'notice',
          onClick: () => setNotice(null),
        }, notice),
        archiveAsk !== null && h('div', {
          className: 'ts-banner',
          role: 'alertdialog',
          'aria-label': t('archive.confirm.title'),
          key: 'archive',
        },
          h('div', { className: 'ts-banner-title' }, t('archive.confirm.title')),
          h('div', { className: 'ts-banner-thread' }, archiveAsk.title),
          h('div', { className: 'ts-banner-body' }, t('archive.confirm.body')),
          h('div', { className: 'ts-banner-actions' },
            h('button', {
              type: 'button',
              className: 'ts-button',
              onClick: () => setArchiveAsk(null),
            }, t('archive.confirm.cancel')),
            h('button', {
              type: 'button',
              className: 'ts-button ts-button-primary',
              onClick: () => {
                const id = archiveAsk.id
                setArchiveAsk(null)
                archiveRow({ id }, true)
              },
            }, t('archive.confirm.accept')),
          ),
        ),
        h('div', { className: 'ts-main', key: 'main', ref: mainRef },
          trimmedQuery !== ''
            ? (searchResults.length > 0
              ? h(React.Fragment, null,
                searchResults.map((entry) => renderRow(entry, entry.shelf, rowCtx)),
                searching && h('div', { className: 'ts-search-more', key: 'searching' }, t('search.searching')),
                searchHasMore && !searching && h('div', { className: 'ts-search-more', key: 'more' }, t('search.more')),
              )
              : h('div', { className: 'ts-empty', key: 'empty' },
                h('div', { className: 'ts-empty-title' },
                  searching ? t('search.searching') : searchError ? t('search.error') : t('search.empty')),
              ))
            : h(React.Fragment, null,
              listsReady && activeCount === 0 && h('div', { className: 'ts-empty', key: 'empty' },
                h('div', { className: 'ts-empty-title' },
                  t((total === 0 ? 'empty.' : 'empty.active.') + emptyScope)),
                h('button', {
                  type: 'button',
                  className: 'ts-empty-action',
                  onClick: openNewSessionMenu,
                },
                  h(NewSessionIcon),
                  h('span', null, t('action.newSession')),
                ),
              ),
              h('div', { className: 'ts-active-queue', key: 'active', ref: activeQueueRef },
                activeRows.map((entry) => renderRow(entry, 'working', rowCtx)),
              ),
              h('div', {
                className: 'ts-working-group',
                key: 'working',
                'data-empty': workingRows.length === 0,
              },
                h('div', {
                  className: 'ts-divider',
                  key: 'divider',
                  role: 'separator',
                  'aria-label': t('shelf.working'),
                  'aria-hidden': workingRows.length === 0,
                },
                  h('span', { className: 'ts-divider-label' },
                    workingRows.length > 0 ? t('shelf.working') + ' · ' + workingRows.length : t('shelf.working')),
                ),
                h('div', {
                  className: 'ts-working-rows',
                  ref: workingQueueRef,
                  onScroll: (event) => {
                    const snapshot = queueMotion.current.previous
                    if (snapshot !== null) snapshot.workingScroll = event.currentTarget.scrollTop
                  },
                }, workingRows.map((entry) => renderRow(entry, 'working', rowCtx))),
              ),
            ),
        ),
        trimmedQuery === '' && h('div', { className: 'ts-bottom', key: 'bottom' },
          renderSection('snoozed', t('shelf.snoozed'), shelves.snoozed, null),
          renderSection('settled', t('shelf.settled'), shelves.settled, t('settled.hint')),
        ),
        menu !== null && h(MenuLayer, {
          key: 'menu',
          menu,
          onClose: () => setMenu(null),
          onSnooze: (until) => snoozeRow(menu.row, until),
          t,
          menuRef,
        }),
        wsMenu !== null && h(WorkspaceMenu, {
          key: 'ws-menu',
          menu: wsMenu,
          workspaces,
          workspaceActivity,
          environmentStore: props.environmentStore,
          activeIds,
          pins: pinnedWorkspaces,
          defaultWorkspaceId,
          styleOf,
          onPin: id => setWorkspacePins(toggleWorkspace(pinnedWorkspaces, id)),
          onPick: ids => setFilter(workspaceFilter(ids)),
          onNewSession: startSessionIn,
          onEdit: props.editWorkspace,
          onRename: props.renameWorkspace,
          useWorkspaceAccess: props.useWorkspaceAccess,
          onAdd: addWorkspace,
          onClose: closeWorkspaceMenu,
          t,
        }),
      )
    }

    function playQueueMotion(motion, node, frames, timing) {
      motion.live.get(node)?.cancel()
      const animation = node.animate(frames, timing)
      motion.live.set(node, animation)
      animation.onfinish = () => {
        if (motion.live.get(node) === animation) motion.live.delete(node)
      }
    }

    function playQueueSpring(motion, node, from, overshoot, timing) {
      const rest = { transform: 'translateY(0)' }
      if (from.clipPath !== undefined) rest.clipPath = 'inset(0)'
      // Keep the original approach time and spend the extra time on the rebound and settling.
      const durationScale = 1.25
      const approachEnd = 0.70 / durationScale
      const reboundEnd = 0.87 / durationScale
      playQueueMotion(motion, node, [
        { ...from, easing: 'cubic-bezier(0.22, 0.61, 0.42, 0.98)' },
        { ...rest, offset: approachEnd, easing: 'cubic-bezier(0.28, 0.113, 0.58, 1)' },
        { ...rest, ...overshoot, offset: reboundEnd, easing: 'ease-in-out' },
        rest,
      ], { ...timing, duration: timing.duration * durationScale, easing: 'linear' })
    }

    function resetQueueMotion(motion) {
      if (motion.previous !== null) {
        for (const { node } of motion.previous.items.values()) {
          motion.live.get(node)?.cancel()
          motion.live.delete(node)
        }
      }
      for (const stop of motion.exits.values()) stop()
    }

    function animateQueueExit(motion, main, item, previous) {
      const { node, direction, top, left, height, width } = item
      const working = direction === 1
      const slotTop = top - (working ? previous.workingScroll : 0)
      const visibleTop = working ? Math.max(slotTop, previous.workingTop) : slotTop
      const visibleBottom = working ? Math.min(slotTop + height, previous.workingBottom) : slotTop + height
      if (visibleBottom <= visibleTop) return

      const mask = document.createElement('div')
      mask.className = 'ts-queue-exit'
      mask.setAttribute('aria-hidden', 'true')
      mask.inert = true
      mask.style.top = visibleTop + 'px'
      mask.style.left = left + 'px'
      mask.style.width = width + 'px'
      mask.style.height = (visibleBottom - visibleTop) + 'px'
      const ghost = node.cloneNode(true)
      ghost.style.top = (slotTop - visibleTop) + 'px'
      mask.appendChild(ghost)
      main.appendChild(mask)

      const animation = ghost.animate([
        { transform: 'translateY(0)' },
        { transform: 'translateY(' + (direction * 100) + '%)' },
      ], QUEUE_SLIDE)
      const remove = () => {
        mask.remove()
        if (motion.exits.get(item.exitKey) === stop) motion.exits.delete(item.exitKey)
      }
      const stop = () => {
        animation.cancel()
        remove()
      }
      motion.exits.get(item.exitKey)?.()
      motion.exits.set(item.exitKey, stop)
      animation.onfinish = remove
      animation.oncancel = remove
    }

    function animateQueues(motion, main, active, working, filter, allowMotion, reveal) {
      const previous = motion.previous
      const sameFilter = previous !== null && previous.filter === filter
      const items = new Map()
      // The divider moves with the group, while only the rows follow scrollTop.
      // Keep all motion and exit masks in the main area's coordinates.
      const group = working.parentElement
      const divider = working.previousElementSibling
      const groupTop = group.offsetTop
      const workingTop = groupTop + working.offsetTop
      items.set(WORKING_DIVIDER, {
        node: divider, direction: 0, index: 0, top: groupTop + divider.offsetTop,
      })
      for (const queue of [active, working]) {
        const direction = queue === working ? 1 : -1
        const queueTop = queue === working ? workingTop : queue.offsetTop
        const queueLeft = queue.offsetLeft + (queue === working ? group.offsetLeft : 0)
        for (const [index, node] of Array.from(queue.children).entries()) {
          const id = node.dataset.id
          // Offset coordinates exclude the current WAAPI transform. A streaming
          // update midway through a slide must keep the same layout baseline.
          items.set(id, {
            node, direction, index,
            exitKey: direction + ':' + id,
            top: queueTop + node.offsetTop,
            left: queueLeft + node.offsetLeft,
            height: node.offsetHeight,
            width: node.offsetWidth,
          })
        }
      }

      const isEntering = (id, item) => previous.items.get(id)?.direction !== item.direction
      if (sameFilter && [...items].some(([id, item]) => item.direction === 1 && isEntering(id, item))) {
        working.scrollTop = working.scrollHeight
      }
      const workingScroll = working.scrollTop

      if (!allowMotion || reveal || !sameFilter) resetQueueMotion(motion)
      motion.previous = {
        items, filter, workingScroll, workingTop, workingBottom: workingTop + working.clientHeight,
      }
      if (!allowMotion) return

      if (reveal) {
        let index = 0
        for (const [id, { node }] of items) {
          if (id === WORKING_DIVIDER) continue
          playQueueMotion(motion, node, [{ opacity: 0 }, { opacity: 1 }], {
            duration: 200, delay: Math.min(index * 32, 320), easing: 'ease-out', fill: 'backwards',
          })
          index++
        }
        return
      }
      if (!sameFilter) return

      // Resize and text updates can change geometry without any queue operation.
      const queueChanged = previous.items.size !== items.size || [...items].some(([id, item]) =>
        isEntering(id, item) || previous.items.get(id).index !== item.index)
      if (!queueChanged) return

      // Dequeues, enqueues and survivor shifts all start in this layout pass.
      for (const [id, item] of previous.items) {
        if (id !== WORKING_DIVIDER && items.get(id)?.direction !== item.direction) {
          animateQueueExit(motion, main, item, previous)
        }
      }
      for (const [id, item] of items) {
        const { node, direction, exitKey } = item
        const old = previous.items.get(id)
        if (isEntering(id, item)) {
          motion.exits.get(exitKey)?.()
          const from = {
            transform: 'translateY(' + (direction * 100) + '%)',
            clipPath: direction === 1 ? 'inset(0 0 100% 0)' : 'inset(100% 0 0 0)',
          }
          // Clip the opposite edge during the rebound to stay inside the slot.
          const rebound = QUEUE_REBOUND_RATIO * 100
          const overshoot = {
            transform: 'translateY(' + (-direction * rebound) + '%)',
            clipPath: direction === 1 ? 'inset(' + rebound + '% 0 0 0)' : 'inset(0 0 ' + rebound + '% 0)',
          }
          playQueueSpring(motion, node, from, overshoot, QUEUE_SLIDE)
          continue
        }

        const scrollDelta = direction === 1 ? workingScroll - previous.workingScroll : 0
        const delta = old.top - item.top + scrollDelta
        if (Math.abs(delta) <= 1) continue
        let travel = delta
        const from = {}
        if (motion.live.has(node)) {
          const style = getComputedStyle(node)
          travel += style.transform === 'none' ? 0 : new DOMMatrixReadOnly(style.transform).m42
          if (style.clipPath !== 'none') from.clipPath = style.clipPath
        }
        from.transform = 'translateY(' + travel + 'px)'
        const rebound = -Math.sign(travel) * Math.min(Math.abs(travel) * QUEUE_REBOUND_RATIO, 1)
        playQueueSpring(motion, node, from, { transform: 'translateY(' + rebound + 'px)' }, QUEUE_SHIFT)
      }
    }

    function workingAge(timestamp, now) {
      const elapsed = Math.max(0, now - timestamp)
      const unit = elapsed >= 3600000 ? 'h' : elapsed >= 60000 ? 'm' : 's'
      const step = unit === 'h' ? 3600000 : unit === 'm' ? 60000 : 1000
      return { text: Math.floor(elapsed / step) + unit, delay: step - (elapsed % step) }
    }

    function WorkingAge({ timestamp }) {
      const [clock, setClock] = useState(Date.now)
      const valid = Number.isFinite(timestamp) && timestamp > 0
      useEffect(() => {
        if (!valid) return undefined

        // Keep the clock inside this label so each tick leaves the queues alone.
        let timer
        const update = () => {
          window.clearTimeout(timer)
          if (document.hidden) return
          const now = Date.now()
          setClock(now)
          timer = window.setTimeout(update, workingAge(timestamp, now).delay)
        }
        update()
        document.addEventListener('visibilitychange', update)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('visibilitychange', update)
        }
      }, [timestamp, valid])
      return valid ? workingAge(timestamp, clock).text : '—'
    }

    function displayTitleOf(row, t) {
      if (row.blank) return t('session.new')
      const title = row.summary && row.summary.displayTitle
      return title || t('session.untitled')
    }

    /** Captured target for the app's native Session context menu. */
    function sessionMenuTarget(row) {
      if (!row || row.blank === true) return undefined
      const title = row.summary && row.summary.displayTitle
      return {
        kind: 'session',
        value: {
          sessionId: row.id,
          displayTitle: typeof title === 'string' ? title : '',
        },
      }
    }

    /**
     * A Session whose agent is still working and needs no human right now. A
     * pending question or approval keeps the row in the human-in-the-loop group
     * above the divider.
     */
    function isBusyRow(row) {
      return Boolean(row && row.status && row.status.running && !row.status.pendingInteraction)
    }

    function renderRow(row, shelf, ctx) {
      const { t, now, currentId, openRow, settleRow, unsettleRow, wakeRow, togglePin, archiveRow, setMenu, styleForWorkspace, getTriggerProps } = ctx
      const title = displayTitleOf(row, t)
      const status = row.status
      let state = 'idle'
      if (status && status.pendingInteraction) state = 'waiting'
      else if (status && status.running) state = 'running'
      else if (status && status.completionUnread) state = 'unread'
      else if (shelf === 'snoozed') state = 'snoozed'

      const statusLabel = state === 'waiting'
        ? t('status.waiting')
        : state === 'running'
          ? t('status.running')
          : state === 'unread'
            ? t('status.unread')
            : shelf === 'settled'
              ? (row.autoSettled
                ? t('status.settledAuto', { days: AUTO_SETTLE_DAYS })
                : t('status.settled'))
              : shelf === 'snoozed'
                ? t('status.snoozed', { time: row.wakeAt === 0 ? t('snooze.indefinite') : wakeTimeLabel(row.wakeAt, now) })
                : t('status.idle')
      const meta = [row.workspace, statusLabel].filter(Boolean).join(' · ')
      // T3-style card: project line, title, optional context lines. The right slot of the
      // project line carries the live status or the time, and the row actions
      // take that slot on hover.
      const rowWorkspaceStyle = row.workspaceId !== undefined
        ? styleForWorkspace(row.workspaceId)
        : null
      let slotText = ''
      let slotTone = 'muted'
      let wokeShown = false
      if (shelf === 'working') {
        if (state === 'waiting') {
          slotText = t('status.waiting')
          slotTone = 'waiting'
        } else if (state === 'running') {
          slotText = h(WorkingAge, { timestamp: row.summary.updatedAt })
          slotTone = 'running'
        } else if (state === 'unread') {
          slotText = t('status.unread')
          slotTone = 'running'
        } else if (row.wokeAt !== undefined) {
          // T3's Woke label: the snooze timer fired and the thread is back.
          slotText = t('status.woke')
          slotTone = 'waiting'
          wokeShown = true
        } else {
          slotText = relativeTime(row.summary.updatedAt, now, t('time.now')) || t('time.now')
        }
      } else if (shelf === 'snoozed') {
        slotText = row.wakeAt === 0 ? t('snooze.indefinite') : clockTime(row.wakeAt)
      } else {
        slotText = relativeTime(row.settledAt || row.summary.updatedAt, now, t('time.now')) || t('time.now')
      }
      const attention = state === 'running' || state === 'waiting' || state === 'unread'

      const actions = []
      if (shelf === 'working') {
        actions.push(h('button', {
          key: 'pin',
          type: 'button',
          className: 'ts-icon-button' + (row.pinned ? ' ts-icon-button-active' : ''),
          title: row.pinned ? t('action.unpin') : t('action.pin'),
          'aria-label': row.pinned ? t('action.unpin') : t('action.pin'),
          'aria-pressed': row.pinned ? 'true' : 'false',
          onClick: (event) => { event.stopPropagation(); togglePin(row) },
        }, h(PinIcon, { filled: row.pinned })))
        actions.push(h('button', {
          key: 'snooze',
          type: 'button',
          className: 'ts-icon-button',
          title: t('action.snooze'),
          'aria-label': t('action.snooze'),
          onClick: (event) => {
            event.stopPropagation()
            const rect = event.currentTarget.getBoundingClientRect()
            setMenu({ row, x: rect.right - 8, y: rect.bottom + 4 })
          },
        }, h(ClockIcon)))
        // T3 blocks settle while work is in flight or waiting on a human.
        if (!(status && (status.running || status.pendingInteraction))) {
          actions.push(h('button', {
            key: 'settle',
            type: 'button',
            className: 'ts-icon-button',
            title: t('action.settle'),
            'aria-label': t('action.settle'),
            onClick: (event) => { event.stopPropagation(); settleRow(row) },
          }, h(SettleIcon)))
        }
      } else if (shelf === 'snoozed') {
        actions.push(h('button', {
          key: 'wake',
          type: 'button',
          className: 'ts-icon-button',
          title: t('action.wake'),
          'aria-label': t('action.wake'),
          onClick: (event) => { event.stopPropagation(); wakeRow(row) },
        }, h(WakeIcon)))
        // T3 blocks settle while work is in flight or waiting on a human.
        if (!(status && (status.running || status.pendingInteraction))) {
          actions.push(h('button', {
            key: 'settle',
            type: 'button',
            className: 'ts-icon-button',
            title: t('action.settle'),
            'aria-label': t('action.settle'),
            onClick: (event) => { event.stopPropagation(); settleRow(row) },
          }, h(SettleIcon)))
        }
      } else {
        actions.push(h('button', {
          key: 'unsettle',
          type: 'button',
          className: 'ts-icon-button',
          title: t('action.unsettle'),
          'aria-label': t('action.unsettle'),
          onClick: (event) => { event.stopPropagation(); unsettleRow(row) },
        }, h(UnsettleIcon)))
        actions.push(h('button', {
          key: 'archive',
          type: 'button',
          className: 'ts-icon-button',
          title: t('action.archive'),
          'aria-label': t('action.archive'),
          onClick: (event) => { event.stopPropagation(); archiveRow(row) },
        }, h(ArchiveIcon)))
      }

      // Only active work can show additional metadata. Parking shelves stay compact.
      const compact = shelf !== 'working'
      const workspaceMark = h('span', { className: 'ts-ws-mark', 'aria-hidden': true },
        rowWorkspaceStyle === null ? null : h(NativeIcon, {
          name: rowWorkspaceStyle.icon,
          color: colorHexOf(rowWorkspaceStyle.color),
          size: compact ? 13 : 14,
        }))
      // The row's open button is already its keyboard focus stop. The trigger
      // stays programmatically focusable for the shared menu's focus contract
      // and handles Shift+F10 bubbling from the open button.
      const contextMenuProps = row.blank === true ? {} : getTriggerProps(sessionMenuTarget(row), {
        tabIndex: -1,
        onKeyDown: (event) => {
          if (event.target !== event.currentTarget) return
          if (event.key !== 'Enter' && event.key !== ' ') return
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
          event.preventDefault()
          openRow(row)
        },
      })

      return h('div', {
        key: row.id,
        className: 'ts-row',
        title: meta,
        'data-selected': row.id === currentId ? 'true' : 'false',
        'data-settled': shelf === 'settled' ? 'true' : 'false',
        'data-shelf': shelf,
        'data-id': row.id,
        'data-busy': ctx.busySet !== undefined && ctx.busySet.has(row.id) ? 'true' : 'false',
        'data-attention': attention ? 'true' : 'false',
        'data-compact': compact ? 'true' : 'false',
        ...contextMenuProps,
      },
        compact
          ? h('button', {
            type: 'button',
            className: 'ts-open ts-open-compact',
            onClick: () => { openRow(row) },
          },
            workspaceMark,
            h('span', { className: 'ts-dot', 'data-state': state, 'aria-hidden': true }),
            h('span', { className: 'ts-title' }, title),
            row.pinned && h('span', { className: 'ts-pin', 'aria-hidden': true }, h(PinIcon, { filled: true })),
            h('span', { className: 'ts-slot', 'data-tone': slotTone }, slotText),
          )
          : h('button', {
            type: 'button',
            className: 'ts-open',
            onClick: () => { openRow(row) },
          },
            h('span', { className: 'ts-body' },
              h('span', { className: 'ts-line-top' },
                workspaceMark,
                row.workspace !== '' && h('span', { className: 'ts-ws-name' }, row.workspace),
                h('span', { className: 'ts-meta' },
                  wokeShown && h(NativeIcon, {
                    name: 'alarm-clock-outline',
                    size: 12,
                    className: 'ts-meta-icon',
                  }),
                  state !== 'idle' && h('span', {
                    className: 'ts-dot',
                    'data-state': state,
                    'aria-hidden': true,
                  }),
                  h('span', { className: 'ts-slot', 'data-tone': slotTone }, slotText),
                ),
              ),
              h('span', { className: 'ts-title-row' },
                h('span', { className: 'ts-title' }, title),
                row.pinned && h('span', { className: 'ts-pin', 'aria-hidden': true }, h(PinIcon, { filled: true })),
              ),
              ...(row.blank ? [] : renderSessionMeta(ctx, {
                sessionId: row.id, workspaceId: row.workspaceId, shelf, selected: row.id === currentId, compact,
              })),
            ),
          ),
        h('span', { className: 'ts-actions' }, actions),
      )
    }

    /** Two-digit zero padding for the picker's numbers. */
    function pad2(value) {
      return value < 10 ? '0' + value : String(value)
    }

    /** Local `YYYY-MM-DD` key for a Date. */
    function localDayKey(date) {
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
    }

    /** Timestamp from the picker's separate date / hour / minute values. */
    function customSnoozeStamp(dayKey, hour, minute) {
      const parts = dayKey.split('-').map(Number)
      if (parts.length !== 3 || parts.some((value) => !Number.isFinite(value))) return null
      return new Date(parts[0], parts[1] - 1, parts[2], hour, minute, 0, 0).getTime()
    }

    /** Today plus the next seven days. */
    const SNOOZE_DAYS = 8
    const SNOOZE_HOURS = Array.from({ length: 24 }, (_, index) => index)
    const SNOOZE_MINUTES = Array.from({ length: 60 }, (_, index) => index)

    /**
     * A compact dropdown whose popup list scrolls, so long option sets (dates,
     * 24 hours) never stretch the snooze panel.
     */
    function PickerSelect({ value, options, onChange, label, className }) {
      const [open, setOpen] = useState(false)
      const popup = useRef(null)
      useLayoutEffect(() => {
        const list = popup.current
        if (!open || !list) return
        const rect = list.parentElement.getBoundingClientRect()
        const below = window.innerHeight - rect.bottom - 14
        const above = rect.top - 14
        if (below < list.offsetHeight && above > below) {
          list.style.top = 'auto'
          list.style.bottom = 'calc(100% + 4px)'
        }
        list.style.maxHeight = Math.min(220, Math.max(above, below)) + 'px'
        const selected = list.querySelector('[aria-selected="true"]')
        if (selected) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2
      }, [open])
      const current = options.find((option) => option.value === value)
      return h('span', {
        className: 'ts-pick' + (className === undefined ? '' : ' ' + className),
        onBlur: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
        },
      },
        h('button', {
          type: 'button',
          className: 'ts-pick-button',
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          'aria-label': label,
          onClick: () => setOpen((previous) => !previous),
        },
          h('span', { className: 'ts-pick-value' }, current === undefined ? '' : current.label),
          h(NativeIcon, { name: 'chevron-down', size: 10, className: 'ts-pick-chevron' }),
        ),
        open && h('div', { className: 'ts-pick-pop', role: 'listbox', ref: popup },
          options.map((option) => h('button', {
            key: option.value,
            type: 'button',
            role: 'option',
            'aria-selected': option.value === value ? 'true' : 'false',
            className: 'ts-pick-option' + (option.value === value ? ' ts-pick-option-selected' : ''),
            onClick: () => {
              onChange(option.value)
              setOpen(false)
            },
          },
            h('span', { className: 'ts-pick-option-label' }, option.full === undefined ? option.label : option.full),
            option.value === value && h('span', { className: 'ts-pick-option-check' }, h(CheckIcon)),
          )),
        ),
      )
    }

    function PresetFields({ preset, onChange, t, calendar }) {
      const { unit, value } = preset
      const relative = isDuration(unit)
      const units = Object.keys(UNIT_MINUTES)
      if (calendar) units.push('today', 'tomorrow', ...WEEKDAYS)
      return h(React.Fragment, null,
        h('input', {
          className: 'ts-pick-button', type: relative ? 'number' : 'time',
          min: relative ? 1 : undefined, step: relative ? 1 : 60,
          'aria-label': t(relative ? 'snooze.duration' : 'snooze.time'),
          value, onChange: event => onChange({ unit, value: event.target.value }),
        }),
        h('select', {
          className: 'ts-pick-button', value: unit, 'aria-label': t('snooze.unit'),
          onChange: event => {
            const next = event.target.value
            const sameType = isDuration(next) === relative
            onChange({ unit: next, value: sameType ? value : relative ? '09:00' : '1' })
          },
        }, units.map(key => h('option', { key, value: key }, unitLabel(key, t)))),
      )
    }

    function PresetEditor({ presets, onSave, onCancel, t }) {
      const [draft, setDraft] = useState(presets)
      const valid = validPresets(draft)
      const duplicate = !valid && draft.every(presetKey)
      return h('div', { className: 'ts-snooze-custom ts-snooze-edit' },
        h('div', { className: 'ts-menu-title' }, t('snooze.edit')),
        draft.map((preset, i) => h('div', { className: 'ts-snooze-parts', key: i },
          h(PresetFields, {
            preset, calendar: true, t,
            onChange: next => setDraft(draft.map((item, index) => index === i ? next : item)),
          }),
          h('button', {
            className: 'ts-icon-button', type: 'button', 'aria-label': t('snooze.remove'),
            onClick: () => setDraft(draft.filter((_, index) => index !== i)),
          }, h(ClearIcon)),
        )),
        duplicate && h('div', { className: 'ts-menu-title', role: 'alert' }, t('snooze.duplicate')),
        h('div', { className: 'ts-snooze-actions' },
          h('button', {
            type: 'button', className: 'ts-button', disabled: draft.length >= PRESET_LIMIT,
            onClick: () => setDraft([...draft, { unit: 'minutes', value: '' }]),
          }, t('snooze.add')),
          h('button', {
            type: 'button', className: 'ts-button', onClick: () => setDraft(SNOOZE_PRESETS),
          }, t('style.reset')),
        ),
        h('div', { className: 'ts-snooze-actions' },
          h('button', { type: 'button', className: 'ts-button', onClick: onCancel }, t('snooze.customCancel')),
          h('button', {
            type: 'button', className: 'ts-button ts-button-primary', disabled: !valid,
            onClick: () => { if (valid) onSave(draft) },
          }, t('style.done')),
        ),
      )
    }

    function MenuLayer({ menu, onClose, onSnooze, t, menuRef }) {
      const [page, setPage] = useState('list')
      const [mode, setMode] = useState('duration')
      const [presets, setPresets] = useState(() => {
        const saved = readJson(PRESETS_KEY, null)
        return validPresets(saved) ? saved : SNOOZE_PRESETS
      })
      const [duration, setDuration] = useState({ unit: 'minutes', value: '10' })
      const [parts, setParts] = useState(() => {
        const next = new Date(Date.now() + 60 * 60 * 1000)
        return { day: localDayKey(next), hour: next.getHours(), minute: next.getMinutes() }
      })
      const [now, setNow] = useState(() => Date.now())
      useEffect(() => {
        const timer = window.setTimeout(() => setNow(Date.now()), 60000 - (now % 60000))
        return () => window.clearTimeout(timer)
      }, [now])
      const choices = snoozeChoices(presets, now)
      const width = page === 'edit' ? 284 : 248
      const height = page === 'edit' ? 446 : page === 'list' ? 20 + (choices.length + 2) * 30 : 190
      const viewportWidth = window.innerWidth || 1024
      const viewportHeight = window.innerHeight || 800
      const left = Math.max(8, Math.min(menu.x - width, viewportWidth - width - 8))
      const top = menu.y + height <= viewportHeight - 8 ? menu.y : Math.max(8, menu.y - height - 36)
      const back = () => setPage('list')

      const dayOptions = []
      if (mode === 'datetime') {
        const start = new Date(now)
        const shortFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
        const longFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', weekday: 'long' })
        for (let index = 0; index < SNOOZE_DAYS; index++) {
          const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
          const label = index === 0 ? t('snooze.today') : index === 1 ? t('snooze.tomorrow') : shortFormat.format(day)
          dayOptions.push({ value: localDayKey(day), label, full: index < 2 ? label : longFormat.format(day) })
        }
      }
      const customTime = stamp => mode === 'datetime'
        ? customSnoozeStamp(parts.day, parts.hour, parts.minute)
        : presetKey(duration) ? presetTime(duration, stamp) : null
      const preview = customTime(now)
      const applyCustom = () => {
        const stamp = Date.now()
        const until = customTime(stamp)
        if (until > stamp) onSnooze(until)
        else setNow(stamp)
      }
      const selectChoice = ({ preset, until }) => {
        // Relative delays start at the click. Never roll a stale calendar
        // choice forward to a different day if the menu crossed midnight.
        const stamp = Date.now()
        const target = isDuration(preset.unit) ? presetTime(preset, stamp) : until
        if (target > stamp) onSnooze(target)
        else setNow(stamp)
      }

      return h(React.Fragment, null,
        h('div', { className: 'ts-backdrop', onClick: onClose }),
        h('div', {
          className: 'ts-menu',
          style: { left, top, width, maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100vh - 16px)', boxSizing: 'border-box' },
          role: page === 'list' ? 'menu' : 'dialog',
          'aria-label': t(page === 'edit' ? 'snooze.edit' : 'action.snooze'),
          tabIndex: -1,
          ref: menuRef,
          onKeyDown: event => { if (event.key === 'Escape') onClose() },
        },
          page === 'list' && h('div', { className: 'ts-snooze-list' },
            choices.map(choice => h('button', {
              key: presetKey(choice.preset), type: 'button', className: 'ts-menu-item',
              role: 'menuitem', onClick: () => selectChoice(choice),
            },
              h(ClockIcon), presetLabel(choice.preset, t),
              h('span', { className: 'ts-snooze-when' }, wakeTimeLabel(choice.until, now)),
            )),
            h('button', {
              type: 'button', className: 'ts-menu-item', role: 'menuitem', onClick: () => onSnooze(0),
            }, h(ClockIcon), t('snooze.indefinite')),
            h('div', { className: 'ts-menu-sep' }),
            h('button', {
              type: 'button', className: 'ts-menu-item', role: 'menuitem', onClick: () => setPage('custom'),
            }, h(NativeIcon, { name: 'edit-outline', size: 14 }), t('snooze.custom')),
          ),
          page === 'edit' && h(PresetEditor, {
            presets, t, onCancel: () => setPage('custom'),
            onSave: next => {
              writeJson(PRESETS_KEY, next)
              setPresets(next)
              back()
            },
          }),
          page === 'custom' && h('div', { className: 'ts-snooze-custom' },
            h('div', { className: 'ts-snooze-modes' },
              ['duration', 'datetime'].map(key => h('button', {
                key, type: 'button', className: 'ts-button', 'aria-pressed': mode === key,
                onClick: () => setMode(key),
              }, t('snooze.' + key))),
            ),
            mode === 'duration' ? h('div', {
              className: 'ts-snooze-parts',
              onKeyDown: event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') applyCustom() },
            }, h(PresetFields, { preset: duration, onChange: setDuration, t })) :
            h('div', { className: 'ts-snooze-parts' },
              h(PickerSelect, {
                value: parts.day,
                options: dayOptions,
                label: t('snooze.date'),
                className: 'ts-pick-date',
                onChange: (value) => setParts((previous) => ({ ...previous, day: value })),
              }),
              h(PickerSelect, {
                value: String(parts.hour),
                options: SNOOZE_HOURS.map((hour) => ({ value: String(hour), label: pad2(hour) })),
                label: t('snooze.unit.hours'),
                onChange: (value) => setParts((previous) => ({ ...previous, hour: Number(value) })),
              }),
              h(PickerSelect, {
                value: String(parts.minute),
                options: SNOOZE_MINUTES.map((minute) => ({ value: String(minute), label: pad2(minute) })),
                label: t('snooze.unit.minutes'),
                onChange: (value) => setParts((previous) => ({ ...previous, minute: Number(value) })),
              }),
            ),
            h('div', { className: 'ts-menu-title', 'aria-live': 'polite' },
              preview > now ? wakeTimeLabel(preview, now) : t(mode === 'duration' ? 'snooze.invalidDuration' : 'snooze.invalid')),
            h('div', { className: 'ts-snooze-actions' },
              h('button', { type: 'button', className: 'ts-button', onClick: back }, t('snooze.customCancel')),
              h('button', {
                type: 'button', className: 'ts-button ts-button-primary',
                disabled: !(preview > now), onClick: applyCustom,
              }, t('snooze.customConfirm')),
            ),
            h('button', {
              type: 'button', className: 'ts-menu-item', onClick: () => setPage('edit'),
            }, t('snooze.edit')),
          ),
        ),
      )
    }

    // Position a single popover for filtering, starting a session and changing
    // identity. Only the results scroll, so search and Add stay in reach.
    function useWorkspacePosition(anchor, panel) {
      useLayoutEffect(() => {
        const place = () => {
          if (!panel.current) return
          const rect = anchor.getBoundingClientRect()
          const start = anchor.closest('.ts-root')?.getBoundingClientRect().left ?? rect.left
          const below = window.innerHeight - rect.bottom - 12
          const above = rect.top - 12
          const flip = below < 320 && above > below
          Object.assign(panel.current.style, {
            left: Math.max(8, Math.min(start, window.innerWidth - panel.current.offsetWidth - 8)) + 'px',
            top: flip ? 'auto' : rect.bottom + 4 + 'px',
            bottom: flip ? window.innerHeight - rect.top + 4 + 'px' : 'auto',
            maxHeight: Math.min(448, flip ? above : below) + 'px',
          })
        }
        place()
        window.addEventListener('resize', place)
        return () => window.removeEventListener('resize', place)
      }, [anchor, panel])
    }

    function WorkspaceMenu({ menu, workspaces, workspaceActivity, environmentStore, activeIds, pins, defaultWorkspaceId, styleOf,
      onPin, onPick, onNewSession, onEdit, onRename, useWorkspaceAccess, onAdd, onClose, t }) {
      const { creating, anchor } = menu
      const panel = useRef(null)
      const input = useRef(null)
      const list = useRef(null)
      const listScrollTop = useRef(0)
      const gridId = React.useId()
      const [query, setQuery] = useState('')
      const [multi, setMulti] = useState(false)
      const [cursor, setCursor] = useState(() => !creating ? [...activeIds][0] : undefined)
      // Keep the tab stop and arrow-key position when a pointer leaves the row.
      const [highlightSource, setHighlightSource] = useState('keyboard')
      const [editing, setEditing] = useState(menu.editId ?? null)
      const environments = useSource(environmentStore)
      const choices = useMemo(() => workspaceChoices(workspaces, environments, pins, defaultWorkspaceId, t),
        [workspaces, environments, pins, defaultWorkspaceId, t])
      const editor = choices.find(item => item.id === editing && item.id !== defaultWorkspaceId)
      const closeEditor = () => menu.editId ? onClose() : setEditing(null)
      const reviewCount = !workspaceActivity || creating ? 0 : activeIds.size
        ? [...activeIds].reduce((sum, id) => sum + (workspaceActivity.get(id)?.review ?? 0), 0)
        : workspaceActivity.get(null).review
      const showSelection = !creating && activeIds.size > 0 && (multi || activeIds.size > 1)
      const showFilterSummary = !creating && (activeIds.size > 0 || reviewCount > 0)
      const rows = useMemo(() => {
        const targets = creating && activeIds.size ? choices.filter(item => activeIds.has(item.id)) : choices
        const matches = matchingWorkspaces(targets, query)
        if (!creating && !query.trim()) matches.unshift({ id: null, name: t('workspace.all'), paths: [] })
        return matches
      }, [choices, creating, activeIds, query, t])
      const index = Math.max(0, rows.findIndex(row => row.id === cursor))
      const highlighted = highlightSource ? rows[index] : undefined
      const title = t(creating ? 'workspace.pickForSession' : 'workspace.filter')
      useWorkspacePosition(anchor, panel)
      useLayoutEffect(() => {
        if (!editor) input.current?.focus({ preventScroll: true })
        if (list.current) list.current.scrollTop = listScrollTop.current
      }, [editor?.id])
      useLayoutEffect(() => {
        if (highlightSource === 'keyboard') list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
      }, [index, query, editor?.id, highlightSource])

      const highlight = (id, source = 'keyboard') => {
        setCursor(id)
        setHighlightSource(source)
      }
      const leaveRow = () => setHighlightSource(source => source === 'pointer' ? null : source)
      const focusControl = event => {
        if (event.target !== input.current) setHighlightSource(null)
      }
      const changeQuery = value => {
        setQuery(value)
        highlight(undefined)
      }
      const select = (id, shift) => {
        if (creating) return onNewSession(id)
        if (id !== null && (multi || shift)) {
          onPick(toggleWorkspace([...activeIds], id))
          setCursor(id)
          input.current?.focus({ preventScroll: true })
          return
        }
        onPick(id === null ? [] : [id])
        onClose()
      }
      const editStyle = id => {
        // The editor unmounts the grid, so the hovered row may never receive pointerleave.
        listScrollTop.current = list.current?.scrollTop ?? 0
        leaveRow()
        setCursor(id)
        setEditing(id)
      }
      const keyDown = event => {
        if (event.defaultPrevented || event.nativeEvent?.isComposing || event.keyCode === 229) return
        const { key, shiftKey } = event
        if (key === 'Tab') {
          const stops = [...panel.current.querySelectorAll('input:enabled,button:enabled')].filter(el => el.tabIndex >= 0)
          if (event.target !== (shiftKey ? stops[0] : stops.at(-1))) return
          event.preventDefault()
          const next = shiftKey ? stops.at(-1) : stops[0]
          next.focus()
          return
        }
        if (key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (editor) closeEditor()
          else if (query) {
            changeQuery('')
            input.current?.focus()
          } else onClose()
          return
        }
        if (editor || !rows.length || event.altKey || event.ctrlKey || event.metaKey) return
        if (key === 'ArrowDown' || key === 'ArrowUp') {
          const next = (index + (key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
          highlight(rows[next].id)
          input.current?.focus({ preventScroll: true })
        } else if (highlighted && key === 'Enter' && event.target === input.current) {
          select(highlighted.id, shiftKey)
        } else if (!creating && highlighted?.id && highlighted.id !== defaultWorkspaceId
          && (key === 'ContextMenu' || (shiftKey && key === 'F10'))) {
          editStyle(highlighted.id)
        } else return
        event.preventDefault()
        event.stopPropagation()
      }

      return h(React.Fragment, null,
        h('div', { className: 'ts-backdrop', onClick: onClose }),
        h('div', {
          className: 'ts-menu ts-workspaces',
          role: 'dialog', 'aria-modal': true, 'aria-label': editor ? t('workspace.style') : title,
          ref: panel, onKeyDown: keyDown,
        },
          editor ? h(WorkspaceStyleEditor, {
            key: editor.id, choice: editor, style: styleOf(editor.id), useWorkspaceAccess,
            onRename, onClose: closeEditor, t,
          }) : h(React.Fragment, null,
            creating && h('div', { className: 'ts-menu-title' }, title),
            h('div', { className: 'ts-ws-header', onFocus: focusControl },
              h('div', { className: 'ts-search' },
                h(SearchIcon),
                h('input', {
                  type: 'text', role: 'combobox', ref: input, className: 'ts-search-input', value: query,
                  'aria-label': t('workspace.search'), placeholder: t('workspace.search'),
                  'aria-controls': gridId, 'aria-expanded': true, 'aria-autocomplete': 'list', 'aria-haspopup': 'grid',
                  'aria-activedescendant': highlighted ? gridId + '-' + index : undefined,
                  autoComplete: 'off', spellCheck: false,
                  onChange: event => changeQuery(event.target.value),
                }),
                query && h('button', {
                  type: 'button', className: 'ts-search-clear', 'aria-label': t('search.clear'), title: t('search.clear'),
                  onClick: () => { changeQuery(''); input.current.focus() },
                }, h(ClearIcon)),
              ),
              !creating && h('button', {
                type: 'button', className: 'ts-button ts-ws-multi', 'aria-pressed': multi, title: t('workspace.multiHint'),
                onClick: () => {
                  if (multi) return onClose()
                  setMulti(true)
                  input.current.focus()
                },
              }, t(multi ? 'style.done' : 'workspace.multi')),
            ),
            h('div', {
              className: 'ts-ws-list', ref: list, id: gridId, role: 'grid', 'aria-label': title,
              'aria-multiselectable': creating ? undefined : true,
            }, rows.map((row, i) => h(WorkspaceOption, {
              key: row.id === null ? 'all' : 'ws-' + row.id,
              activity: workspaceActivity?.get(row.id),
              row, creating, selected: !creating && (row.id === null ? !activeIds.size : activeIds.has(row.id)),
              highlighted: row === highlighted, tabIndex: index === i ? 0 : -1, domId: gridId + '-' + i,
              locked: row.id === null || row.id === defaultWorkspaceId,
              identity: row.id ? styleOf(row.id) : ALL_STYLE, t, useWorkspaceAccess,
              onPointerMove: row === highlighted && highlightSource === 'pointer'
                ? undefined : () => highlight(row.id, 'pointer'),
              onPointerLeave: leaveRow,
              onFocus: event => highlight(row.id, event.target.matches(':focus-visible') ? 'keyboard' : 'pointer'),
              onSelect: event => select(row.id, event.shiftKey),
              onStyle: () => editStyle(row.id),
              onEdit: onEdit && (() => { onClose(); onEdit(row.id) }),
              onPin: () => { onPin(row.id); setCursor(row.id); input.current.focus({ preventScroll: true }) },
              onStart: () => onNewSession(row.id),
            }))),
            !rows.length && h('div', { className: 'ts-ws-empty', role: 'status' }, t('workspace.noMatch')),
            h('div', { className: 'ts-ws-footer', onFocus: focusControl },
              h('button', {
                type: 'button', className: 'ts-menu-item ts-ws-add', onClick: onAdd,
                title: t('workspace.add'), 'aria-label': t('workspace.add'),
              },
                h(PlusIcon), t(showSelection && reviewCount ? 'workspace.addShort' : 'workspace.add'),
                !showFilterSummary && h('span', { className: 'ts-ws-add-hint', 'aria-hidden': true },
                  h(NativeIcon, { name: 'folder-open-outline', size: 13 }), t('workspace.chooseFolder')),
              ),
              showFilterSummary && h('div', { className: 'ts-ws-footer-end' },
                showSelection && h('span', { role: 'status' },
                  t('workspace.selected', { count: activeIds.size })),
                reviewCount > 0 && h('span', { className: 'ts-ws-review', title: t('workspace.reviewScope') },
                  t('workspace.review') + ' ' + reviewCount),
                activeIds.size > 0 && h('button', {
                  type: 'button', className: 'ts-menu-item ts-ws-clear', title: t('workspace.clear'),
                  'aria-label': t('workspace.clear'), onClick: () => select(null),
                }, t('workspace.clearLabel')),
              ),
            ),
          ),
        ),
      )
    }

    function workspaceActivityLabels(activity, t) {
      if (!activity) return {}
      const label = (key, count) => count ? t(key) + ' ' + count : null
      const review = label('workspace.review', activity.review)
      const idle = label('status.idle', activity.idle)
      const running = label('workspace.running', activity.running)
      const empty = !review && !idle && !running ? t('workspace.noActivity') : null
      const summary = [
        review, idle, running, empty,
        t('shelf.snoozed') + ' ' + activity.snoozed,
        t('shelf.settled') + ' ' + activity.settled,
      ].filter(Boolean).join(' · ')
      return { review, idle, running, empty, summary }
    }

    function WorkspaceOption({ row, activity, creating, selected, highlighted, tabIndex, domId, locked, identity, t, useWorkspaceAccess,
      onPointerMove, onPointerLeave, onFocus, onSelect, onStyle, onEdit, onPin, onStart }) {
      const { id, name, paths, path, pinned, suffix } = row
      const mayRename = useWorkspaceAccess?.(id ?? '', locked || creating ? undefined : 'workspace/rename') ?? true
      const canEdit = !locked && !creating && onEdit && mayRename
      const action = (key, onClick, icon) => h('button', {
        type: 'button', className: 'ts-ws-action', tabIndex,
        title: t(key), 'aria-label': name + ' · ' + t(key), onClick,
      }, icon)
      const glyph = h(WorkspaceIcon, { identity, size: 15 })
      const extra = path !== paths[0]
      const { review, idle, running, empty, summary } = workspaceActivityLabels(activity, t)
      const hint = [name, summary, review && t('workspace.reviewHint'), idle && t('workspace.idleHint'),
        paths.length > 1 ? t('workspace.startPath', { path: paths[0] }) : paths[0],
        ...paths.slice(1), suffix && id].filter(Boolean).join('\n')
      return h('div', {
        role: 'row', id: domId, className: 'ts-ws-row',
        'aria-label': [name, path, suffix, summary].filter(Boolean).join(' · '),
        'aria-selected': creating ? undefined : selected, 'data-highlighted': highlighted,
        'data-all': id === null, 'data-pinned': !!pinned,
        onPointerMove, onPointerLeave, onFocus,
        onContextMenu: locked || creating ? undefined : event => {
          event.preventDefault()
          event.stopPropagation()
          onStyle()
        },
      },
        h('div', { role: 'gridcell', className: 'ts-ws-glyph' },
          locked || creating ? glyph : action('workspace.style', onStyle, glyph)),
        h('div', { role: 'gridcell', className: 'ts-ws-main' },
          h('button', {
            type: 'button', className: 'ts-ws-select', title: hint, tabIndex, onClick: onSelect,
          },
            h('span', { className: 'ts-ws-heading' },
              h('span', { className: 'ts-ws-title' }, name),
              suffix && h('span', { className: 'ts-ws-suffix', title: id }, suffix),
              paths.length > 1 && h('span', {
                className: 'ts-ws-count', 'data-extra': extra,
                title: [t('workspace.extra'), ...paths.slice(1)].join('\n'),
                'aria-label': extra ? t('workspace.extra') : t('workspace.folders', { count: paths.length }),
              }, extra ? t('workspace.extra') : '+' + (paths.length - 1)),
              selected && h('span', {
                className: 'ts-ws-check', title: t(id === null ? 'workspace.all' : 'workspace.checked'),
              }, h(CheckIcon))),
            activity && h('span', { className: 'ts-ws-activity' },
              review && h('span', { className: 'ts-ws-review' }, review),
              idle && h('span', { className: 'ts-ws-idle' }, idle),
              running && h('span', { className: 'ts-ws-running' }, running),
              empty && h('span', null, empty)),
            path && (row.showPath || creating || !activity) &&
              h('span', { className: 'ts-ws-path' }, h('bdi', { dir: 'ltr' }, path)),
          ),
        ),
        id !== null && h('div', { role: 'gridcell', className: 'ts-ws-actions' },
          creating
            ? pinned && h(PinIcon, { filled: true })
            : h(React.Fragment, null,
              canEdit && action('workspace.edit', onEdit, h(NativeIcon, { name: 'edit-outline', size: 14 })),
              h('button', {
                type: 'button', className: 'ts-ws-action', tabIndex,
                title: t('workspace.newSession', { name }), 'aria-label': t('workspace.newSession', { name }),
                onClick: onStart,
              }, h(PlusIcon)),
              // Keep the persistent pin under the pointer as other actions appear.
              action(pinned ? 'workspace.unpin' : 'workspace.pin', onPin, h(PinIcon, { filled: pinned })),
            ),
        ),
      )
    }

    function WorkspaceStyleEditor({ choice, style: original, useWorkspaceAccess, onRename, onClose, t }) {
      const { id, name } = choice
      const mayRename = useWorkspaceAccess?.(id, 'workspace/rename') ?? true
      const [draft, setDraft] = useState(null)
      const [preview, setStyle] = useState(null)
      const style = preview ?? original
      const title = (draft ?? name).trim()
      const [reset, setReset] = useState(false)
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState(false)
      const onPick = patch => {
        setStyle({ ...style, ...patch })
        setReset(false)
      }
      const save = async () => {
        if (saving || !title) return
        if (mayRename && onRename && draft !== null && title !== name) {
          setSaving(true)
          try {
            await onRename(id, title)
          } catch (error) {
            console.warn('thread-shelves: workspace rename failed', error)
            setSaving(false)
            setError(true)
            return
          }
        }
        if (reset || style.icon !== original.icon || style.color !== original.color) {
          setWorkspaceStyles(previous => {
            const next = { ...previous }
            if (reset) delete next[id]
            else next[id] = style
            return next
          })
        }
        onClose()
      }

      return h('fieldset', { className: 'ts-style-panel', disabled: saving },
        h('div', { className: 'ts-style-preview' },
          h(WorkspaceIcon, { identity: style, size: 18 }),
          h('input', {
            className: 'ts-style-name', value: draft ?? name, autoFocus: true,
            'aria-label': t('style.name'), readOnly: !mayRename || !onRename,
            spellCheck: false, maxLength: 64,
            onChange: event => { setDraft(event.target.value); setError(false) },
            onKeyDown: event => {
              if (event.key !== 'Enter' || event.nativeEvent?.isComposing || event.keyCode === 229) return
              event.preventDefault()
              void save()
            },
          }),
        ),
        error && h('div', { role: 'alert', className: 'ts-notice' }, t('error.rename')),
        h('div', { className: 'ts-style-label' }, t('style.icon')),
        h('div', { className: 'ts-style-icons' },
          WORKSPACE_ICONS.map((icon) => h('button', {
            key: icon,
            type: 'button',
            className: 'ts-style-icon' + (style.icon === icon ? ' ts-style-selected' : ''),
            'aria-pressed': style.icon === icon ? 'true' : 'false',
            title: icon,
            onClick: () => onPick({ icon }),
          }, h(NativeIcon, { name: icon, color: colorHexOf(style.color), size: 15 }))),
        ),
        h('div', { className: 'ts-style-label' }, t('style.color')),
        h('div', { className: 'ts-style-colors' },
          h('button', {
            key: FOREGROUND_COLOR,
            type: 'button',
            className: 'ts-style-color ts-style-color-default'
              + (style.color === FOREGROUND_COLOR ? ' ts-style-selected' : ''),
            'aria-pressed': style.color === FOREGROUND_COLOR ? 'true' : 'false',
            title: t('style.foreground'),
            onClick: () => onPick({ color: FOREGROUND_COLOR }),
          }),
          PALETTE.map((color) => h('button', {
            key: color.id,
            type: 'button',
            className: 'ts-style-color' + (style.color === color.id ? ' ts-style-selected' : ''),
            style: { background: color.hex },
            'aria-pressed': style.color === color.id ? 'true' : 'false',
            title: color.id,
            onClick: () => onPick({ color: color.id }),
          })),
        ),
        h('div', { className: 'ts-style-actions' },
          h('button', {
            type: 'button', className: 'ts-button',
            onClick: () => { setStyle(defaultWorkspaceStyle(id)); setReset(true) },
          }, t('style.reset')),
          h('button', { type: 'button', className: 'ts-button', onClick: onClose }, t('style.cancel')),
          h('button', {
            type: 'button', className: 'ts-button ts-button-primary', disabled: !title, onClick: save,
          }, t('style.save')),
        ),
      )
    }

    /* ---- plugin body --------------------------------------------------- */

    return {
      inject: ['slots', 'locale', 'sessions', 'workspaces', 'uiWorkspace', 'uiSession', 'uiSession.sessionStatus'],
      // Unit-test seams only; the ModuleLoader ignores unknown exports.
      __test: { loadThreads, transitionThread, reconcileThreads, resolveThreadShelf, sessionMenuTarget },
      apply(ctx) {
        clientCtx = ctx
        ctx.provide('threadShelves', { useCatalog, useWorkspaceList, useWorkspaceNavigation, WorkspaceIcon, registerSessionMeta })
        ctx.effect(() => {
          const onStorage = event => {
            if (event.key !== WORKSPACE_STYLE_KEY && event.key !== null) return
            currentStyles = undefined
            for (const listener of styleListeners) listener()
          }
          window.addEventListener('storage', onStorage)
          return () => window.removeEventListener('storage', onStorage)
        }, 'thread-shelves: workspace styles across windows')
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'thread-shelves: dictionaries')
        // A Windows rail toggle unmounts the wide tree. Keep the stylesheet
        // stable so that measuring the queues doesn't invalidate the whole page.
        ctx.effect(() => {
          const style = document.createElement('style')
          style.textContent = CSS
          document.head.appendChild(style)
          return () => style.remove()
        }, 'thread-shelves: styles')

        ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({
          name: 'sidebar.workspaces',
          priority: -1000,
          locale: NS,
          // A main page may claim this whole column while it is active:
          //   ctx.slots.register({ name: 'threadShelves.sidebar', key: 'my-page' }, Component)
          // The key is the page's `main` key. While such a page is active the
          // shelves stand down and the page renders in their place; a component
          // that returns null is a valid "hide the list" claim.
          children: {
            'threadShelves.sidebar': { kind: 'keyed', scope: 'root' },
            [META_SLOT]: { kind: 'list', scope: 'root', inline: true },
          },
          inject: () => ({
            readingStore: ctx.get('uiSession.sessionStatus')?.reading?.state,
            environmentStore: ctx.workspaces?.environments,
            editWorkspace: typeof ctx.uiWorkspace?.editProject === 'function'
              ? id => ctx.uiWorkspace.editProject(id) : undefined,
            open: (sessionId) => {
              const workspace = ctx.get('uiWorkspace')
              if (workspace !== undefined) workspace.openSession(sessionId)
            },
            pin: async (sessionId) => {
              const workspace = ctx.get('uiWorkspace')
              if (workspace !== undefined) await workspace.pinSession(sessionId)
            },
            unpin: async (sessionId) => {
              const workspace = ctx.get('uiWorkspace')
              if (workspace !== undefined) await workspace.unpinSession(sessionId)
            },
            archive: async (sessionId, stopActivity) => {
              const workspace = ctx.get('uiWorkspace')
              if (workspace !== undefined) {
                await workspace.archiveSession(sessionId, stopActivity === true ? { stopActivity: true } : undefined)
                return
              }
              // Fallback when the navigation service is absent: the raw controller.
              const service = ctx.get('workspaces')
              if (service !== undefined) {
                await service.archiveSession(sessionId, stopActivity === true ? { stopActivity: true } : undefined)
              }
            },
            startSession: (workspaceId) => {
              const workspace = ctx.get('uiWorkspace')
              if (workspace !== undefined) workspace.startSession(workspaceId)
            },
            createWorkspace: async () => {
              const ui = ctx.get('uiWorkspace')
              const service = ctx.get('workspaces')
              if (ui === undefined || service === undefined) throw new Error('workspace services are unavailable')
              const picked = await ui.pickDirectory()
              if (picked === null || picked === undefined) return null
              return service.create({ path: picked })
            },
            renameWorkspace: async (workspaceId, title) => {
              const service = ctx.get('workspaces')
              if (service === undefined || typeof service.rename !== 'function') {
                throw new Error('workspace rename is unavailable')
              }
              return service.rename(workspaceId, title)
            },
            searchSessions: async (query, signal) => {
              const sessions = ctx.get('sessions')
              if (sessions === undefined) return { items: [], hasMore: false }
              const result = await sessions.search(query, signal)
              if (!result.ok) throw new Error('session search failed: ' + result.error.code)
              return result.value
            },
            defaultWorkspace: lookupDefaultWorkspace,
          }),
        }, ThreadShelves))

      },
    }
  },
})
