/**
 * Files page — browser half.
 *
 * A read-only file browser built on dsh-better-sidebar's host routes:
 *   - the workspace tree replaces the session column while the page is active,
 *     by registering into sidebar-compact's `sidebarCompact.column` slot: that
 *     plugin occupies the column (`sidebar.workspaces`) only for the pages that
 *     claim a key there, so the column's default — DSH's own workspace list or
 *     a replacement such as thread-shelves — returns when the page is left;
 *   - the file preview renders in the main column, as the `file-browser` main
 *     key;
 *   - the rail entry that opens the page comes from sidebar-compact's
 *     `sidebarCompact.railAction` contract.
 *
 * Data comes from better-sidebar's own routes, so nothing here touches the
 * filesystem directly and the page stays consistent with that plugin's path
 * fence, ignore rules and size limits:
 *   POST sidebar/api/session.cwd  { sessionId }                 -> { cwd, root }
 *   POST sidebar/api/fs.trees     { sessionId, paths[] }        -> { levels[] }
 *   POST sidebar/api/fs.read      { sessionId, path }           -> text | binary | too-large
 *   POST sidebar/write?sessionId&path&expectedMtimeMs            -> { mtimeMs } (raw body = the document)
 *   GET  sidebar/file?sessionId&path                            -> raw bytes (images)
 * Every response is the plugin's envelope: { ok: true, value } | { ok: false, error }.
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
    const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'svg'])

    const LOCALE = {
      zh: {
        'meta.title': '文件浏览',
        'meta.description': '在侧栏显示工作区文件树，在主页面只读预览文件内容；数据来自 dsh-better-sidebar 的文件接口。',
        'panel.title': '文件',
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
        'content.source': '源码',
        'content.edit': '编辑',
        'content.save': '保存',
        'content.cancel': '取消',
        'content.saving': '保存中…',
        'content.saved': '已保存',
        'content.saveFailed': '保存失败：',
        'content.conflict': '文件已在磁盘上改变，请重新读取',
        'content.dirty': '未保存的修改',
        'content.size': '大小',
        'content.lines': '行',
      },
      en: {
        'meta.title': 'File browser',
        'meta.description': 'Shows the workspace tree in the session column and a read-only file preview in the main column, backed by dsh-better-sidebar file routes.',
        'panel.title': 'Files',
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
        'content.source': 'Source',
        'content.edit': 'Edit',
        'content.save': 'Save',
        'content.cancel': 'Cancel',
        'content.saving': 'Saving…',
        'content.saved': 'Saved',
        'content.saveFailed': 'Save failed:',
        'content.conflict': 'The file changed on disk. Read it again.',
        'content.dirty': 'Unsaved changes',
        'content.size': 'Size',
        'content.lines': 'lines',
      },
    }

    /* ---- browsed root ------------------------------------------------ */
    // The tree normally shows the session's working folder; picking a workspace
    // switches the root for every request (read, write, media) until changed, and
    // the choice survives a reload.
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
    const useRootPath = () => {
      const [path, setPath] = useState(rootChoice.path)
      useEffect(() => {
        const listener = () => { setPath(rootChoice.path) }
        rootChoice.listeners.add(listener)
        return () => { rootChoice.listeners.delete(listener) }
      }, [])
      return path
    }

    /* ---- shared selection --------------------------------------------- */
    // The tree lives in the session column and the preview in the main
    // column: two slot components that share this one piece of state.
    const selection = { path: null, listeners: new Set() }
    const selectFile = (path) => {
      if (selection.path === path) return
      selection.path = path
      for (const listener of [...selection.listeners]) listener()
    }

    const useSelectedFile = () => {
      const [path, setPath] = useState(selection.path)
      useEffect(() => {
        const listener = () => { setPath(selection.path) }
        selection.listeners.add(listener)
        return () => { selection.listeners.delete(listener) }
      }, [])
      return path
    }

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
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}

