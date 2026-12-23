# File browser

Open **Files** in the desktop icon rail to browse a workspace on the left and
edit files in tabs in the main area. Install and enable
[`@local/sidebar-compact`](../sidebar-compact/) and
[`dsh-better-sidebar`](https://github.com/omdsh-dev/DSH-better-sidebar)
first. This integration targets the viewer contract shipped with 0.36.0.

## Using Files

- Pick a workspace in the tree header. The last choice is stored in
  `dsh.file-browser.workspace.v1`. The default workspace is used when the
  remembered choice is unavailable. With no workspace list, the session's
  working directory is used.
- Expand a folder and choose a file. Reopening a tab focuses it. Tabs are
  grouped by session and working directory. Leaving Files restores the regular
  session column.
- Right-click a tab or press **Shift+F10** on a focused tab to close it, the
  other tabs, tabs to its left or right, or all tabs in the current workspace
  and session. Bulk actions keep unsaved tabs and ongoing saves open.
- Text opens directly in the community CodeMirror editor with line numbers and
  syntax highlighting for supported languages. Use **Find** (Ctrl/Cmd+F) and
  **Save** (Ctrl/Cmd+S). HTML opens as source code.
- Markdown (`.md`, `.markdown`, `.mdx`) opens in **Preview**. Use **Live**
  to edit with formatting in place or **Edit source** for highlighted markup.
  The modes share one document. Live mode requires viewer support.
- A dot marks unsaved edits. Closing or reloading a modified tab asks for
  confirmation. The viewer handles disk conflicts and may offer to restore a
  backed-up draft when the document reopens. Its local storage limits apply,
  so save important edits before leaving the page or restarting.
- Images open through the media route. Binary and over-limit files show a
  notice. Use **Read again** for external changes. There is no file watcher.

## Integration

The plugin registers `main`, `sidebarCompact.page`, `sidebarCompact.column`
and `sidebarCompact.railAction` under `file-browser`. It uses the sidebar's
`hostRouteUrl`, `session.cwd`, `fs.trees`, `fs.read`, media route and icons.
It registers no filesystem routes or agent tools.

The main page mounts the enabled `markdown` and `code` descriptors from
`getFileViewers()`. The viewer handles loading its editor bundle, rendering,
drafts, keyboard shortcuts and writes with the file's modification time.
Disabling the Markdown viewer falls back to code. When the necessary viewer
is unavailable, the page offers the sidebar's own file opener if available.

The host toolbar callbacks are internal to dsh-better-sidebar. The adapter
uses its public snapshot and subscription to supply the read-only preference
selectors required by the 0.36.0 viewer. Recheck these props when upgrading.
Run `node --test tests/file-browser.test.cjs` from the repository root.
