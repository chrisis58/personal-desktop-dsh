# Thread shelves

Groups the sidebar's threads into three shelves — **Working**, **Snoozed**, and **Settled** — instead of the
default grouping by Workspace, with a toolbar for search, Workspace filtering, and starting work. The model
follows T3 Code: settle is its own thread lifecycle state, separate from archive.

## Toolbar

A 36px toolbar sits above the shelves:

- **Search** filters threads as you type. Title and Workspace-name matches appear immediately; after a short
  debounce the Host's message-content search adds threads whose conversation matches, and the list switches
  from the shelves to one flat result list while the query is active. Escape or the clear button empties it.
- **Workspace filter** opens a searchable picker. Click a workspace to show its sessions. The 28px button
  displays the selected icon and keeps the search width steady. Hover for names and main folders.
  Choose **All workspaces** or **Clear filter** in the picker to remove the filter.
- **New session** starts in the selected workspace. With several selected, choose a destination among them.
  With no filter, choose from all workspaces. An empty profile starts directly in the default workspace
  when the Host can resolve it.

## Workspace picker

Each session on the main shelf contributes to exactly one count in the workspace list.

- **To review** (amber) covers operation approvals and plan reviews, even when the turn is still running.
- **Idle** (gray) includes sessions waiting for an ordinary reply and completed sessions, read or unread.
- **Running** (blue) covers agents working without a pending interaction.

The picker hides zero counts. For example, **To review 1 · Idle 2 · Running 1** represents four
sessions. When all three counts are zero, the row says **No active sessions**. Switching between
these states keeps a session on the main shelf, so the sidebar's empty message stays hidden.

The filter footer totals reviews across the selected workspaces, or across all workspaces when the
filter is clear. Hover over a row for full paths and counts, including
**Snoozed** and **Settled**. Rows show each workspace's totals regardless of the filter. Both search
fields leave counts unchanged. Counts appear once the session and workspace lists are ready, update
with live session state and exclude blank drafts, archived sessions and subagents.

Type a name or part of a directory path. Search ignores case and accepts either path separator.
The picker shows paths for duplicate names, directory matches and new-session destinations.
A **✓** marks the current selection. A **+N** badge counts additional folders. Hover over it to see
their paths. When a search matches an additional folder, the row shows that folder with an **Extra
folder** badge. New sessions always start in the main folder. Two workspaces with the same name and
main folder also show a short id.

- Choose **Multi-select**, pick the workspaces you want, then click **Done**. You can also Shift-click a row
  or press Shift+Enter to toggle it without closing the picker. Changes apply immediately. Removing the last
  selection shows all sessions. Multiple selections share one layers icon with a count badge up to **9+**.
  The footer shows the exact number of selected workspaces in multi-select mode.
- Use ↑ and ↓ to highlight a result and Enter to choose it. Escape clears the query, then closes the picker.
  Tab reaches the highlighted row’s actions and the buttons outside the list.
- Pin frequent workspaces to the top of both pickers. Pins are local to Thread Shelves and independent of
  pinned sessions. The Host and Spec Board keep their existing workspace order.
- In the filter picker, **+** on a row starts a session there. If the destination is outside the current
  filter, it replaces a single selection or joins a multiple selection. Starting a session clears the
  session search so the draft is visible.
- Click the pencil to open DSH’s native name and folder editor when available. It handles main-folder changes
  and folder access. Click a custom workspace’s icon or right-click its row to change its appearance.
  With one custom workspace selected, you can also right-click its toolbar icon. Shift+F10 works on
  the toolbar button and the highlighted row. Click **Save** to apply changes.
- **Add workspace…** opens the Host’s folder picker. Click anywhere in the footer up to the vertical
  divider, or anywhere on the row when **Choose folder** appears on the right. The filter picker selects
  the result. The new-session picker also starts a session there. Choosing a folder already registered
  by the Host keeps its identity.

## Workspace identity