[data-file-browser-main] [data-fb-bar] {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  min-height: 40px;
  padding: 0 16px;
  box-sizing: border-box;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}

[data-file-browser-main] [data-fb-path] {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}

[data-file-browser-main] [data-fb-action] {
  flex: none;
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

[data-file-browser-main] [data-fb-action]:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-file-browser-main] [data-fb-body] {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px;
  box-sizing: border-box;
}



[data-file-browser-main] [data-fb-pre] {
  margin: 0;
  font-family: var(--dsw-font-family-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 18px;
  white-space: pre;
  tab-size: 2;
}

[data-file-browser-main] [data-fb-note] {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

/* Token colours for the preview. The palette follows the shell's aliases where
   they exist and falls back to readable defaults. */
[data-file-browser-main] .fb-hl-com {
  color: var(--dsw-alias-label-tertiary);
  font-style: italic;
}

[data-file-browser-main] .fb-hl-str {
  color: var(--dsw-alias-state-success-primary, #3f9142);
}

[data-file-browser-main] .fb-hl-num {
  color: var(--dsw-alias-state-warning-primary, #b7791f);
}

[data-file-browser-main] .fb-hl-key,
[data-file-browser-main] .fb-hl-tag {
  color: var(--dsw-alias-state-business-primary, #4f8cff);
}

[data-file-browser-main] .fb-hl-head {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

[data-file-browser-main] .fb-hl-code {
  color: var(--dsw-alias-label-secondary);
}
[data-file-browser-main] [data-fb-editor] {
  flex: 1;
  width: 100%;
  min-height: 0;
  margin: 0;
  padding: 12px 16px;
  box-sizing: border-box;
  border: 0;
  outline: none;
  resize: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 18px;
  tab-size: 2;
  white-space: pre;
  overflow: auto;
}

[data-file-browser-main] [data-fb-body][data-editing] {
  display: flex;
  overflow: hidden;
  padding: 0;
}

[data-file-browser-main] [data-fb-notice] {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}

[data-file-browser-main] [data-fb-notice][data-fb-notice-kind='error'] {
  color: var(--dsw-alias-state-error-primary, #d9534f);
}

[data-file-browser-main] [data-fb-action][data-fb-primary] {
  border-color: var(--dsw-alias-state-business-primary, #4f8cff);
  color: var(--dsw-alias-state-business-primary, #4f8cff);
}

[data-file-browser-main] [data-fb-action][disabled] {
  opacity: 0.5;
  cursor: default;
}
[data-file-browser-main] [data-fb-md] {
  max-width: 900px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

[data-file-browser-main] [data-fb-md] h1,
[data-file-browser-main] [data-fb-md] h2,
[data-file-browser-main] [data-fb-md] h3,
[data-file-browser-main] [data-fb-md] h4 {
  margin: 18px 0 8px;
  line-height: 1.35;
}

[data-file-browser-main] [data-fb-md] h1 {
  font-size: 20px;
}

[data-file-browser-main] [data-fb-md] h2 {
  font-size: 17px;
}

[data-file-browser-main] [data-fb-md] h3 {
  font-size: 15px;
}

[data-file-browser-main] [data-fb-md] p {
  margin: 0 0 10px;
}

[data-file-browser-main] [data-fb-md] ul,
[data-file-browser-main] [data-fb-md] ol {
  margin: 0 0 10px;
  padding-left: 22px;
}

[data-file-browser-main] [data-fb-md] li {
  margin: 2px 0;
}

[data-file-browser-main] [data-fb-md] blockquote {
  margin: 0 0 10px;
  padding-left: 12px;
  border-left: 2px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
}

[data-file-browser-main] [data-fb-md] hr {
  margin: 16px 0;
  border: 0;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

[data-file-browser-main] [data-fb-md] a {
  color: var(--dsw-alias-state-business-primary, #4f8cff);
  text-decoration: none;
}

[data-file-browser-main] [data-fb-md] a:hover {
  text-decoration: underline;
}

[data-file-browser-main] [data-fb-md] code.fb-md-inline {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--dsw-alias-bg-layer-2);
  font-family: var(--dsw-font-family-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
}

[data-file-browser-main] [data-fb-md] pre.fb-md-code {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  font-family: var(--dsw-font-family-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 18px;
  overflow: auto;
}
[data-file-browser-main] [data-fb-image] {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
`

    /* ---- plugin body --------------------------------------------------- */
    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'workspaces'],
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
        const defaultRootPath = () => {
          const list = workspacesOf()
          const flagged = list.find((item) => item.isDefault)
          if (flagged !== undefined) return flagged.path
          return list.length === 0 ? null : list[0].path
        }
        /**
         * The root this page browses: the remembered choice while it still names
         * a listed workspace, else the default workspace, else nothing (the
         * session's own folder).
         */
        const pickRoot = () => {
          const list = workspacesOf()
          if (list.length === 0) return null
          if (rootChoice.path !== null && list.some((item) => item.path === rootChoice.path)) return rootChoice.path
          return defaultRootPath()
        }
        const scoped = (extra) => {
          const scope = browsingScope()
          if (scope === null) throw new Error('no-session')
          return { sessionId: scope.sessionId, ...(scope.cwd === undefined ? {} : { cwd: scope.cwd }), ...extra }
        }
        const post = async (method, body) => {
          const url = routeUrl('sidebar/api/' + method)
          if (url === null) throw new Error('missing-service')
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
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
        /**
         * Save one file through dsh-better-sidebar's raw write route: the
         * document is the request body (no JSON escaping, no size cap), and the
         * host applies that plugin's own path fence and encoding rules.
         * `expectedMtimeMs` is the baseline the draft was read at; a file that
         * changed on disk since then refuses with code `fs-conflict` instead of
         * being overwritten.
         * @returns the fresh mtime baseline.
         */
        const write = async (path, content, expectedMtimeMs) => {
          const scope = browsingScope()
          if (scope === null) throw new Error('no-session')
          const base = routeUrl('sidebar/write')
          if (base === null) throw new Error('missing-service')
          const params = new URLSearchParams({ sessionId: scope.sessionId, path })
          if (scope.cwd !== undefined) params.set('cwd', scope.cwd)
          if (typeof expectedMtimeMs === 'number') params.set('expectedMtimeMs', String(expectedMtimeMs))
          const response = await fetch(base + (base.indexOf('?') === -1 ? '?' : '&') + params.toString(), {
            method: 'POST',
            headers: { 'content-type': 'text/plain; charset=utf-8' },
            body: content,
          })
          const parsed = await response.json().catch(() => null)
          if (!response.ok || parsed === null || parsed.ok !== true) {
            const message = parsed !== null && parsed.error !== undefined && typeof parsed.error.message === 'string'
              ? parsed.error.message
              : 'HTTP ' + response.status
            const code = parsed !== null && parsed.error !== undefined && typeof parsed.error.code === 'string'
              ? parsed.error.code
              : ''
            const error = new Error(message)
            error.code = code
            throw error
          }
          return parsed.value
        }

        const mediaUrlOf = (path) => {
          const scope = browsingScope()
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
          const base = path.slice(path.lastIndexOf('/') + 1).slice(path.lastIndexOf('\\') + 1)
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

        const FileTree = ({ t }) => {
          const text = (key) => textIn(t, key)
          const [root, setRoot] = useState(null)
          const [levels, setLevels] = useState({})
          const [open, setOpen] = useState({})
          const [status, setStatus] = useState({ phase: 'loading', message: '' })
          const [sessionId, setSessionId] = useState(() => {
            const scope = currentScope()
            return scope === null ? null : scope.sessionId
          })
          const selected = useSelectedFile()
          // Subscribing keeps this component in step with the remembered choice.
          useRootPath()
          const workspaces = workspacesOf()
          const chosen = pickRoot()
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

          // A session switch changes the workspace root: follow the session
          // list rather than leaving the previous session's tree on screen.
          useEffect(() => {
            const sessions = sessionsOf()
            if (sessions === undefined || sessions.list === undefined || typeof sessions.list.subscribe !== 'function') return undefined
            const sync = () => {
              const scope = currentScope()
              setSessionId(scope === null ? null : scope.sessionId)
            }
            return sessions.list.subscribe(sync)
          }, [])

          const loadLevel = useCallback(async (path) => {
            const result = await post('fs.trees', scoped({ paths: [path] }))
            const level = result.levels.find((entry) => entry.path === path) ?? result.levels[0]
            if (level === undefined) throw new Error('no-level')
            if (level.error !== undefined) throw new Error(level.error)
            return level.entries
          }, [])

          const loadRoot = useCallback(async () => {
            setStatus({ phase: 'loading', message: '' })
            try {
              // The session summary usually carries the working directory; ask
              // the host only when it does not.
              const scope = browsingScope()
              let path = scope === null ? null : scope.cwd ?? null
              if (path === null) {
                const info = await post('session.cwd', scoped({}))
                path = typeof info.cwd === 'string' && info.cwd !== '' ? info.cwd : String(info.root)
              }
              const entries = await loadLevel(path)
              setRoot(path)
              setLevels({ [path]: entries })
              setStatus({ phase: 'ready', message: '' })
            } catch (error) {
              setStatus({ phase: 'error', message: describeError(error, text) })
            }
          }, [loadLevel])

          useEffect(() => { loadRoot() }, [loadRoot, sessionId, chosen])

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
                  else selectFile(entry.path)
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

        /* ---- syntax highlighting ------------------------------------------ */
        // A small, dependency-free tokenizer: enough to read code comfortably,
        // never a full parser, and it never throws on malformed input. Only the
        // preview uses it — a coloured textarea would need an overlay editor.
        const HL_MAX = 300000
        const HL_FAMILY = {
          js: 'c', mjs: 'c', cjs: 'c', ts: 'c', tsx: 'c', jsx: 'c', json: 'c', jsonc: 'c', css: 'c', scss: 'c', less: 'c',
          c: 'c', h: 'c', cc: 'c', cpp: 'c', hpp: 'c', cs: 'c', java: 'c', go: 'c', rs: 'c', php: 'c', rb: 'c',
          swift: 'c', kt: 'c', kts: 'c', scala: 'c', dart: 'c', sql: 'c', vue: 'c', svelte: 'c', proto: 'c',
          py: 'hash', sh: 'hash', bash: 'hash', zsh: 'hash', ps1: 'hash', yml: 'hash', yaml: 'hash', toml: 'hash',
          ini: 'hash', conf: 'hash', env: 'hash', r: 'hash', pl: 'hash', gitignore: 'hash', dockerfile: 'hash',
          html: 'html', htm: 'html', xml: 'html', svg: 'html', xhtml: 'html',
          md: 'md', markdown: 'md', mdx: 'md',
        }
        const HL_KEYWORDS = new Set([
          'abstract', 'and', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
          'crate', 'debugger', 'default', 'def', 'del', 'delete', 'do', 'dyn', 'elif', 'else', 'enum', 'except', 'exec',
          'export', 'extends', 'extern', 'false', 'final', 'finally', 'fn', 'for', 'from', 'function', 'global', 'go',
          'if', 'impl', 'implements', 'import', 'in', 'instanceof', 'interface', 'is', 'lambda', 'let', 'loop', 'match',
          'mod', 'move', 'mut', 'new', 'None', 'nonlocal', 'not', 'null', 'of', 'or', 'package', 'pass', 'private',
          'protected', 'pub', 'public', 'raise', 'ref', 'return', 'self', 'static', 'struct', 'super', 'switch', 'this',
          'throw', 'trait', 'True', 'False', 'true', 'try', 'type', 'typeof', 'undefined', 'unsafe', 'use', 'var', 'void',
          'while', 'where', 'with', 'yield',
        ])
        const HL_ESCAPE = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        const HL_IDENT_START = /[A-Za-z_$]/
        const HL_IDENT = /[A-Za-z0-9_$]/
        const HL_DIGIT = /[0-9]/
        /**
         * Tokenize one file into HTML spans, or null when the extension has no
         * rules (or the file is too large to colour without cost).
         */
        const highlightHtml = (text, lang) => {
          const family = HL_FAMILY[lang]
          if (family === undefined || text.length > HL_MAX) return null
          const out = []
          let buffer = ''
          const flush = () => {
            if (buffer !== '') {
              out.push(HL_ESCAPE(buffer))
              buffer = ''
            }
          }
          const token = (cls, chunk) => {
            flush()
            out.push('<span class="fb-hl-' + cls + '">' + HL_ESCAPE(chunk) + '</span>')
          }
          const lineMarks = family === 'hash' ? ['#'] : ['//']
          const quotes = family === 'hash' ? ['"', "'"] : ['"', "'", '`']
          let index = 0
          while (index < text.length) {
            const ch = text[index]
            if (family === 'md') {
              if (text.startsWith('```', index)) {
                const close = text.indexOf('```', index + 3)
                const stop = close === -1 ? text.length : close + 3
                token('code', text.slice(index, stop))
                index = stop
                continue
              }
              if (ch === '`') {
                const close = text.indexOf('`', index + 1)
                const stop = close === -1 ? index + 1 : close + 1
                token('code', text.slice(index, stop))
                index = stop
                continue
              }
              if (ch === '#' && (index === 0 || text[index - 1] === '\n')) {
                const close = text.indexOf('\n', index)
                const stop = close === -1 ? text.length : close
                token('head', text.slice(index, stop))
                index = stop
                continue
              }
              buffer += ch
              index += 1
              continue
            }
            if (family === 'html') {
              if (text.startsWith('<!--', index)) {
                const close = text.indexOf('-->', index + 4)
                const stop = close === -1 ? text.length : close + 3
                token('com', text.slice(index, stop))
                index = stop
                continue
              }
              if (ch === '<') {
                const close = text.indexOf('>', index)
                const stop = close === -1 ? text.length : close + 1
                const tag = text.slice(index, stop)
                const name = /^<\/?([A-Za-z0-9:_-]+)/.exec(tag)
                flush()
                if (name === null) {
                  out.push(HL_ESCAPE(tag))
                } else {
                  out.push(HL_ESCAPE(tag.slice(0, tag.indexOf(name[1]))))
                  out.push('<span class="fb-hl-tag">' + HL_ESCAPE(name[1]) + '</span>')
                  let rest = tag.slice(tag.indexOf(name[1]) + name[1].length)
                  while (rest !== '') {
                    const quote = /^[^"']*/.exec(rest)[0]
                    if (quote !== '') out.push(HL_ESCAPE(quote))
                    rest = rest.slice(quote.length)
                    if (rest === '') break
                    const mark = rest[0]
                    const closeAt = rest.indexOf(mark, 1)
                    const stopAt = closeAt === -1 ? rest.length : closeAt + 1
                    out.push('<span class="fb-hl-str">' + HL_ESCAPE(rest.slice(0, stopAt)) + '</span>')
                    rest = rest.slice(stopAt)
                  }
                }
                index = stop
                continue
              }
              buffer += ch
              index += 1
              continue
            }
            // Comment markers, strings and numbers for the code families.
            const lineMark = lineMarks.find(mark => text.startsWith(mark, index))
            if (lineMark !== undefined) {
              const close = text.indexOf('\n', index)
              const stop = close === -1 ? text.length : close
              token('com', text.slice(index, stop))
              index = stop
              continue
            }
            if (family === 'c' && text.startsWith('/*', index)) {
              const close = text.indexOf('*/', index + 2)
              const stop = close === -1 ? text.length : close + 2
              token('com', text.slice(index, stop))
              index = stop
              continue
            }
            if (quotes.indexOf(ch) !== -1) {
              let cursor = index + 1
              while (cursor < text.length) {
                const inner = text[cursor]
                if (inner === '\\') {
                  cursor += 2
                  continue
                }
                if (inner === ch) {
                  cursor += 1
                  break
                }
                if (ch !== '`' && inner === '\n') break
                cursor += 1
              }
              token('str', text.slice(index, cursor))
              index = cursor
              continue
            }
            if (HL_DIGIT.test(ch) || (ch === '.' && HL_DIGIT.test(text[index + 1] ?? ''))) {
              let cursor = index
              while (cursor < text.length) {
                const inner = text[cursor]
                if (HL_IDENT.test(inner) || inner === '.') {
                  cursor += 1
                  continue
                }
                if ((inner === '+' || inner === '-') && HL_DIGIT.test(text[cursor - 1] ?? '') === false && /[eE]/.test(text[cursor - 1] ?? '')) {
                  cursor += 1
                  continue
                }
                break
              }
              token('num', text.slice(index, cursor))
              index = cursor
              continue
            }
            if (HL_IDENT_START.test(ch)) {
              let cursor = index + 1
              while (cursor < text.length && HL_IDENT.test(text[cursor])) cursor += 1
              const word = text.slice(index, cursor)
              if (HL_KEYWORDS.has(word)) {
                token('key', word)
              } else {
                flush()
                buffer += word
              }
              index = cursor
              continue
            }
            buffer += ch
            index += 1
          }
          flush()
          return out.join('')
        }

        /**
         * Render a small, safe subset of Markdown: headings, emphasis, inline
         * code, fenced blocks, lists, quotes, rules and links. The source is
         * HTML-escaped first and never trusted, so a `<script>` in the file is
         * shown as text; only this function's own tags reach the DOM.
         */
        const markdownToHtml = (text) => {
          const blocks = []
          const hold = (html) => {
            blocks.push(html)
            return '\u0000CODE' + (blocks.length - 1) + '\u0000'
          }
          const escaped = HL_ESCAPE(text)
          const fenced = escaped.replace(/```[^\n]*\n([\s\S]*?)```/g, (all, body) => hold(
            '<pre class="fb-md-code">' + body.replace(/\n$/, '') + '</pre>',
          ))
          const inline = (line) => line
            .replace(/`([^`\n]+)`/g, (all, body) => hold('<code class="fb-md-inline">' + body + '</code>'))
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
            .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')

          const out = []
          let paragraph = []
          let list = null
          let quote = []
          const flushParagraph = () => {
            if (paragraph.length > 0) {
              out.push('<p>' + paragraph.map(inline).join(' ') + '</p>')
              paragraph = []
            }
          }
          const flushList = () => {
            if (list !== null) {
              out.push('</' + list + '>')
              list = null
            }
          }
          const flushQuote = () => {
            if (quote.length > 0) {
              out.push('<blockquote>' + quote.map(inline).join(' ') + '</blockquote>')
              quote = []
            }
          }
          const flushAll = () => {
            flushParagraph()
            flushList()
            flushQuote()
          }

          for (const raw of fenced.split('\n')) {
            const line = raw.replace(/\s+$/, '')
            if (/^\u0000CODE\d+\u0000$/.test(line)) {
              flushAll()
              out.push(line)
              continue
            }
            const heading = /^(#{1,6})\s+(.*)$/.exec(line)
            if (heading !== null) {
              flushAll()
              const level = String(heading[1].length)
              out.push('<h' + level + '>' + inline(heading[2]) + '</h' + level + '>')
              continue
            }
            if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
              flushAll()
              out.push('<hr>')
              continue
            }
            if (line.trim() === '') {
              flushAll()
              continue
            }
            const bullet = /^\s*[-*+]\s+(.*)$/.exec(line)
            const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
            if (bullet !== null || numbered !== null) {
              flushParagraph()
              flushQuote()
              const tag = bullet !== null ? 'ul' : 'ol'
              if (list !== tag) {
                flushList()
                out.push('<' + tag + '>')
                list = tag
              }
              out.push('<li>' + inline((bullet !== null ? bullet : numbered)[1]) + '</li>')
              continue
            }
            const quoted = /^\s*>\s?(.*)$/.exec(line)
            if (quoted !== null) {
              flushParagraph()
              flushList()
              quote.push(quoted[1])
              continue
            }
            flushList()
            flushQuote()
            paragraph.push(line)
          }
          flushAll()
          return out.join('\n').replace(/\u0000CODE(\d+)\u0000/g, (all, index) => blocks[Number(index)] ?? '')
        }

        /* ---- preview ------------------------------------------------------ */
        const FileContent = ({ t }) => {
          const text = (key) => textIn(t, key)
          const path = useSelectedFile()
          const [state, setState] = useState({ phase: 'idle' })
          const [reloadKey, setReloadKey] = useState(0)
          /** The editor's text while editing; null means the preview is shown. */
          const [draft, setDraft] = useState(null)
          const [saveState, setSaveState] = useState({ phase: 'idle', message: '' })
          /** Markdown files open rendered; the toggle shows the source instead. */
          const [mdSource, setMdSource] = useState(false)

          useEffect(() => {
            // A different file (or a reload) ends the edit: the draft is gone.
            setDraft(null)
            setSaveState({ phase: 'idle', message: '' })
            setMdSource(false)
            if (path === null) {
              setState({ phase: 'idle' })
              return undefined
            }
            let cancelled = false
            setState({ phase: 'loading' })
            post('fs.read', scoped({ path }))
              .then((result) => { if (!cancelled) setState({ phase: 'ready', result }) })
              .catch((error) => {
                if (cancelled) return
                setState({ phase: 'error', message: String(error !== null && error.message !== undefined ? error.message : error) })
              })
            return () => { cancelled = true }
          }, [path, reloadKey])

          const loaded = state.phase === 'ready' ? state.result : null
          const editable = loaded !== null && loaded.kind === 'text'
          const editing = draft !== null && editable && path !== null
          const dirty = editing && loaded !== null && draft !== loaded.content
          const extension = path === null ? '' : extensionOf(path)
          const markdown = extension === 'md' || extension === 'markdown' || extension === 'mdx'

          const beginEdit = () => {
            if (!editable || loaded === null) return
            setDraft(loaded.content)
            setSaveState({ phase: 'idle', message: '' })
          }
          const cancelEdit = () => {
            setDraft(null)
            setSaveState({ phase: 'idle', message: '' })
          }
          const commit = async () => {
            if (!editable || loaded === null || draft === null || path === null) return
            setSaveState({ phase: 'saving', message: '' })
            try {
              const baseline = await write(path, draft, typeof loaded.mtimeMs === 'number' ? loaded.mtimeMs : undefined)
              const saved = { ...loaded, content: draft, size: draft.length }
              if (typeof baseline === 'number') saved.mtimeMs = baseline
              setState({ phase: 'ready', result: saved })
              setDraft(null)
              setSaveState({ phase: 'saved', message: '' })
            } catch (error) {
              const code = error !== null && error !== undefined && error.code !== undefined ? String(error.code) : ''
              const message = String(error !== null && error.message !== undefined ? error.message : error)
              setSaveState({ phase: code === 'fs-conflict' ? 'conflict' : 'failed', message })
            }
          }

          let body = null
          if (path === null) {
            body = h('div', { 'data-fb-note': '' }, text('content.idle'))
          } else if (state.phase === 'loading') {
            body = h('div', { 'data-fb-note': '' }, text('content.loading'))
          } else if (state.phase === 'error') {
            body = h('div', { 'data-fb-note': '' }, text('content.error') + ': ' + state.message)
          } else if (state.phase === 'ready') {
            const result = state.result
            if (result.kind === 'text') {
              if (editing) {
                body = h('textarea', {
                  'data-fb-editor': '',
                  spellcheck: false,
                  wrap: 'off',
                  value: draft,
                  onChange: (event) => { setDraft(event.target.value) },
                  onKeyDown: (event) => {
                    // Ctrl/Cmd+S saves, like every other editor here.
                    if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 's') {
                      event.preventDefault()
                      commit()
                    }
                  },
                })
              } else if (markdown && !mdSource) {
                body = h('div', { 'data-fb-md': '', dangerouslySetInnerHTML: { __html: markdownToHtml(result.content) } })
              } else {
                const lineCount = result.content.split('\n').length
                const html = highlightHtml(result.content, path === null ? '' : extensionOf(path))
                const preProps = { 'data-fb-pre': '' }
                if (html === null) preProps.children = result.content
                else preProps.dangerouslySetInnerHTML = { __html: html }
                body = h('div', null,
                  h('div', { 'data-fb-note': '', style: { marginBottom: '8px' } }, String(lineCount) + ' ' + text('content.lines')),
                  h('pre', preProps))
              }
            } else if (result.kind === 'binary') {
              const imageUrl = IMAGE_EXTS.has(extensionOf(path)) ? mediaUrlOf(path) : null
              body = imageUrl === null
                ? h('div', { 'data-fb-note': '' }, text('content.binary') + ' · ' + text('content.size') + ' ' + String(result.size))
                : h('img', { 'data-fb-image': '', src: imageUrl, alt: path })
            } else {
              body = h('div', { 'data-fb-note': '' }, text('content.tooLarge') + ' · ' + text('content.size') + ' ' + String(result.size))
            }
          }

          const notice = saveState.phase === 'saving' ? text('content.saving')
            : saveState.phase === 'saved' ? text('content.saved')
            : saveState.phase === 'conflict' ? text('content.conflict')
            : saveState.phase === 'failed' ? text('content.saveFailed') + ' ' + saveState.message
            : dirty ? text('content.dirty')
            : null

          return h('div', { 'data-file-browser-main': '' },
            h('div', { 'data-fb-bar': '' },
              h('span', { 'data-fb-path': '', title: path ?? '' }, path ?? text('panel.title')),
              notice === null ? null : h('span', {
                'data-fb-notice': '',
                'data-fb-notice-kind': saveState.phase === 'conflict' || saveState.phase === 'failed' ? 'error' : saveState.phase,
              }, notice),
              path !== null && state.phase === 'error'
                ? h('button', { type: 'button', 'data-fb-action': '', onClick: () => { setReloadKey((value) => value + 1) } }, text('content.reload'))
                : null,
              saveState.phase === 'conflict' || saveState.phase === 'failed'
                ? h('button', { type: 'button', 'data-fb-action': '', onClick: () => { setReloadKey((value) => value + 1) } }, text('content.reload'))
                : null,
              markdown && !editing
                ? h('button', {
                  type: 'button',
                  'data-fb-action': '',
                  onClick: () => { setMdSource((value) => !value) },
                }, text(mdSource ? 'content.preview' : 'content.source'))
                : null,
              editable && !editing
                ? h('button', { type: 'button', 'data-fb-action': '', onClick: beginEdit }, text('content.edit'))
                : null,
              editing
                ? h('button', {
                  type: 'button',
                  'data-fb-action': '',
                  'data-fb-primary': '',
                  disabled: saveState.phase === 'saving',
                  onClick: () => { commit() },
                }, text('content.save'))
                : null,
              editing
                ? h('button', { type: 'button', 'data-fb-action': '', onClick: cancelEdit }, text('content.cancel'))
                : null),
            h('div', { 'data-fb-body': '', 'data-editing': editing ? '' : undefined }, body))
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
