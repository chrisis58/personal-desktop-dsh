# @local/sidebar-compact

Compact sidebar chrome for the dsh web client: the large **New session** button
below the logo is hidden, and the global panel entries — **Plugins**,
**Automation tasks**, and any other plugin that registers one — are always one
click away in icon form.

- **Web build:** the entries are one row of icon-only buttons inside the
  expanded column; collapsing still hands over to the shell's own 56px rail.
- **Windows desktop shell:** the entries live in a permanent 56px rail outside
  the frame, beside the window caption, and stay there whether the sidebar is
  collapsed or not. A fullscreen right panel stops at the session column's
  right edge, or at the icon rail when the column is collapsed.

## How it is built

`client.js` installs the sidebar and Windows chrome styles and renders the rail.

- The stylesheet is installed through `ctx.effect` and removed when the bundle is disabled.
- Two `shell.overlay` entries render the desktop rail and caption history.
- `index.js` serves the desktop Mica installation action through the DSH Host.

### Why the rail is a component, not CSS on the shell's list

The shell renders its panel list inside `.scrollRegion`, which is a size query
container while the column is wide; layout containment makes it the containing
block for fixed descendants. The list therefore cannot be positioned out of the
column while the sidebar is expanded, and the rail has to be its own surface.
It reads `sidebar.panellist` metadata and uses the host's `sidebar.panel.icon`
factory for the corresponding glyphs. Older hosts can render the registered
component directly with `size` and `active`. Each button calls
`ctx.layout.selectPanel(id)`. A label that throws falls back to the panel id.

On the desktop shell the shell's own panel list is hidden, so the rail is the
only copy. It lists every registered panel in `order` sequence, independent of
the shell's pin/unpin state. The shell's **More** menu is not reproduced: it
listed unpinned panels (the rail shows them all) plus two plugin actions that
the Plugins panel already offers, so the rail carries neither.

Other plugins can add controls through `sidebarCompact.railAction` even when
there are no stock panels. The default rail scrolls between Home and the
account controls. Only a mounted rail reserves space or hides the host's
panel list. Navigation inside a custom workspace remains visible.

Entries are **draggable**: grab any panel icon or plugin control and drop it above
or below another one. A dimmed entry follows the pointer, the neighbour under it
shows the edge the drop would land on, and the new order is stored in
`localStorage` (`dsh.sidebar-compact.railOrder.v1`) so it survives a reload. Home
stays first — it is the rail's fixed anchor — and entries that appear later
(a newly installed panel, a new plugin control) append after the known ones
instead of disturbing the saved order.

The rail's first entry is **Home**: it returns to the Conversation view, which
the layout addresses as "no panel" (`ctx.layout.selectPanel(null)`), and is
marked current whenever no global panel is selected. A 0.5px
`--dsw-alias-border-l3` divider separates the rail from the column to its right,
the same divider the shell draws on its own sidebar column.

The rail fill and the corner behind the conversation follow the column state.
The default solid fills follow this sequence:
while the column is open the rail paints the sidebar's fill; once it is folded
the rail paints the conversation's base, and the frame behind the conversation's
rounded top-left corner paints that same base — otherwise the corner would show
a light wedge of sidebar fill right next to the rail. The rail's 0.5px divider
stays in both states as the only boundary marker. The caption's own corner keeps
the sidebar fill, matching the rest of the caption band.

The colour change runs with the movement, not after it: the strip starts fading
from the sidebar's tone to the conversation's base the moment the column starts
to slide, over the same 0.3s and the shell's own curve — the two read as one
movement. Expanding uses the same timing, so the strip is already matching the
sidebar sliding back in.

The frame's corner uses a **keyframe animation** for that delay instead of a
transition: the shell eases the column with its own `grid-template-columns`
transition on that very element, and any `transition` declaration there would
replace that lone property and turn the slide into an instant jump. The
animation leaves the shell's transition alone, holds the old tone during its
delay and settles on the new one.

The rail's foot holds the **account cluster**. It is not redrawn: the sidebar
foot's settings seat hosts the account menu in its launcher slot
(`settings.launcher`) — the avatar + name button — and the seat's row also holds
the connection chip. **The whole row** is pinned to `left: 10px; bottom: 10px` as
a `column-reverse` 36px stack, so the avatar keeps its own component, dropdown
(Settings, Contact us, Sign out) and aria state, and the chip keeps its
reconnect action above it. Pinning the row rather than clipping the seat to zero
height is what keeps every control in a normal fixed box — and reachable by
mouse. Because the row leaves the flow, the column's foot no longer reserves
room for it, so the session list still reaches the bottom. A collapsed column
hides its whole foot, so that subtree is kept rendered while the column is
collapsed.

The stylesheet targets these markers, never a hashed CSS-module class:

