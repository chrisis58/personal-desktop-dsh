/**
 * The desktop Files page owns navigation and layout. dsh-better-sidebar
 * provides the file routes, icons and registered CodeMirror / Markdown viewers.
 */
window.__ModuleLoader__.load({
  id: '@local/file-browser',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'fileBrowser'
    /** Main-panel key and the id used across all three contracts. */
    const PANEL_ID = 'file-browser'
    const TAB_MENU = 'fileBrowser.tab'
    const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'svg'])

    const LOCALE = {
      zh: {
        'meta.title': '文件浏览',
        'meta.description': '在工作区文件树旁打开多个标签页，使用 dsh-better-sidebar 高亮编辑代码、预览和即时编辑 Markdown。',
        'panel.title': '文件',
        'tabs.close': '关闭标签页',
        'tabs.others': '关闭其他标签页',
        'tabs.left': '关闭左侧标签页',
        'tabs.right': '关闭右侧标签页',
        'tabs.all': '关闭全部标签页',
        'tabs.kept': '已保留未保存或正在保存的标签页。',
        'rail.label': '文件',
        'tree.loading': '正在读取工作区…',
        'tree.empty': '这个目录是空的',
        'tree.error': '无法读取目录',
        'tree.retry': '重试',
        'tree.missing': '需要安装并启用 dsh-better-sidebar 才能读取文件。',
        'tree.noSession': '先打开一个会话，文件树会显示它的工作区。',
        'tree.workspace': '切换工作区',
        'tree.defaultWorkspace': '默认工作区',
        'content.idle': '从左侧文件树里选择一个文件。',
        'content.loading': '正在读取文件…',
        'content.error': '无法读取文件',
        'content.binary': '二进制文件',
        'content.tooLarge': '文件过大，无法在这里预览',
        'content.reload': '重新读取',
        'content.preview': '预览',
        'content.source': '编辑源码',
        'content.live': '即时编辑',
        'content.search': '查找',
        'content.close': '关闭',
        'content.keep': '继续编辑',
        'content.closeUnsaved': '不保存并关闭',
        'content.reloadUnsaved': '不保存并重读',
        'content.confirm': '修改尚未保存。继续后，编辑器可能会提示恢复草稿。',
        'content.unavailable': '无法加载编辑器，请检查 dsh-better-sidebar 的文件查看器设置。',
        'content.sidebar': '在侧栏打开',
        'content.save': '保存',
        'content.saving': '保存中…',
        'content.saved': '已保存',
        'content.saveFailed': '保存失败',
        'content.dirty': '未保存的修改',
        'content.size': '大小',
      },
      en: {
        'meta.title': 'File browser',
        'meta.description': 'Browse workspaces and edit code or Markdown in tabs using dsh-better-sidebar.',
        'panel.title': 'Files',
        'tabs.close': 'Close tab',
        'tabs.others': 'Close other tabs',
        'tabs.left': 'Close tabs to the left',
        'tabs.right': 'Close tabs to the right',
        'tabs.all': 'Close all tabs',
        'tabs.kept': 'Tabs with unsaved changes or saves in progress were kept open.',
        'rail.label': 'Files',
        'tree.loading': 'Reading the workspace…',
        'tree.empty': 'This folder is empty',
        'tree.error': 'Cannot read the folder',
        'tree.retry': 'Retry',
        'tree.missing': 'Install and enable dsh-better-sidebar to read files.',
        'tree.noSession': 'Open a conversation first; the tree shows its working folder.',
        'tree.workspace': 'Switch workspace',
        'tree.defaultWorkspace': 'Default workspace',
        'content.idle': 'Pick a file in the tree on the left.',
        'content.loading': 'Reading the file…',
        'content.error': 'Cannot read the file',
        'content.binary': 'Binary file',
        'content.tooLarge': 'File too large to preview here',
        'content.reload': 'Read again',
        'content.preview': 'Preview',
        'content.source': 'Edit source',
        'content.live': 'Live',
        'content.search': 'Find',
        'content.close': 'Close',
        'content.keep': 'Keep editing',
        'content.closeUnsaved': 'Close without saving',
        'content.reloadUnsaved': 'Reload without saving',
        'content.confirm': 'Unsaved changes. The editor may offer to restore your draft later.',
        'content.unavailable': 'Editor unavailable. Check the file viewers in dsh-better-sidebar.',
        'content.sidebar': 'Open in sidebar',
        'content.save': 'Save',
        'content.saving': 'Saving…',
        'content.saved': 'Saved',
        'content.saveFailed': 'Save failed',
        'content.dirty': 'Unsaved changes',
        'content.size': 'Size',
      },
    }

    /* ---- browsed root ------------------------------------------------ */
    // Remember the picker choice across reloads, falling back to the default workspace.
    const ROOT_KEY = 'dsh.file-browser.workspace.v1'
    const readRootPath = () => {
      try {
        const raw = window.localStorage.getItem(ROOT_KEY)
        return raw === null || raw === '' ? null : raw
      } catch {
        return null
      }
    }
    const writeRootPath = (path) => {
      try {
        if (path === null) window.localStorage.removeItem(ROOT_KEY)
        else window.localStorage.setItem(ROOT_KEY, path)
      } catch {
        // Private mode or a full quota: the choice simply does not persist.
      }
    }
    const rootChoice = { path: readRootPath(), listeners: new Set() }
    const setRootPath = (path) => {
      if (rootChoice.path === path) return
      rootChoice.path = path
      writeRootPath(path)
      for (const listener of [...rootChoice.listeners]) listener()
    }
    // Keep file identities separate even if two workspaces return the same path.
    // Documents and undo histories live in the community viewer, never here.
    const createTabs = () => {
      const listeners = new Set()
      let tabs = []
      let nextId = 1
      const publish = next => {
        tabs = next
        for (const listener of listeners) listener()
      }
      const activate = tab => {
        if (tab.active) return
        publish(tabs.map(item => item.group === tab.group
          ? { ...item, active: item.id === tab.id } : item))
      }
      const open = (scope, path) => {
        const group = JSON.stringify(scope)
        const existing = tabs.find(item => item.group === group && item.path === path)
        if (existing) return activate(existing)
        const tab = { id: nextId++, group, scope, path, revision: 0, active: true, status: null }
        publish([...tabs.map(item => item.group === group ? { ...item, active: false } : item), tab])
      }
      const replace = (tab, patch) => publish(tabs.map(item => item === tab ? { ...item, ...patch } : item))
      // Callbacks from the viewer can outlive the request that created them.
      const current = source => tabs.find(item => item.id === source.id && item.revision === source.revision)
      const remove = (tab, closing) => {
        const remaining = tabs.filter(item => !closing.has(item))
        const active = tabs.find(item => item.group === tab.group && item.active)
        if (!closing.has(active)) return publish(remaining)
        const canSelect = item => item.group === tab.group && !closing.has(item)
        const next = !closing.has(tab) ? tab
          : tabs.slice(tabs.indexOf(active) + 1).find(canSelect) ?? remaining.findLast(canSelect)
        publish(remaining.map(item => item === next ? { ...item, active: true } : item))
      }
      const change = (source, action, confirmed = false) => {
        const tab = current(source)
        if (!tab || tab.status?.saveState === 'saving') return
        if (action === 'keep') return replace(tab, { pending: null })
        if (tab.status?.dirty && !confirmed) {
          publish(tabs.map(item => item === tab ? { ...item, pending: action, active: true }
            : item.group === tab.group ? { ...item, active: false } : item))
          return
        }
        if (action === 'reload') {
          replace(tab, { revision: tab.revision + 1, status: null, pending: null })
        } else if (action === 'close') {
          remove(tab, new Set([tab]))
        }
      }
      // Capture the right-clicked tab and its neighbours, independently of
      // selection. Recheck each document's identity and save state on execution.
      const menu = (id, text, notify) => {
        const tab = tabs.find(item => item.id === id)
        if (!tab) return []
        const siblings = tabs.filter(item => item.group === tab.group)
        const index = siblings.indexOf(tab)
        const batch = (key, targets) => ({
          id: key, label: text('tabs.' + key), disabled: !targets.length,
          separatorBefore: key === 'others' || key === 'all',
          run() {
            const anchor = current(tab)
            if (!anchor) return
            const captured = new Set(targets.map(item => item.id))
            const candidates = tabs.filter(item => captured.has(item.id))
            const closing = new Set(candidates.filter(item =>
              !item.status?.dirty && item.status?.saveState !== 'saving'))
            if (closing.size) remove(anchor, closing)
            if (closing.size < candidates.length) notify(text('tabs.kept'))
          },
        })
        return [
          { id: 'close', label: text('tabs.close'), disabled: tab.status?.saveState === 'saving',
            run: () => change(tab, 'close') },
          batch('others', siblings.filter(item => item !== tab)),
          batch('left', siblings.slice(0, index)),
          batch('right', siblings.slice(index + 1)),
          batch('all', siblings),
        ]
      }
      const report = (source, status) => {
        const tab = current(source)
        if (!tab) return
        // The Markdown preview falls back to its loaded content after a save.
        // Reload on this edge only. Remounting the source editor loses undo.
        if (status.modes && status.mode === 'preview' && !status.dirty &&
            status.saveState === 'saved' && tab.status?.saveState !== 'saved') {
          replace(tab, { revision: tab.revision + 1, status: null, pending: null })
          return
        }
        replace(tab, { status, pending: status.dirty ? tab.pending : null })
      }
      // When the shell removes the whole page the viewer owns draft recovery.
      // Drop stale toolbar locks and invalidate any late callbacks on remount.
      const detach = () => {
        publish(tabs.map(tab => ({ ...tab, revision: tab.revision + 1, status: null, pending: null })))
      }
      return {
        open, change, activate, report, detach, menu,
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        snapshot: () => tabs,
      }
    }

    // Only mount the bundled text viewers. In particular HTML files stay source
    // code, and an unrelated installed viewer never receives our store adapter.
    const textViewer = (service, path) => {
      if (!service?.getFileViewers || !service.subscribeState || !service.getSnapshot) return null
      const available = service.getFileViewers()
      const ids = /\.(md|mdx|markdown)$/i.test(path) ? ['markdown', 'code'] : ['code']
      for (const id of ids) {
        if (service.isViewerEnabled?.(id) === false) continue
        const viewer = available.find(item => item.id === id && item.fetchStrategy === 'fsRead')
        if (typeof viewer?.component === 'function') return viewer
      }
      return null
    }

    // In 0.36 the host toolbar path only reads these SidebarStore selectors.
    const viewerStore = service => ({
      subscribe: listener => service.subscribeState(listener),
      getSnapshot: () => service.getSnapshot(),
      getPrefs: () => service.getSnapshot().prefs,
    })

    const CSS = String.raw`
/* ------------------------------------------------------------------ *
 * The tree, rendered in the session column.
 * ------------------------------------------------------------------ */
[data-file-browser] {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  font-size: 13px;
}

[data-file-browser] [data-fb-head] {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  min-height: 26px;
  box-sizing: border-box;
}


/* Workspace picker: a compact IDE-style control — the current root on the
   trigger, a small menu under it with a check on the selected row. */
[data-file-browser] [data-fb-workspace-picker] {
  position: relative;
  flex: 1;
  min-width: 0;
}

[data-file-browser] [data-fb-workspace-trigger] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  height: 24px;
  margin: 0;
  padding: 0 5px 0 8px;
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 22px;
  cursor: pointer;
}

[data-file-browser] [data-fb-workspace-trigger]:hover,
[data-file-browser] [data-fb-workspace-trigger][aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

[data-file-browser] [data-fb-workspace-trigger]:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

[data-file-browser] [data-fb-workspace-name] {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

[data-file-browser] [data-fb-workspace-caret] {
  display: inline-flex;
  align-items: center;
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  transition: transform 120ms var(--ds-ease-in-out);
}

[data-file-browser] [data-fb-workspace-trigger][aria-expanded='true'] [data-fb-workspace-caret] {
  transform: rotate(180deg);
}

[data-file-browser] [data-fb-workspace-menu] {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  max-height: 320px;
  overflow: auto;
  margin: 0;
  padding: 4px;
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}

[data-file-browser] [data-fb-workspace-menu] button {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 26px;
  margin: 0;
  padding: 0 8px 0 6px;
  box-sizing: border-box;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  text-align: start;
  cursor: pointer;
}

[data-file-browser] [data-fb-workspace-menu] button:hover,
[data-file-browser] [data-fb-workspace-menu] button[data-current] {
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-file-browser] [data-fb-workspace-check] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 12px;
  height: 12px;
  color: var(--dsw-alias-state-business-primary, #4f8cff);
}

[data-file-browser] [data-fb-workspace-option-label] {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-file-browser] [data-fb-list] {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 2px 0 8px;
}

[data-file-browser] [data-fb-row] {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 26px;
  margin: 0;
  padding: 0 8px 0 0;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: start;
  cursor: pointer;
  box-sizing: border-box;
}

[data-file-browser] [data-fb-row]:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-file-browser] [data-fb-row][data-selected] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

[data-file-browser] [data-fb-row]:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

[data-file-browser] [data-fb-caret],
[data-file-browser] [data-fb-icon] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
}

[data-file-browser] [data-fb-caret] {
  color: var(--dsw-alias-label-tertiary);
  transition: transform 120ms var(--ds-ease-in-out);
}

[data-file-browser] [data-fb-row][data-open] [data-fb-caret] {
  transform: rotate(90deg);
}

[data-file-browser] [data-fb-name] {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

[data-file-browser] [data-fb-note] {
  padding: 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

[data-file-browser] [data-fb-note] button {
  margin-top: 6px;
  height: 24px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

/* ------------------------------------------------------------------ *
 * The preview, rendered as the main panel.
 * ------------------------------------------------------------------ */
[data-file-browser-main] {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}
[data-file-browser-main] [data-fb-tabs] {
  display: flex;
  flex: none;
  padding: 5px 7px 0;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: thin;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, var(--dsw-alias-bg-base));
}
[data-file-browser-main] [data-fb-tab] {
  position: relative;
  display: flex;
  align-items: center;
  flex: none;
  border-radius: 10px 10px 0 0;
  color: var(--dsw-alias-label-secondary);
}
[data-file-browser-main] [data-fb-tab]:not([data-current]):hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
[data-file-browser-main] [data-fb-tab]:not([data-current], :hover) + [data-fb-tab]:not([data-current], :hover)::before {
  content: '';
  position: absolute;
  left: -1px;
  height: 16px;
  border-left: 1px solid var(--dsw-alias-border-l3);
}
[data-file-browser-main] [data-fb-tab][data-current] {
  z-index: 1;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}
/* The selected tab flows into the document toolbar at both lower corners. */
[data-file-browser-main] [data-fb-tab][data-current]::before,
[data-file-browser-main] [data-fb-tab][data-current]::after {
  content: '';
  position: absolute;
  bottom: 0;
  width: 7px;
  height: 7px;
  pointer-events: none;
}
[data-file-browser-main] [data-fb-tab][data-current]::before {
  right: 100%;
  background: radial-gradient(circle at top left, transparent 6px, var(--dsw-alias-bg-base) 7px);
}
[data-file-browser-main] [data-fb-tab][data-current]::after {
  left: 100%;
  background: radial-gradient(circle at top right, transparent 6px, var(--dsw-alias-bg-base) 7px);
}
[data-file-browser-main] [data-fb-action] {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 7px;
  height: 26px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  color: inherit;
  background: transparent;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
}
[data-file-browser-main] [data-fb-action]:not([data-fb-name]):enabled:hover,
[data-file-browser-main] [data-fb-action][aria-pressed="true"] {
  background: var(--dsw-alias-interactive-bg-hover);
}
[data-file-browser-main] [data-fb-action]:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: -2px;
}
[data-file-browser-main] [data-fb-action]:disabled {
  cursor: default;
  opacity: .5;
}
[data-file-browser-main] [data-fb-tools] {
  display: inline-flex;
  gap: 2px;
}
[data-file-browser-main] [data-fb-tools] [data-fb-action] {
  width: 26px;
  padding: 0;
}
[data-file-browser-main] [data-fb-tab] [data-fb-name] {
  height: 34px;
  padding: 0 34px 0 11px;
  border-radius: inherit;
}
[data-file-browser-main] [data-fb-tab] [data-fb-close] {
  position: absolute;
  right: 6px;
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 50%;
  gap: 0;
}
[data-file-browser-main] [data-fb-tab] [data-fb-name] span {
  max-width: 200px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
[data-file-browser-main] [data-fb-bar] {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  flex: none;
  gap: 4px;
  padding: 5px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  font-size: 12px;
}
[data-file-browser-main] [data-fb-path] {
  flex: 1 1 120px;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--dsw-alias-label-secondary);
}
[data-file-browser-main] [data-fb-action][data-fb-primary],
[data-file-browser-main] [data-fb-action][aria-pressed="true"] {
  color: var(--dsw-alias-state-business-primary);
}
[data-file-browser-main] [data-fb-warning] {
  flex: 1 1 200px;
  overflow-wrap: anywhere;
}
[data-file-browser-main] [data-fb-dirty]:not(:hover):not(:focus-visible) {
  font-size: 0;
}
[data-file-browser-main] [data-fb-dirty]:not(:hover):not(:focus-visible)::before {
  content: '●';
  font-size: 10px;
}
[data-file-browser-main] [data-fb-action][data-fb-error],
[data-file-browser-main] [data-fb-error] {
  color: var(--dsw-alias-state-error-primary);
}
[data-file-browser-main] [data-fb-pane] {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
[data-file-browser-main] [data-fb-pane][hidden] { display: none; }
[data-file-browser-main] [data-fb-note] {
  padding: 16px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  overflow-wrap: anywhere;
}
[data-file-browser-main] > [data-fb-note] {
  margin-block: auto;
  text-align: center;
}
[data-file-browser-main] [data-fb-image] {
  max-width: 100%;
  min-height: 0;
  margin: auto;
  object-fit: contain;
}
`

    /* ---- plugin body --------------------------------------------------- */
    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'workspaces', 'contextMenus'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, LOCALE), 'file-browser: dictionary')

        ctx.effect(() => {
          for (const stale of document.querySelectorAll('style[data-file-browser]')) stale.remove()
          const style = document.createElement('style')
          style.setAttribute('data-file-browser', '')
          style.textContent = CSS
          document.head.append(style)
          return () => { style.remove() }
        }, 'file-browser: styles')

        // Bound labels for a component the rail renders without a locale seat.
        const t0 = ctx.locale.bind(NS)
        const textIn = (translate, key) => (typeof translate === 'function' ? translate(key) : t0(key))
        /** Turn a transport failure into something a person can act on. */
        const describeError = (error, translate) => {
          const raw = error !== null && error !== undefined && error.message !== undefined ? String(error.message) : String(error)
          if (raw === 'no-session') return translate('tree.noSession')
          if (raw === 'missing-service') return translate('tree.missing')
          return raw
        }


        const serviceOf = () => ctx.get('betterSidebar')
        const routeUrl = (route) => {
          const service = serviceOf()
          if (service === undefined) return null
          const url = service.hostRouteUrl(route)
          return typeof url === 'string' ? url : url.href
        }
        // The session scope comes from DSH's own session list, not only from
        // dsh-better-sidebar's snapshot: the side card reports no session while
        // it is closed, which is exactly when this page is used. The chain is
        // the session the main view retains, then the one better-sidebar's card
        // was showing, then the most recently updated conversation.
        const sessionsOf = () => ctx.get('sessions')
        const scopeOfRow = (id, row) => (typeof row.cwd === 'string' && row.cwd !== ''
          ? { sessionId: id, cwd: row.cwd }
          : { sessionId: id })
        const currentScope = () => {
          const sessions = sessionsOf()
          if (sessions === undefined || sessions.list === undefined) return null
          const snapshot = sessions.list.getSnapshot()
          if (snapshot === null || typeof snapshot !== 'object') return null
          const rows = snapshot.byId
          if (rows === null || typeof rows !== 'object') return null
          let fallback = null
          for (const id of Object.keys(rows)) {
            const row = rows[id]
            if (row === null || typeof row !== 'object') continue
            // The session the main view is showing is the current one.
            if (row.retainedBy !== undefined && (row.retainedBy.mainView ?? 0) > 0) return scopeOfRow(id, row)
            if (row.origin === 'subagent') continue
            const updatedAt = typeof row.updatedAt === 'number' ? row.updatedAt : 0
            if (fallback === null || updatedAt > fallback.updatedAt) fallback = { id, row, updatedAt }
          }
          const service = serviceOf()
          const snapshotId = service === undefined ? undefined : service.getSnapshot().sessionId
          if (typeof snapshotId === 'string' && rows[snapshotId] !== undefined) return scopeOfRow(snapshotId, rows[snapshotId])
          return fallback === null ? null : scopeOfRow(fallback.id, fallback.row)
        }
        /** The same scope, but rooted at the workspace the page is browsing. */
        const browsingScope = () => {
          const scope = currentScope()
          if (scope === null) return null
          const root = pickRoot()
          return root === null ? scope : { sessionId: scope.sessionId, cwd: root }
        }
        /**
         * The workspaces this profile knows about, as browsable roots. Field
         * names are read defensively: the workspace summary is a host shape this
         * page does not own. A workspace with no title of its own is the
         * profile's default one, named the way the shell names it.
         */
        const workspacesOf = () => {
          const service = ctx.get('workspaces')
          const store = service === undefined ? undefined : service.list
          const snapshot = store === undefined || typeof store.getSnapshot !== 'function' ? undefined : store.getSnapshot()
          const items = snapshot === undefined || !Array.isArray(snapshot.items) ? [] : snapshot.items
          const list = []
          for (const item of items) {
            if (item === null || typeof item !== 'object') continue
            const path = typeof item.cwd === 'string' && item.cwd !== '' ? item.cwd
              : typeof item.directory === 'string' && item.directory !== '' ? item.directory
              : typeof item.path === 'string' && item.path !== '' ? item.path
              : null
            if (path === null) continue
            const title = typeof item.title === 'string' ? item.title.trim() : ''
            const named = title !== '' ? title
              : typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim()
              : null
            list.push({ path, label: named === null ? t0('tree.defaultWorkspace') : named, isDefault: named === null })
          }
          return list
        }
        /** The profile's default workspace, else the first one listed. */
        const defaultRootPath = list => {
          const flagged = list.find((item) => item.isDefault)
          if (flagged !== undefined) return flagged.path
          return list.length === 0 ? null : list[0].path
        }
        /**
         * The root this page browses: the remembered choice while it still names
         * a listed workspace, else the default workspace, else nothing (the
         * session's own folder).
         */
        const pickRoot = (list = workspacesOf()) => {
          if (list.length === 0) return null
          if (rootChoice.path !== null && list.some((item) => item.path === rootChoice.path)) return rootChoice.path
          return defaultRootPath(list)
        }
        const post = async (method, body, signal) => {
          const url = routeUrl('sidebar/api/' + method)
          if (url === null) throw new Error('missing-service')
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body), signal,
          })
          const parsed = await response.json().catch(() => null)
          if (!response.ok || parsed === null || parsed.ok !== true || parsed.value === undefined) {
            const message = parsed !== null && parsed.error !== undefined && typeof parsed.error.message === 'string'
              ? parsed.error.message
              : 'HTTP ' + response.status
            throw new Error(message)
          }
          return parsed.value
        }
        const mediaUrlOf = (scope, path) => {
          const base = routeUrl('sidebar/file')
          if (scope === null || base === null) return null
          const params = new URLSearchParams({ sessionId: scope.sessionId, path })
          if (scope.cwd !== undefined) params.set('cwd', scope.cwd)
          return base + (base.indexOf('?') === -1 ? '?' : '&') + params.toString()
        }
        const iconFor = (entry, open) => {
          const service = serviceOf()
          if (service === undefined) return null
          try {
            return entry.isDir
              ? service.folderIcon(entry.path, open, 16)
              : service.fileIcon(entry.path, 16)
          } catch {
            return null
          }
        }
        const extensionOf = (path) => {
          const base = baseName(path)
          const dot = base.lastIndexOf('.')
          return dot <= 0 ? '' : base.slice(dot + 1).toLowerCase()
        }

        /* ---- tree -------------------------------------------------------- */
        /** Down chevron for the workspace picker's trigger. */
        const ChevronGlyph = () => h('svg', {
          width: 10, height: 10, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
        }, h('path', {
          d: 'M4 6.4 8 10.4 12 6.4', stroke: 'currentColor', strokeWidth: 1.6,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        }))

        /** Check mark marking the selected workspace row. */
        const CheckGlyph = () => h('svg', {
          width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
        }, h('path', {
          d: 'M3.4 8.4 6.4 11.4 12.6 4.6', stroke: 'currentColor', strokeWidth: 1.7,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
        const CaretGlyph = () => h('svg', {
          width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
        }, h('path', {
          d: 'M6 3.6 10.6 8 6 12.4', stroke: 'currentColor', strokeWidth: 1.5,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        }))

        const tabs = createTabs()
        ctx.effect(() => ctx.contextMenus.register({
          id: 'fileBrowser.closeTabs', target: TAB_MENU, order: 0,
          resolve: ({ id }) => tabs.menu(id, t0, message => ctx.contextMenus.notify(message)),
        }), 'file-browser: tab menu')
        // Both slots observe the same session, workspace list and picker. Keep
        // the scope object stable across unrelated session updates.
        const subscribeScope = listener => {
          const stores = [sessionsOf()?.list, ctx.get('workspaces')?.list]
          const disposers = stores.map(store => store?.subscribe?.(listener))
          rootChoice.listeners.add(listener)
          return () => {
            rootChoice.listeners.delete(listener)
            for (const dispose of disposers) dispose?.()
          }
        }
        const scopeSnapshot = () => JSON.stringify(browsingScope())
        const useScope = () => {
          const key = React.useSyncExternalStore(subscribeScope, scopeSnapshot)
          return React.useMemo(() => JSON.parse(key), [key])
        }
        const FileTree = ({ t }) => {
          const scope = useScope()
          const group = JSON.stringify(scope)
          const selected = React.useSyncExternalStore(tabs.subscribe,
            () => tabs.snapshot().find(tab => tab.group === group && tab.active)?.path ?? null)
          return h(WorkspaceTree, { key: group, t, scope, selected })
        }
        const WorkspaceTree = ({ t, scope, selected }) => {
          const text = (key) => textIn(t, key)
          const [root, setRoot] = useState(null)
          const [levels, setLevels] = useState({})
          const [open, setOpen] = useState({})
          const [status, setStatus] = useState({ phase: 'loading', message: '' })
          const workspaceStore = ctx.get('workspaces')?.list
          const [, refreshMenu] = useState(0)
          useEffect(() => workspaceStore?.subscribe?.(() => refreshMenu(n => n + 1)), [workspaceStore])
          const workspaces = workspacesOf()
          const chosen = pickRoot(workspaces)
          const [menuOpen, setMenuOpen] = useState(false)
          const pickerRef = useRef(null)

          // The picker closes on an outside press or Escape, like the shell's menus.
          useEffect(() => {
            if (!menuOpen) return undefined
            const onPointerDown = (event) => {
              const node = pickerRef.current
              if (node !== null && !node.contains(event.target)) setMenuOpen(false)
            }
            const onKeyDown = (event) => { if (event.key === 'Escape') setMenuOpen(false) }
            document.addEventListener('pointerdown', onPointerDown, true)
            document.addEventListener('keydown', onKeyDown, true)
            return () => {
              document.removeEventListener('pointerdown', onPointerDown, true)
              document.removeEventListener('keydown', onKeyDown, true)
            }
          }, [menuOpen])

          const loadLevel = useCallback(async (path) => {
            if (!scope) throw new Error('no-session')
            const result = await post('fs.trees', { ...scope, paths: [path] })
            const level = result.levels.find(entry => entry.path === path) ?? result.levels[0]
            if (!level) throw new Error('no-level')
            if (level.error !== undefined) throw new Error(level.error)
            return level.entries
          }, [scope])

          const request = useRef(0)
          const loadRoot = useCallback(async () => {
            const id = ++request.current
            setStatus({ phase: 'loading' })
            try {
              if (!scope) throw new Error('no-session')
              let path = scope.cwd
              if (!path) {
                const info = await post('session.cwd', scope)
                path = info.cwd || info.root
              }
              const entries = await loadLevel(path)
              if (id !== request.current) return
              setRoot(path)
              setOpen({})
              setLevels({ [path]: entries })
              setStatus({ phase: 'ready' })
            } catch (error) {
              if (id === request.current) setStatus({ phase: 'error', message: describeError(error, text) })
            }
          }, [scope, loadLevel])

          useEffect(() => {
            loadRoot()
            return () => { request.current++ }
          }, [loadRoot])

          const toggleDir = async (entry) => {
            if (open[entry.path] === true) {
              setOpen((current) => ({ ...current, [entry.path]: false }))
              return
            }
            if (levels[entry.path] === undefined) {
              try {
                const entries = await loadLevel(entry.path)
                setLevels((current) => ({ ...current, [entry.path]: entries }))
              } catch (error) {
                setStatus({ phase: 'error', message: describeError(error, text) })
                return
              }
            }
            setOpen((current) => ({ ...current, [entry.path]: true }))
          }

          const rows = []
          const walk = (path, depth) => {
            const entries = levels[path]
            if (entries === undefined) return
            if (entries.length === 0 && depth === 0) {
              rows.push(h('div', { key: path + ':empty', 'data-fb-note': '' }, text('tree.empty')))
            }
            for (const entry of entries) {
              const isOpen = open[entry.path] === true
              const isSelected = selected === entry.path
              rows.push(h('button', {
                key: entry.path,
                type: 'button',
                'data-fb-row': '',
                'data-open': isOpen ? '' : undefined,
                'data-selected': isSelected ? '' : undefined,
                'aria-expanded': entry.isDir ? (isOpen ? 'true' : 'false') : undefined,
                title: entry.path,
                style: { paddingLeft: String(8 + depth * 12) + 'px' },
                onClick: () => {
                  if (entry.isDir) toggleDir(entry)
                  else tabs.open(scope, entry.path)
                },
              },
              h('span', { 'data-fb-caret': '', 'aria-hidden': 'true' }, entry.isDir ? h(CaretGlyph) : null),
              h('span', { 'data-fb-icon': '', 'aria-hidden': 'true' }, iconFor(entry, isOpen)),
              h('span', { 'data-fb-name': '' }, entry.name)))
              if (entry.isDir && isOpen) walk(entry.path, depth + 1)
            }
          }
          if (root !== null) walk(root, 0)

          const currentLabel = chosen === null
            ? text('tree.defaultWorkspace')
            : (workspaces.find((item) => item.path === chosen)?.label ?? chosen)

          return h('div', { 'data-file-browser': '' },
            // The header is the workspace picker and nothing else: the browsed
            // path is long and noisy, the workspace name is what identifies it.
            workspaces.length === 0 ? null : h('div', { 'data-fb-head': '' },
              h('div', { 'data-fb-workspace-picker': '', ref: pickerRef },
                h('button', {
                  type: 'button',
                  'data-fb-workspace-trigger': '',
                  title: text('tree.workspace'),
                  'aria-haspopup': 'menu',
                  'aria-expanded': menuOpen ? 'true' : 'false',
                  onClick: () => { setMenuOpen((value) => !value) },
                },
                h('span', { 'data-fb-workspace-name': '' }, currentLabel),
                h('span', { 'data-fb-workspace-caret': '', 'aria-hidden': 'true' }, h(ChevronGlyph))),
                !menuOpen ? null : h('div', {
                  'data-fb-workspace-menu': '',
                  role: 'menu',
                  'aria-label': text('tree.workspace'),
                },
                ...workspaces.map((item) => {
                  const current = item.path === chosen
                  return h('button', {
                    key: item.path,
                    type: 'button',
                    role: 'menuitemradio',
                    'aria-checked': current ? 'true' : 'false',
                    'data-fb-workspace-option': item.path,
                    title: item.path,
                    'data-current': current ? '' : undefined,
                    onClick: () => {
                      setRootPath(item.path)
                      setMenuOpen(false)
                    },
                  },
                  h('span', { 'data-fb-workspace-check': '', 'aria-hidden': 'true' }, current ? h(CheckGlyph) : null),
                  h('span', { 'data-fb-workspace-option-label': '' }, item.label))
                })))),
            h('div', { 'data-fb-list': '' }, rows),
            status.phase === 'loading' ? h('div', { 'data-fb-note': '' }, text('tree.loading')) : null,
            status.phase === 'error'
              ? h('div', { 'data-fb-note': '' },
                status.message,
                h('div', null, h('button', { type: 'button', onClick: () => { loadRoot() } }, text('tree.retry'))))
              : null,
            serviceOf() === undefined ? h('div', { 'data-fb-note': '' }, text('tree.missing')) : null)
        }

        /* ---- editor tabs -------------------------------------------------- */
        const baseName = path => path.split(/[\\/]/).pop()
        const action = (label, onClick, props = {}) => h('button', {
          type: 'button', 'data-fb-action': '', onClick, ...props,
        }, label)
        const toolIcons = {
          search: 'M12 7A5 5 0 1 1 2 7a5 5 0 1 1 10 0ZM10.6 10.6 14 14',
          save: 'M3 2h8l3 3v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM5 2v4h5V2M5 14V9h6v5',
          reload: 'M13.5 5.5A6 6 0 1 0 13.7 10M13.5 2v3.5H10',
        }
        const iconAction = (name, label, onClick, shortcut, props) => action(
          h('svg', {
            width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
            strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
          }, h('path', { d: toolIcons[name] })),
          onClick, {
            'aria-label': label, title: shortcut ? label + ' (' + shortcut + ')' : label, ...props,
          })

        class ViewerBoundary extends React.Component {
          state = { failed: false }
          static getDerivedStateFromError() { return { failed: true } }
          render() { return this.state.failed ? this.props.fallback : this.props.children }
        }

        const FilePane = ({ tab, visible, text }) => {
          const { path, scope } = tab
          const service = serviceOf()
          const store = React.useMemo(() => viewerStore(service), [service])
          // Resolve once per open. A preference change must not swap out
          // the component under a live draft.
          const viewer = React.useMemo(() => textViewer(service, path), [service, path])
          const [load, setLoad] = useState({ phase: 'loading' })
          const [controls, setControls] = useState(null)
          const reload = () => tabs.change(tab, 'reload')
          const [opened, setOpened] = useState(visible)
          useEffect(() => { if (visible) setOpened(true) }, [visible])
          useEffect(() => {
            if (!opened) return
            const controller = new AbortController()
            post('fs.read', { ...scope, path }, controller.signal).then(result => {
              if (!controller.signal.aborted) setLoad({ phase: 'ready', result })
            }).catch(error => {
              if (!controller.signal.aborted) setLoad({ phase: 'error', message: describeError(error, text) })
            })
            return () => controller.abort()
          }, [opened, path, scope])

          const status = tab.status
          const saving = status?.saveState === 'saving'
          const notice = saving ? text('content.saving')
            : status?.saveState === 'failed' ? text('content.saveFailed')
            : status?.dirty ? text('content.dirty')
            : status?.saveState === 'saved' ? text('content.saved') : null
          const note = (...children) => h('div', { 'data-fb-note': '' }, ...children)
          let body
          const result = load.result
          if (load.phase === 'loading') {
            body = note(text('content.loading'))
          } else if (load.phase === 'error') {
            body = note(text('content.error') + ' · ' + load.message)
          } else if (result.kind === 'text') {
            const fallback = note(text('content.unavailable'), ' ',
              service?.openFile && action(text('content.sidebar'), () => service.openFile(scope, path)))
            body = viewer === null ? fallback : h(ViewerBoundary, { fallback },
              h(viewer.component, {
                ctx, scope, store, path, title: baseName(path), viewerId: viewer.id,
                content: result.content, size: result.size, mtimeMs: result.mtimeMs,
                visible, toolbar: 'host', onReload: reload,
                onToolbarControls: setControls,
                onToolbarState: next => tabs.report(tab, next),
              }))
          } else {
            const imageUrl = result.kind === 'binary' && IMAGE_EXTS.has(extensionOf(path))
              ? mediaUrlOf(scope, path) : null
            body = imageUrl
              ? h('img', { 'data-fb-image': '', src: imageUrl, alt: baseName(path) })
              : note(text(result.kind === 'binary' ? 'content.binary' : 'content.tooLarge'),
                  ' · ', text('content.size'), ' ', String(result.size))
          }

          const mode = (id, key) => action(text(key), () => controls.setMode(id), {
            'aria-pressed': status.mode === id,
          })
          const relative = scope.cwd && path.startsWith(scope.cwd) ? path.slice(scope.cwd.length) : path
          return h('section', { 'data-fb-pane': '', hidden: !visible, 'aria-label': path },
            h('div', { 'data-fb-bar': '' },
              h('span', { 'data-fb-path': '', title: path }, relative.split(/[\\/]+/).filter(Boolean).join(' › ')),
              notice && h('span', { role: 'status', 'data-fb-error': status.saveState === 'failed' ? '' : undefined }, notice),
              controls && status?.modes && mode('preview', 'content.preview'),
              controls && status?.live && mode('live', 'content.live'),
              controls && status?.modes && mode('edit', 'content.source'),
              h('div', { 'data-fb-tools': '' },
                controls?.search && iconAction('search', text('content.search'), controls.search, 'Ctrl/Cmd+F'),
                controls && status?.editable && iconAction('save', text('content.save'), controls.save, 'Ctrl/Cmd+S', {
                  'data-fb-primary': '', disabled: saving || !status.dirty,
                }),
                iconAction('reload', text('content.reload'), reload, null, {
                  disabled: saving || load.phase === 'loading',
                }))),
            tab.pending && h('div', { 'data-fb-bar': '', role: 'alert' },
              h('span', { 'data-fb-warning': '' }, text('content.confirm')),
              action(text('content.keep'), () => tabs.change(tab, 'keep')),
              action(text(tab.pending === 'close' ? 'content.closeUnsaved' : 'content.reloadUnsaved'),
                () => tabs.change(tab, tab.pending, true), { 'data-fb-error': '', disabled: saving })),
            body)
        }

        const FileContent = ({ t, useContextMenu }) => {
          const { getTriggerProps } = useContextMenu()
          const text = key => textIn(t, key)
          const scope = useScope()
          const group = JSON.stringify(scope)
          const all = React.useSyncExternalStore(tabs.subscribe, tabs.snapshot)
          const current = all.filter(tab => tab.group === group)
          const active = current.find(tab => tab.active)
          const activeRef = useRef(null)
          useEffect(() => tabs.detach, [])
          useEffect(() => {
            activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          }, [active?.id])
          return h('div', { 'data-file-browser-main': '' },
            !active ? h('div', { 'data-fb-note': '' }, text('content.idle'))
              : h('div', { 'data-fb-tabs': '', role: 'group', 'aria-label': text('panel.title') },
                current.map(tab => {
                  const title = baseName(tab.path)
                  const close = text('content.close') + ' ' + title + (tab.status?.dirty ? ' · ' + text('content.dirty') : '')
                  return h('div', {
                    ...getTriggerProps({ kind: TAB_MENU, value: { id: tab.id } }, { tabIndex: -1 }),
                    key: tab.id, 'data-fb-tab': '', 'data-current': tab.active ? '' : undefined,
                    ref: tab.active ? activeRef : null,
                  },
                  action(h(React.Fragment, null, iconFor({ path: tab.path }, false), h('span', null, title)),
                    () => tabs.activate(tab), {
                      'data-fb-name': '', title: tab.path, 'aria-current': tab.active ? 'page' : undefined,
                    }),
                  action('×', () => tabs.change(tab, 'close'), {
                    'data-fb-close': '',
                    'data-fb-dirty': tab.status?.dirty ? '' : undefined,
                    'aria-label': close, title: close, disabled: tab.status?.saveState === 'saving',
                  }))
                })),
            // Park inactive editors to retain the viewer's undo stack and draft.
            // Across workspaces only dirty or saving editors need to stay mounted.
            all.filter(tab => tab.group === group || tab.status?.dirty || tab.status?.saveState === 'saving')
              .map(tab => h(FilePane, { key: tab.id + ':' + tab.revision, tab, visible: tab === active, text })))
        }

        /* ---- rail entry ---------------------------------------------------- */
        const FolderGlyph = ({ size = 22 }) => h('svg', {
          width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
        }, h('path', {
          d: 'M2.4 4.6a1 1 0 0 1 1-1h3l1.3 1.6h4.9a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H3.4a1 1 0 0 1-1-1z',
          stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
        }))

        const RailEntry = ({ size }) => {
          const [, setTick] = useState(0)
          useEffect(() => {
            const info = ctx.layout.panelInfo
            if (info === undefined || typeof info.subscribe !== 'function') return undefined
            return info.subscribe(() => { setTick((value) => value + 1) })
          }, [])
          const active = ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_ID
          return h('button', {
            type: 'button',
            'aria-label': t0('rail.label'),
            'aria-current': active ? 'page' : undefined,
            'data-active': active ? '' : undefined,
            onClick: () => { ctx.layout.selectPanel(PANEL_ID) },
          }, h('span', { 'data-file-browser-glyph': '', 'aria-hidden': 'true' }, h(FolderGlyph, { size })))
        }

        // The preview is a main page; the rail entry opens the page.
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, FileContent))
        // The page owns the session column: claiming it keeps the compact
        // sidebar from folding the column while this page is open.
        ctx.slots.inject('sidebarCompact.page', () => ctx.slots.register({
          name: 'sidebarCompact.page',
          id: PANEL_ID,
        }, () => null))
        // What the session column shows while this page is active. The column's
        // default — DSH's own workspace list, or a replacement such as
        // thread-shelves — is untouched on every other page, because
        // sidebar-compact only occupies the column while a page claims it.
        ctx.slots.inject('sidebarCompact.column', () => ctx.slots.register({
          name: 'sidebarCompact.column',
          key: PANEL_ID,
        }, FileTree))
        ctx.slots.inject('sidebarCompact.railAction', () => ctx.slots.register({
          name: 'sidebarCompact.railAction',
          id: PANEL_ID,
          order: 20,
        }, RailEntry))
      },
    }
  },
})