Task Board 1.1.0 and later use the same workspace labels, icons, colors and ordering via
`threadShelves.useWorkspaceNavigation(items)` and `threadShelves.WorkspaceIcon`.
The default workspace comes first, followed by the other workspaces in their original order.
Each panel keeps its own filter.

Workspace identities come from the app's native icon set: layers, globe, browse, deliver-doc,
context-injection, paper-plane, folder-open, follow-system, database, goal, inspect, shield, drag-handle, and
workspace-tree. A custom Workspace defaults to one of the nine palette colors — blue, violet, pink, red,
orange, amber, green, teal, slate — and the editor also offers the theme foreground (a half-filled swatch) for
Workspaces that should follow the theme.

The **All workspaces** entry uses the native enhance glyph in slate; enhance is reserved for it and is not in
the Workspace pool. The Host's default Workspace — the one `workspaces.initializeDefault` resolves — always
keeps the queue glyph in the foreground color and cannot be edited (queue is likewise reserved): its glyph in
the menu is not a button. The plugin labels that Workspace with the localized string **Default workspace** /
**默认工作区** wherever it shows the name (row Workspace line, filter menu, new-session picker, tooltips); the
Host's own title and path are unchanged. By default it leads the workspace list. Local pins appear above it.

A Workspace without a stored identity derives a stable pseudo-random glyph and palette color from its id, and a
Workspace created through this plugin gets a fresh random glyph and palette color. Clicking any other Workspace's
glyph opens the editor. Preview the icon and color beside the name. **Reset** previews the derived identity.
**Save** applies the local appearance and sends an edited name through the Host's `workspaces.rename` when
permitted. A failed rename keeps the draft open. **Cancel** or Escape discards the draft.

While **All workspaces** is selected, every session row carries its Workspace's glyph and name, so the
ungrouped list stays identifiable; the same first line is kept when a Workspace is filtered.

## Session rows

On active cards the Workspace glyph occupies only the first line. The Session title and optional
metadata start at the glyph's left edge and use the full row width. The first line ends with the
status dot followed by the relative time or the state label. A running Session shows a breathing dot and
the time since its last update as seconds, minutes, or hours, for example `5s`, `3m`, or `2h`. The label
updates when the displayed value changes. Snoozed and Settled rows stay single-line and compact — Workspace glyph,
status dot, title, and the wake time or settle age — to keep the parking shelves space-efficient. In both
forms the row actions replace the right-hand slot on hover or when a row button has keyboard focus.
Returning focus to the row after **Mark unread** leaves the completion dot and label visible.
Active cards have a 2px gap between visible lines, including metadata. Empty lines take no space.
Compact titles truncate before the two buttons.

Right-clicking any named Session row opens the app's shared Session context menu,
including the native Pin, Rename, Mark unread/read, Fork, Copy Session ID, and Archive actions plus actions
contributed by other plugins. With keyboard focus on the row's open button, Shift+F10 opens the same menu.
Blank New session drafts have no Session to target, so they keep the browser's native context behavior.

## How threads are classified

| Shelf | Rule |
| --- | --- |
| Working | Every listed Session that is not archived, not snoozed, and not settled. Pinned Sessions lead, then the most recently updated; sessions whose agent is working without needing a human sit below a divider at the bottom. |
| Snoozed | A Session you snoozed whose wake time has not passed. A pending question, approval, or unread completion pulls the row back into Working early. |
| Settled | A Session you settled, or an eligible unpinned Session that auto-settled after 7 days of inactivity. Archived Sessions are hidden from every shelf. |

## Settle is not archive

Settling says “this thread is done for now”. It does not touch the Session log, the Workspace membership, or
the Host archive set: the thread stays listed, openable, and searchable. A **new activity** on the thread
reopens it. A newer prompt, running agent, or pending interaction clears the stored settle. A pending
interaction moves the row above the Working divider immediately, even during the running queue's grace period.