| Marker | What it addresses |
| --- | --- |
| `[data-sidebar-scrollport]` | the expanded content scrollport; present only while the column is wide |
| `[data-slot='sidebar.session.action']` | the slot outlet wrapping the New session button |
| `[data-sidebar-scrollport] > nav > :is(div, span) button` | a panel entry's control: Plugins/automation tasks are `div` entries, the More launcher's Menu anchor wrapper is a `span` |
| `[data-slot='sidebar'] nav` | the shell's panel list (hidden on the desktop shell) |
| `[data-sidebar-rail]` | this plugin's own rail markup |

### Width reservation

On Windows, 56px of left padding on `#root` gives the mounted rail real
layout width; the frame measures its own box, so the column solve simply runs in
the remaining width and nothing is covered. The padding does not depend on the
collapsed state, so the frame width never changes on a toggle and the shell
keeps its track easing.

The window caption is equally stable: the sidebar toggle is fixed at 12px in
both states, the New session button is gone, the back/forward pair follows the
toggle at 48px, and `--dsh-windows-menu-start` is pinned to 112px so the
Desktop-owned menus clear that pair in both states.

### Windows Mica

The DSH desktop main process supplies the native window backdrop. When the
preload adds `data-dsh-windows-mica` to the page, the same sidebar stylesheet
uses theme-colored fills that let 25% of the backdrop show through the expanded
left side and title bar. The conversation and the collapsed rail let 10% show
through. The rounded corner follows the rail, the divider stays visible, and
the title-bar fill fades into the stock fill ahead of the native window buttons.
The settings dialog extends its dimming into the title bar.

Windows builds without the marker and web builds use the standard theme fills.
The Mica rules share the rail and caption layout and ship with Sidebar Compact.

On a fresh Windows installation, install Sidebar Compact and open its
configuration on the Plugins page. Select **Apply Windows Mica**, then quit DSH
from the application menu, wait a few seconds, and open it again. When Windows
holds the archive open, a background helper finishes the replacement after DSH
releases it. On Windows 11 22H2 and later the installer recognizes the exact
DSH `0.3.0-rc.4` and `0.2.2-rc.5` archives listed in `mica-patch-data.js`.
It selects the patch by archive size and SHA-256 and checks the updated main
and preload scripts as well as the finished archive. Unknown builds stay
untouched. Backups and pending files belong to one release and must match
that same release before replacement.

The original archive is kept beside the application archive under
`resources/app.asar.sidebar-compact-<version>.bak`. The button can use a
fresh installation without any earlier backup. Reopening the configuration
shows whether the patch is ready to apply, waiting for a restart, or active.

To restore the stock application, quit DSH and replace `resources/app.asar`
with the backup from the same installation. A different release will need its
own verified patch data if it does not supply Mica natively. Never restore a
backup from another DSH version after an update.

Run `node --test tests/sidebar-compact-mica.test.mjs` from the workspace
root. Set `DSH_STOCK_ASAR` to an original archive or matching backup to
also exercise installation, recovery and syntax checks on temporary copies.
For the visual check, the root and frame must be transparent while the
desktop rail is mounted. With Mica enabled, check the expanded and folded
rail fills at 75% and 90% opacity respectively.

## Surface contracts

The three surfaces of the desktop shell are priority slots, so a plugin can
replace one without the others, and the built-in default loses to a deliberate
override:

| Surface | Slot | Kind | Default |
| --- | --- | --- | --- |
| Icon rail | `sidebarCompact.rail` | `single`, root | this plugin's Home + panel entries |
| Session column | `sidebarCompact.column` | `keyed` by main key | whatever occupies `sidebar.workspaces` — DSH's own workspace and session list, or a replacement such as `thread-shelves` |
| Main page | `main` (DSH) | `keyed` by panel id | the `conversation` key; every panel adds its own key |

