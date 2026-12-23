# @local/surface-tint

Adds a faint wash to the DSH session sidebar and main content area. Each
theme uses four wallpaper colors across each surface. Light mode moves
from rose through mist green and mint to pale aqua. Dark mode moves through
indigo and deep blue into the wallpaper's charcoal edge.

In the Windows desktop layout, the title bar, expanded session sidebar, and
icon rail sample one gradient at window coordinates. The title bar softens
the color toward its upper edge and fades it out ahead of the native window
buttons.

The main content and docked right sidebar sample a separate faint gradient.
The frame behind the conversation's rounded corner samples the left gradient
while the sidebar is open. When the sidebar folds, the frame and icon rail
join the main gradient. The conversation, Files, and task manager pages let
that gradient show through their large surfaces. The sticky Plugins header
samples the same gradient and keeps its opaque fill.
`client.js` installs the stylesheet once, and CSS handles layout, menu and
theme changes.

Settings → General lets you choose a diagonal wash, corner glow, or a mix of
the two across the left and main areas. The strength sliders adjust the two
groups independently from 0% to 100%, with defaults of 12% and 7%. DSH
remembers these choices in its local browser storage.