Archive is a different, stronger state owned by the Host: an archived Session leaves the sidebar and no longer
accepts work until it is unarchived. This plugin hides archived Sessions instead of folding them into Settled.

Settle is blocked while the Session is running or waiting on a human answer (T3's rule), so the Working queue
never hides in-flight work. A Settled row offers two actions, at any time: **Unsettle** returns it to Working (and remembers that you want
it active, so the 7-day rule does not take it back), and **Archive** hands the Session to the Host archive.
Archiving a session that is still running asks first, then stops the run — the same behavior as the built-in
browser. Archived Sessions leave the shelves.

## Archived sessions

Archiving removes a Session from the sidebar entirely: it is excluded from every shelf and from sidebar
search. There is deliberately no archived section in the sidebar.

The plugin deliberately contributes no Settings page for them: archived Sessions are simply gone from this
view, and restoring one is left to the Host (the same place archive state lives).

## Auto-settlement

A quiet thread auto-settles once its last activity is older than 7 days, unless it is pinned, running, waiting on you,
or has an unread completion. Unpinning a quiet thread makes it eligible again. Auto-settlement is
computed from the Session summary, so it needs no stored state and does not fight the Host.

Press **Unsettle** on an auto-settled thread to keep it active: the plugin records an explicit “keep active”
override so the 7-day rule never takes it back. Settling it again clears that override.

Settled rows show when they settled, and their tooltip says whether the settle was manual or automatic.

## Snooze

Snooze hides a thread until its wake time. Default shortcuts include **5, 15 and 30 minutes**,
**1 and 3 hours**, **today at 18:00**, **tomorrow at 09:00** and **Monday at 09:00**.
The menu previews local wake times, adds the date for later days and lists the soonest first.
Past times disappear and choices in the same minute share one row. A weekday always refers
to its next occurrence after today. **Wake manually** has no deadline.

Under **Custom…**, choose **Duration** for a positive whole number of minutes, hours or days.
The countdown starts when you confirm. **Date and time** lets you choose any minute today
or in the next seven days. Check the preview before confirming.

**Custom… → Edit presets** lets you change, add or remove up to eight shortcuts and restore
the defaults. Choose **Done** to save them locally in `dsh.thread-shelves.presets.v1`.
Existing snoozes keep their deadlines when you edit the menu.

The shelf re-evaluates every 30 seconds and on window focus. A single timer covers the nearest deadline
before the next check, including sessions hidden by the Workspace filter.

Opening a snoozed Session does **not** wake it. It returns to Working when you press **Wake now**, or when the
Session gets a new user message or a completed turn. Both events cancel the old deadline. Reading a new
completion leaves the thread active. A pending question or approval also brings it into view while it needs attention.

When the timer fires, the row comes back to Working carrying an amber **Woke** / **已到期** label in its
status slot — T3's own Woke state — until you open the thread; the inactivity clock restarts at the wake
deadline, including when the app was closed. Manual wake restarts the clock immediately without a marker.

### Optional desktop reminders

With **dsh-notify-me** installed and enabled, a timed wake can show a local notification with the
Session title. It follows Notify's session mutes and its **Needs you** visibility rules. Manual wakes,
new activity, archived Sessions and previously restored Woke markers stay silent. A deadline that
passes while DSH is closed is checked when the sidebar next loads the Session and Workspace list.
Background timer throttling can delay delivery.

The adapter checks Notify's channel information at delivery time. It uses the Windows or macOS
native route provided by dsh-notify-me 1.28.16. Without a native channel it can use an already
authorized page notification. It never requests permission or forwards to external webhooks.
These routes are internal to Notify and may change. If Notify is missing, disabled or unavailable,
the Session still wakes normally and keeps its **Woke** marker.

## Lifecycle storage and recovery

The sidebar saves one record per Session in `dsh.thread-shelves.lifecycle.v2`. The first load imports
the v1 `settled`, `active`, `snooze` and `woke` maps, including numeric deadlines and zero for manual wake.
The original maps remain unchanged. An existing v2 snapshot, even an empty one, takes precedence.
Missing rows in a loading or partial catalog keep their records. When the row returns, the sidebar checks
new activity before applying the deadline, even if a Workspace filter hides the row.

DSH tracks user prompts in `updatedAt`. When the Host exposes its reading model, the sidebar also records
`completedTurn` at snooze time to catch completions already acknowledged by the open view. Older clients
use unread reminders and observed running-to-idle changes. Legacy records without a turn number use the
first available reading snapshot as their baseline.

## Layout

The upper sidebar divides active sessions between two queues in one scroll area. The top queue
contains idle sessions and sessions that need a human. **Working** sits at the bottom and
contains sessions running without a pending question or approval. The newest working sessions
enter at the bottom, and streaming updates preserve their queue order.

- Rows in the top queue slide in from above their slot and exit upward.
- **Working** rows rise into their slot from below and exit downward.
- When a session changes queues, its old row exits while its new row enters. Both slides
  are clipped to their own slots. The exit takes 260 ms. The entering row reaches its slot
  in about 180 ms and settles after 325 ms. Other rows settle within 375 ms.
  Entering rows and rows filling a gap glide slightly past their target before settling.
- **Working · N** stays at the top of the Working group while its session rows scroll
  underneath. The separator moves with the group when it changes size and fades out
  over 300 ms when the last running session leaves.

The first display and workspace filter changes reveal rows with a 200 ms fade. The delay between
rows is 32 ms, capped at 320 ms. Snoozed and Settled sit at the bottom of the sidebar, show their
session counts, and expand and collapse in 180 ms. Large queues scroll within their available
space. With reduced motion enabled, the sidebar skips the slides, fades, pulses, and collapse
transitions.

When both queues are empty, the sidebar shows a message and the toolbar’s **New session** action.
The message distinguishes an empty workspace from one with sessions in Snoozed or Settled. Both
shelves stay accessible. Search keeps its own results and messages.

## Icons

All icons reuse the app's own `dsw-icon-*` artwork — search, clear, new session, chevron, pin and pin-filled,
snooze alarm clock, wake (play), settle (check), unsettle (refresh), archive, plus, check, enhance for
All workspaces, and the fourteen Workspace identity glyphs — so their weight and shapes match the rest of the
Web client. No hand-drawn icon remains.

## Stored state

The browser stores the workspace filter in `dsh.thread-shelves.filter.v1`. Single selections keep the
original `workspaceId` format. Multiple selections add `workspaceIds` with `workspaceId` set to null.
Workspace pins use `dsh.thread-shelves.workspace-pins.v1` and appearance overrides use
`dsh.thread-shelves.workspaces.v1`. Cleanup waits for a ready workspace list. Removing one workspace
preserves the remaining selection. DSH owns workspace names, folders and membership.

Lifecycle state uses `dsh.thread-shelves.lifecycle.v2`, with the legacy v1 maps retained for migration.
Shelf expansion uses `dsh.thread-shelves.collapsed.v1`.

A manual settle stays stored while its Session is absent from the catalog. If the Session returns with
a newer activity timestamp, it reopens. Unsettle and the shelf's Archive action also clear the stored settle.
Cleanup for missing manual snoozes, keep-active overrides, and wake markers waits for the first successful
Session list pull.

## Shared session state for task-board

Since 1.1.1, `ctx.threadShelves.useWorkspaceList()` returns the Host workspace snapshot for the board's sidebar. Both views subscribe through the same adapter to preserve the receiver of the Host's store methods.

A Client plugin that injects `threadShelves` can call `ctx.threadShelves.useCatalog()` from a React component. The hook returns `ready`, `workspaces`, a `rows` Map keyed by Session id, `open(id)`, and `change(id, action, until?)`. Supported actions are `settle`, `unsettle`, `snooze` (absolute milliseconds or zero for manual wake), and `wake`. Archived sessions cannot be changed here.

The hook covers all workspaces and ignores sidebar search and animation delays. It shares the sidebar lifecycle store, including deadline processing when the task board replaces the entire sidebar. Consumers should keep links to temporarily missing rows. The board owns its task records and never imports the session list as tasks.

## Session metadata

Starting with 1.2.1, client plugins can register inline content in the ordered
`threadShelves.sessionMeta` list. Its root-scoped entries receive `sessionId`,
`workspaceId` (possibly undefined while loading), `shelf`, `selected` and `compact`.
The slot appears below the title in both active queues and matching search
results (`shelf === 'working'`, `compact === false`). Drafts and parked rows skip it.

Starting with 1.2.4, use `registerSessionMeta` to choose a logical row. Pass
the contributing plugin's own `ctx.slots` so DSH can clean up its entry on unload.
The helper keeps the row number alongside the registration because DSH only
stores standard list options. The component also receives the resolved `row`.

```jsx
ctx.slots.inject('threadShelves.sessionMeta', () => ctx.threadShelves.registerSessionMeta(
  ctx.slots,
  { id: 'my-plugin', row: 30, order: 10 },
  ({ sessionId, workspaceId }) => {
    const label = useLabel(sessionId, workspaceId)
    return label ? <span title={label}>{label}</span> : null
  },
))
```

Rows sort by ascending integer `row`. Entries in the same row run left to
right in ascending `order` (default 0). A missing or invalid row defaults to
10, as do legacy entries registered directly with `ctx.slots.register`.
Spec Board uses row 10 for the Change and progress. Role Library uses row 20
for a manual role. If only the role is present, it sits directly below the
title. The numbers control ordering and never reserve blank lines.

Starting with 1.2.5, Thread Shelves owns vertical spacing. It places a 2px
gap between adjacent visible lines, from the workspace and title through
every metadata row. Each visible metadata row is 18px high. Entries may
use the full height (`height: 100%`) or let the row center a smaller badge.
Keep vertical margins at zero and leave all spacing between rows to Thread
Shelves. Plugins control their own inline layout.

Return `null` when there is nothing to show. If all entries in a row return
`null`, the row and its gap collapse while the providers remain mounted.
All entries live inside the session's open button, so return read-only
inline content that can shrink horizontally. Share data across cards to
avoid a request per session.

## Page takeover: `threadShelves.sidebar`

The shelves are the column's default occupant, but a main page can claim the
whole column while it is active. Register a keyed entry whose key is that page's
`main` key:

```js
ctx.slots.inject('threadShelves.sidebar', () => ctx.slots.register(
  { name: 'threadShelves.sidebar', key: 'my-page' },  // key = your main key
  ({ wide }) => <MySidebarContent wide={wide} />,
))
```

While such a page is active the shelves stand down and the page renders in their
place; a component that returns `null` is a valid "just hide the list" claim. A
registration is a declaration, so the claim is read from the slot registry —
`null` really does hide the column. Leaving the page restores the shelves; they
unmount while taken over, so the scroll position and the search box reset (the
snooze/settle/override state lives in `localStorage` and is unaffected). If the
runtime does not hand the component a slot renderer, the shelves fail open
rather than blanking the column.

## Known limitations

- Browser-local state is per browser and profile origin; clearing site data drops settles, overrides, snoozes,
  and the filter. Settled state is not shared across devices.
- Workspace deletion and changes to the Host's workspace order remain in DSH.
- The shelf's own hover-button Archive is offered from Settled rows only. The shared right-click Session menu
  can archive a Working or Snoozed Session directly (and asks before stopping a running one).
- Search results are thread rows; matching snippets are not displayed, and archived Sessions are not searched.
- Session search respects the current workspace selection.
- Dragging sessions between shelves is unavailable.