**Rail.** Registering into `sidebarCompact.rail` replaces the rail's entries
wholesale (the 56px column, divider and hover chrome stay this plugin's); the
component receives `{ size }`.

**Session column.** A page registers the content it wants in the column, keyed by
its main key. While that page is active this plugin occupies
`sidebar.workspaces` at priority `-2000` (a lower priority wins a single slot)
and renders the registered component; when the page changes it disposes that
registration, and the column's previous occupant — the host's own list, or a
replacement plugin — is back. Nothing is registered while no page claims the key,
so the default is never disturbed. Switching between two owners replaces the
occupant even when both have registered columns. A column that throws releases
the outlet to the previous occupant. A new registration or another visit
after leaving the page can retry it.

**Main page.** The host's keyed `main` slot: each panel is its own key, which is
why the conversation stays the default page and a panel never has to "override"
it.

Registration snippets are in the plugin's own contract comments; a page that
wants both, the column content and the "this page owns the column" declaration,
registers into `sidebarCompact.column` and `sidebarCompact.page` with the same
key.

## Page contract: `sidebarCompact.page`

The session column belongs to the session view, so it is folded while a page
that does not own it is open. Two ways a page owns it:

1. **It is the conversation.** The layout binds a Session to the `conversation`
   main key only, and the column is the workspace and session browser, so that
   page always has something to show.
2. **It declares itself.** A custom main page that renders its own options in
   the session column registers a marker entry whose `id` is its main key:

```js
// inside the custom page's client plugin
ctx.slots.inject('sidebarCompact.page', () => ctx.slots.register(
  { name: 'sidebarCompact.page', id: 'my-page' }, // id = your `main` key
  () => null,
))
```

The slot is declared by this bundle's `shell.overlay` entry, is a root-scoped
`list`, and its entries are never rendered — they are declarations. With one
registered, that page is treated exactly like the conversation: entering it
opens the column (if it is folded and the sidebar has content), and leaving it
for an undeclared panel folds the column again.

The plugin measures the default `sidebar.workspaces` content while visible.
An empty default list stays folded. On a collapsed startup with no measurement,
a live workspace registration lets Home reopen the column. A page with its own
`sidebarCompact.column` can open independently of the session list, including
when the page declaration and content arrive in separate frames.

**Manual control wins.** `panelInfo`'s subscription sits on the whole layout
store, so a manual collapse or expand notifies it too. The plugin moves the
column on a page visit (including a panel already active at startup), a change
in the active page's column ownership, arrival of its column, or an explicit
Home request. Repeated layout notifications leave manual changes alone.

**The work waits for the next paint.** Measuring the column and toggling the
layout are both layout-heavy, so the plugin never runs them inside the click
that changes the page: the panel change paints first and the column follows on
the next frame. That keeps click-to-switch immediate.

**Home asks for the column.** Choosing Home selects the conversation and asks
for the column in the same deferred pass, so it reopens the column when the
shell still has it folded — including when Home is already the current page,
which produces no panel change at all. A narrow window keeps the shell's own
fold.

The current fold state is read from the frame's `data-sidebar-collapsed` marker,
so the same logic covers the 56px rail and the narrow-window drawer, and a frame
narrower than the layout's 1024px auto-collapse threshold keeps the shell's own
fold. If the user manually reopens the column while on a page that does not own
it, the plugin stops folding for that visit instead of fighting the user.

## Rail actions: `sidebarCompact.railAction`

Any plugin can put extra controls in the rail below the panels — the rail is the
one place outside the sidebar where a control stays visible in both column
states. Register a root-scoped list entry; the component renders its own control
and receives `{ size }` (the rail's 22px mark size):

```js
ctx.slots.inject('sidebarCompact.railAction', () => ctx.slots.register(
  { name: 'sidebarCompact.railAction', id: 'my-action', order: 10 },
  ({ size }) => React.createElement('button', {
    type: 'button',
    'aria-label': 'My action',
    onClick: () => { /* … */ },
  }, React.createElement('svg', { width: size, height: size, viewBox: '0 0 16 16' }, /* … */)),
))
```

The rail wraps the entry in its flex column, gives a plain `button` its 36px hit
target, hover/selected fill, focus ring and the hover label bubble
(`aria-label`), and orders entries by `order`. A control that is not a `button`
keeps its own styling — the rail only provides the slot and the label bubble
rule applies to `button`s.

This is the supported way to extend the rail. The shell's own More menu is a
different slot (`sidebar.panellist.actions`) owned by the sidebar, and its rows
cannot be rendered outside it — they expect the sidebar's own props and inject
face.

## Folding an entry into More

Right-click any panel or rail-action icon: a one-row context menu offers
**Move to More** (`收进「更多」`). The entry leaves the strip, and a **More**
button (three dots) appears at the foot of the list; it opens a menu of the
folded entries, each with the registration's own glyph and label. The menu hangs
off the button: its top edge lines up with the icon's top edge, so the first row
sits beside the mark. Near the foot of the window, where that would leave no
room, it opens upward instead of running off the screen; either way it caps its
own height so a long list scrolls rather than overflowing.
Selecting a folded panel opens it. Right-clicking a row in that menu offers to
put the entry back on the rail. Home is the rail's fixed anchor — the only way
back to the Conversation — so it cannot be folded.

Each row is a single surface: a folded panel row *is* the menu item, so hovering
paints one background and the glyph keeps the row's 8px inset. A folded rail
action renders its own control again, and that control is flattened inside the
menu (no size of its own, no background, no tooltip) — the row owns both the hit
area and the hover. The More button keeps its held background while the list is
open, so the trigger and the list read as one pair.

The fold is browser-local (`localStorage`, `dsh.sidebar-compact.railHidden.v1`)
and independent of the drag order: an entry keeps its position while it is
folded, and the More button only exists while at least one entry is folded.

Right-clicking a row *inside* the More list keeps that list open — the row you
right-clicked stays marked until you pick an action, so nothing disappears
before the choice is made. Choosing that action then closes both menus: moving
an entry back to the rail drops the one-row menu *and* the list, even when other
entries remain folded (the More button stays). A press elsewhere in the list
only drops the one-row menu; a press outside either menu closes both, as does
Escape.

## Caption history

The window caption carries a **back/forward pair** immediately after the
sidebar toggle: 48px, two 28px buttons, ahead of the Desktop-owned menus
(`--dsh-windows-menu-start` is pinned to 112px so the whole caption is stable
across folds). The pair walks the main-key history the layout exposes — the
Conversation (`null`) and every global panel — and disables itself at either
end. A move lands on the entry it targets, so the history subscription does not
record the move again, and forward entries are dropped once a new page is
visited.

The pair is desktop-only. History keeps up to 100 visits per plugin lifetime.
Back and Forward skip panels that the host can no longer select.

## Regression checks

Run `node --test tests/sidebar-compact.test.cjs` from the workspace root.
The offline suite models the slot registry, layout notifications and deferred
frames. It covers page changes, late registrations, recovery, navigation and
teardown. For a host upgrade, also check the following in a browser.

- With a short window and many panels, scroll to the final icon, move it
  into More, open it, and check that the connection and account controls work.
- Switch between two custom columns and Home. Confirm that the default
  session browser returns and an unrelated nested navigation remains visible.
- Check frame widths of 1023px and 1024px on web and Windows. Disable the
  plugin with a navigation pending and verify the host controls return.

## Known limitations (by design of the override)

- **History is page-level, not session-level.** The layout exposes the selected
  main key, so the caption's pair walks Home ↔ panels; switching sessions inside
  the Conversation is a different axis (the session seat) and is not recorded.
- **The desktop shell's caption has no New session button.** The sidebar's own
  caption control is the same `sidebar.session.action` outlet the expanded
  column hides, so it is hidden in both states there. Starting a session stays
  possible from the brand mark (with the column open) and from the shortcut.
- **The sidebar foot no longer shows the account row.** Its row is pinned to the
  rail's foot as the avatar + connection-chip cluster; the seat it left behind
  holds nothing, so the session list reaches the bottom. The chip stays icon-only
  (its text label is hidden; its accessible name and reconnect action remain),
  and the account dropdown still opens from the pinned avatar.
- **The shell's own More menu is not rendered in the rail.** It listed unpinned
  panels (the rail shows every panel already) plus two plugin actions the Plugins
  panel offers anyway, so the rail drops it and offers its own fold instead
  (right-click → *Move to More*). `sidebar.panellist.actions` rows from other
  plugins stay reachable only where the shell's own list renders — on the web. A
  plugin that wants a control in the rail should register into
  `sidebarCompact.railAction` instead. On the web the shell's hover unpin control
  is hidden, so pinning is not reachable while the bundle is on.
- **The rail order is browser-local and pointer-driven.** It is kept in
  `localStorage` (clearing site data resets it), Home is not reorderable, and
  there is no keyboard reordering — the same list is used by every window of
  the profile, so a reorder shows up after a reload.
- **The Windows rail reserves 56px.** The plugin checks the measured frame
  against the host's 1024px breakpoint. With only the rail taking space this
  corresponds to a 1080px window on Windows and 1024px on the web.
- **The host controls the reopened width.** Its public `toggleSidebar()`
  restores the host default width. A previous custom drag width can be lost.
- **The caption's 56px corner** keeps a `-webkit-app-region: drag` pseudo
  element so the window can still be dragged there; if the platform ignores the
  region on pseudo elements, that corner is not draggable (the sidebar toggle
  sits in it).
- **Plugin controls that decorate the New session row disappear with it.** The
  slot is an HOC layer around the row's content, so hiding the outlet also
  hides whatever an occupant adds there (for example a chat-import trigger).
  No such bundle is installed in this profile.
- **macOS loses the in-column New session entry point.** On darwin the brand
  row is a window-drag surface, not a New session button, and the header seat
  that carries the control is mounted only while the column is hidden. Use the
  keyboard shortcut or turn the bundle off.
- **A non-Chromium browser without `:has()`** keeps the compact row but no
  longer hides the New session bar.

Turning the bundle off in **Plugins** removes the stylesheet, releases slots
and subscriptions, and cancels pending frame work. A wide column folded by
the plugin reopens on disable if still folded. A manually folded column stays
folded. Disabling the layout does not undo a separately installed Mica patch.
