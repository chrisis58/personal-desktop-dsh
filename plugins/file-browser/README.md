# File browser

A **Files** page for the Windows desktop shell: the workspace tree takes the
session column, the chosen file opens in the main column — rendered for Markdown,
highlighted for code — and text files can be edited there.

## What it adds

- A **Files** entry in the icon rail (through `sidebar-compact`'s
  `sidebarCompact.railAction` contract).
- A `file-browser` **main page** that previews the selected file.
- A **workspace tree** that replaces the session column while that page is
  active. The page registers the tree into `sidebar-compact`'s
  `sidebarCompact.column` slot, and that plugin occupies the column for as long
  as one of its keys is claimed — so the column goes back to its default (DSH's
  own workspace and session list, or a replacement such as thread-shelves) the
  moment the page is left. No other plugin has to be installed.
- A **workspace picker** in the tree header, styled like an IDE's project
  switcher: the current workspace's name on the trigger (no path — the full path
  lives in each row's tooltip) and a small menu under it with a check on the
  selected row. The menu lists the profile's workspaces and starts on the
  profile's **default workspace** (shown as 默认工作区 / Default workspace); the
  choice re-roots the whole page (tree, reads, saves, media) and is remembered in
  `localStorage` across reloads.

## Where the data comes from

Everything is read through **dsh-better-sidebar**'s own host routes, so the page
inherits that bundle's path fence, ignore rules and size limits. No filesystem
access is added by this plugin.

| Route | Use |
| --- | --- |
| `POST sidebar/api/session.cwd` | the tree root (the session's working directory) |
| `POST sidebar/api/fs.trees` | one directory level per request |
| `POST sidebar/api/fs.read` | the previewed file (`text` / `binary` / `too-large`) |
| `POST sidebar/write?sessionId&path&expectedMtimeMs` | saving an edit; the raw body is the document |
| `GET sidebar/file?sessionId&path` | image previews |

Responses are dsh-better-sidebar's envelope (`{ ok: true, value }` or
`{ ok: false, error }`); the plugin surfaces the host's message on failure.
Saving reuses that plugin's own write route, so its path fence, encoding and
line-ending rules apply, and the `expectedMtimeMs` baseline it enforces is what
turns a stale draft into an `fs-conflict` refusal instead of a silent overwrite.
File and folder glyphs come from its `fileIcon` / `folderIcon` API, so the tree
matches its explorer.

`dsh-better-sidebar` is a runtime dependency: without it the page shows a
"needs dsh-better-sidebar" note instead of a tree.

## Using it

1. Click the folder icon in the rail (or the **Files** entry).
2. Click a folder to expand it, a file to preview it. Markdown renders;
   **Source** switches the same file back to highlighted text. Pick a workspace
   in the tree header to browse a different root (default: the session folder).
3. **Edit** opens the text in a plain editor; **Save** (or Ctrl/Cmd+S) writes it
   back, **Cancel** discards the draft. If the file changed on disk since it was
   read, the save is refused and the page offers to read it again.

The page declares itself through `sidebarCompact.page`, so opening it keeps the
session column expanded instead of folding it the way a panel does.

## Contracts used

| Contract | Owner | This plugin registers |
| --- | --- | --- |
| `main` key `file-browser` | DSH layout | the preview |
| `sidebarCompact.page` id `file-browser` | `sidebar-compact` | a declaration (keeps the column open) |
| `sidebarCompact.railAction` | `sidebar-compact` | the rail entry |
| `sidebarCompact.column` key `file-browser` | `sidebar-compact` | the tree; that plugin occupies the column while this page is active |

`thread-shelves` also offers a `threadShelves.sidebar` takeover slot for pages
that want to replace its shelves without owning the column; this page does not
need it, because it owns the column itself while it is open.

## Known limitations

- **Editing is intentionally basic.** A plain `<textarea>` with no syntax
  highlighting, indentation help, undo history beyond the browser's, or
  autosave; only files that `fs.read` returned as `text` can be edited (binary
  and over-limit files stay read-only). New file, rename, delete and search are
  not offered — those stay with dsh-better-sidebar.
- **Text preview is highlighted, the editor is not.** A built-in tokenizer
  colours comments, strings, numbers, keywords, HTML tags and Markdown
  headings/code for the common extensions (JavaScript/TypeScript, JSON, CSS,
  HTML/XML, Markdown, Python and other hash-comment languages, plus the C-like
  ones). It is a small heuristic scanner, not a parser: no line numbers, no
  bracket matching, and files over 300 kB stay plain. The editor is a plain
  textarea, so text is uncoloured while you type.
- **Markdown rendering is a small subset.** Headings, emphasis, inline code,
  fenced blocks, lists, quotes, rules and links; raw HTML in the file is escaped
  and shown as text. No tables, task lists, footnotes or embedded images.
- **The browsed workspace is remembered per browser.** The choice lives in
  `localStorage` (`dsh.file-browser.workspace.v1`), so every window of the
  profile opens on it; clearing site data returns to the default workspace. The
  picker only offers workspaces the profile knows (no free path input), a stored
  folder that no longer exists falls back to the default workspace, and with no
  workspace list at all the tree falls back to the session's folder.
- **No file watching.** Expanding a folder re-lists only that folder; a file is
  re-read when selected again or after **Read again**.
- **The column override is live only while the page is active.** Leaving the
  page disposes it, and that is what restores the default column (native list,
  or thread-shelves' shelves). While the page is open, whatever owned the
  column before is shadowed rather than composed with.
- Only the session's working directory or a listed workspace is browsable; there
  is no free path input.
