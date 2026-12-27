/**
 * Compact sidebar navigation — browser half.
 *
 * Two surfaces, one idea: the global panel entries (Plugins, Automation tasks,
 * and any other plugin that registers one) are always one click away, and the
 * big New session bar under the logo is gone.
 *
 *  - Web build: the New session bar is hidden and the panel rows become one row
 *    of icon-only buttons inside the expanded column. Collapsing still hands
 *    over to the shell's own 56px rail.
 *  - Windows desktop shell: the same entries live in a permanent 56px rail
 *    outside the frame, so they stay put whether the column is collapsed or
 *    not. The shell's own panel list is hidden there to avoid a second copy.
 *
 * Why the desktop rail is a component rather than CSS on the shell's list: the
 * list sits inside .scrollRegion, which is a size query container while the
 * column is wide, and layout containment makes it the containing block for
 * fixed descendants. The rail therefore cannot be positioned out of the column
 * with CSS, so it renders in the frame-wide overlay layer (shell.overlay) and
 * draws the panel registrations' own icon components — no icon is redrawn here.
 */
window.__ModuleLoader__.load({
  id: '@local/sidebar-compact',
  factory(require) {
    const NS = 'sidebarCompact'

    // Keys of the rail's own locale namespace; the panel labels come from the
    // registrations themselves.
    const LOCALE = {
      zh: {
        'rail.label': '全局面板', 'rail.home': '主页', 'history.label': '页面历史', 'history.back': '后退', 'history.forward': '前进', 'more.label': '更多', 'more.hide': '收进「更多」', 'more.show': '移出「更多」',
        'mica.apply': '应用 Windows Mica', 'mica.checking': '正在检查 DSH 安装…', 'mica.applying': '正在备份并应用 Mica…',
        'mica.ready': '已匹配受支持的 DSH 安装包。应用后请完全退出 DSH 并重新打开。',
        'mica.active': 'Mica 已生效。左侧和标题栏 25%，主会话和收起的窄栏 10%。',
        'mica.installed': '已应用。请从应用菜单完全退出 DSH，再重新打开。',
        'mica.pending': '补丁已就绪。请完全退出 DSH，等几秒后再打开。',
        'mica.unsupported': 'Mica 仅支持 DSH 0.4.0-rc.1 的原版安装包，当前安装包不匹配。',
        'mica.unavailable': '当前窗口无法应用 Mica。请在受支持的 Windows 桌面版打开配置。',
        'mica.host-missing': 'Mica 安装服务尚未加载。刚安装或更新插件时，请从应用菜单完全退出 DSH，再重新打开。',
        'mica.host-rejected': 'DSH 拒绝了 Mica 安装请求。请重新打开客户端后再试。',
        'mica.locked': '无法写入 DSH 安装目录。请检查目录权限或等待 DSH 更新完成后重试。',
        'mica.changed': '检查期间 DSH 安装包发生了变化。请重新打开配置后再试。',
        'mica.error': '应用失败。请检查安装目录权限、剩余空间和 Mica 备份，再重试。',
      },
      en: {
        'rail.label': 'Panels', 'rail.home': 'Home', 'history.label': 'Page history', 'history.back': 'Back', 'history.forward': 'Forward', 'more.label': 'More', 'more.hide': 'Move to More', 'more.show': 'Move back to the rail',
        'mica.apply': 'Apply Windows Mica', 'mica.checking': 'Checking the DSH installation…', 'mica.applying': 'Backing up and applying Mica…',
        'mica.ready': 'Supported DSH installation detected. After applying, quit DSH completely and open it again.',
        'mica.active': 'Mica is active. 25% on the left and title bar, 10% on the conversation and folded rail.',
        'mica.installed': 'Applied. Quit DSH from the app menu and open it again.',
        'mica.pending': 'Ready to apply. Quit DSH completely, then wait a few seconds before opening it again.',
        'mica.unsupported': 'Mica requires the original DSH 0.4.0-rc.1 desktop build. This installation does not match.',
        'mica.unavailable': 'To apply Mica, open this configuration in the supported Windows desktop app.',
        'mica.host-missing': 'The Mica installation service has not loaded. After installing or updating the plugin, quit DSH from the app menu and open it again.',
        'mica.host-rejected': 'DSH refused the Mica installation request. Reopen the desktop app and try again.',
        'mica.locked': 'DSH could not write the patch. Check the installation directory permissions or wait for an ongoing DSH update.',
        'mica.changed': 'The DSH installation changed during the check. Reopen this configuration before trying again.',
        'mica.error': 'Application failed. Check directory permissions, free space, and the Mica backup, then try again.',
      },
      ja: {
        'rail.label': 'パネル', 'rail.home': 'ホーム', 'history.label': 'ページ履歴', 'history.back': '戻る', 'history.forward': '進む', 'more.label': 'その他', 'more.hide': '「その他」へ移動', 'more.show': 'レールに戻す',
      },
      es: {
        'rail.label': 'Paneles', 'rail.home': 'Inicio', 'history.label': 'Historial', 'history.back': 'Atrás', 'history.forward': 'Adelante', 'more.label': 'Más', 'more.hide': 'Mover a Más', 'more.show': 'Devolver a la barra',
      },
      fr: {
        'rail.label': 'Panneaux', 'rail.home': 'Accueil', 'history.label': 'Historique', 'history.back': 'Précédent', 'history.forward': 'Suivant', 'more.label': 'Plus', 'more.hide': 'Déplacer vers Plus', 'more.show': 'Remettre dans la barre',
      },
      de: {
        'rail.label': 'Bereiche', 'rail.home': 'Start', 'history.label': 'Verlauf', 'history.back': 'Zurück', 'history.forward': 'Vorwärts', 'more.label': 'Mehr', 'more.hide': 'Nach Mehr verschieben', 'more.show': 'Zurück in die Leiste',
      },
      ru: {
        'rail.label': 'Панели', 'rail.home': 'Главная', 'history.label': 'История', 'history.back': 'Назад', 'history.forward': 'Вперёд', 'more.label': 'Ещё', 'more.hide': 'Переместить в «Ещё»', 'more.show': 'Вернуть на панель',
      },
      pt: {
        'rail.label': 'Painéis', 'rail.home': 'Início', 'history.label': 'Histórico', 'history.back': 'Voltar', 'history.forward': 'Avançar', 'more.label': 'Mais', 'more.hide': 'Mover para Mais', 'more.show': 'Devolver à barra',
      },
    }

    // The stylesheet is one String.raw template: never write a backtick or
    // `${` inside it (a stray backtick ends the literal and turns the rest
    // into code, which fails at load time without a syntax error).
    const CSS = String.raw`
/* ------------------------------------------------------------------ *
 * 1. New session bar: hidden while the column shows expanded content.
 *
 * The outlet is the HOC layer around the button the shell passes in; hiding
 * the outlet removes the button without touching the shell.
 *
 * On the desktop shell the same outlet also feeds the caption's New session
 * control once the column is collapsed, so it is hidden there in both states:
 * the rail's Home, the brand mark and the shortcut keep the action. Elsewhere
 * the rule stays tied to the expanded column, so the 56px rail keeps the icon
 * the shell ships.
 * ------------------------------------------------------------------ */
html[data-windows-titlebar]:has([data-sidebar-history]) [data-slot='sidebar.session.action'],
html:has([data-sidebar-scrollport]) [data-slot='sidebar.session.action'] {
  display: none !important;
}

/* The emptied row must not keep the caption-mode gap above it. */
html:has([data-sidebar-scrollport]) div:has(> [data-slot='sidebar.session.action']) {
  margin: 0 !important;
}

/* ------------------------------------------------------------------ *
 * 2. Web build: one horizontal row of icon-only panel entries inside
 *    the expanded column.
 *
 * The list is a column of 32px labelled rows; it becomes a row of 36px hit
 * targets. 2px of leading padding puts the icon centres on x=28, the same axis
 * as the brand mark. Extra panel registrations wrap to a second line instead of
 * being clipped by the scrollport. (The desktop rail, which has no labels at
 * all, draws the same marks larger; see section 4.)
 * ------------------------------------------------------------------ */
html:not([data-windows-titlebar]) [data-sidebar-scrollport] > nav {
  flex-direction: row !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 6px !important;
  padding-left: 2px !important;
}

[data-sidebar-scrollport] > nav > :is(div, span) {
  flex: none !important;
  border-inline-width: 0 !important;
}

[data-sidebar-scrollport] > nav > :is(div, span) button {
  position: relative !important;
  flex: none !important;
  width: 36px !important;
  min-width: 36px !important;
  height: 36px !important;
  min-height: 36px !important;
  margin: 0 !important;
  padding: 0 !important;
  gap: 0 !important;
  border: 0 !important;
  border-radius: var(--dsw-radius-md) !important;
  justify-content: center !important;
}

[data-sidebar-scrollport] > nav > :is(div, span) button > span:first-child svg {
  width: 18px !important;
  height: 18px !important;
}

/* The label is the span after the glyph; the accessible name stays on the button. */
[data-sidebar-scrollport] > nav > :is(div, span) button > span + span {
  display: none !important;
}

/* The pin control only exists on hover and would land on top of the icon. */
[data-sidebar-scrollport] > nav > div > button ~ button {
  display: none !important;
}

/* ------------------------------------------------------------------ *
 * 3. Names while the labels are hidden: the shell's tooltip is disabled
 *    while the column is wide, so the button label is drawn here in the
 *    shell tooltip's own typography. Left-aligned under the button
 *    because the scrollport clips horizontal overflow.
 * ------------------------------------------------------------------ */
[data-sidebar-scrollport] > nav > :is(div, span) button::after {
  content: attr(aria-label);
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 100;
  display: block;
  max-width: 150px;
  overflow: hidden;
  box-sizing: border-box !important;
  padding: 3px 7px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-tooltip-bg);
  color: var(--dsw-alias-tooltip-label);
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 80ms var(--ds-ease-in-out);
}

[data-sidebar-scrollport] > nav > :is(div, span) button:hover::after {
  opacity: 1;
  transition-delay: 320ms;
}

/* Keyboard focus is already deliberate: show the name at once. */
[data-sidebar-scrollport] > nav > :is(div, span) button:focus-visible::after {
  opacity: 1;
  transition-delay: 0s;
}

/* The open More menu already names the panels it lists. */
[data-sidebar-scrollport] > nav > :is(div, span) button[aria-expanded='true']::after {
  opacity: 0 !important;
}

@media (prefers-reduced-motion: reduce) {
  [data-sidebar-scrollport] > nav > :is(div, span) button::after {
    transition: none;
  }
}

/* ------------------------------------------------------------------ *
 * 4. Windows desktop shell: a permanent 56px rail outside the frame.
 *
 * The frame measures its own box, so reserving the strip from the root just
 * gives the column solve 56px less width; nothing is covered and the width
 * never changes with the column state, so the shell keeps its track easing.
 *
 * The shell's own panel list is hidden here: the rail is the only copy. The
 * caption's drag strip starts at the frame, so the 56px corner gets its own
 * drag surface (the sidebar toggle sits above it and keeps its clicks).
 * ------------------------------------------------------------------ */
/* Keep the mounted-rail guard at zero specificity so Mica can clear this fill. */
html[data-windows-titlebar]:where(:has([data-sidebar-rail])) #root {
  --sidebar-compact-rail-width: 56px;
  box-sizing: border-box;
  padding-left: var(--sidebar-compact-rail-width);
  background: var(--dsw-specific-sidebar-fill);
}

/* DSH anchors the fullscreen panel to the right and sizes it from the
   viewport. Its sidebar width covers only the column inside the frame. */
html[data-windows-titlebar]:has([data-sidebar-rail]) #root
[data-rightbar-col] [data-sidebar-right-panel='fullscreen'] {
  max-width: calc(100vw - var(--sidebar-compact-rail-width) - var(--dsh-windows-sidebar-width, 0px));
}

/* Use the destination width for the transcript while the shell eases its
   tracks. Otherwise each intermediate width can rewrap the entire history.
   The native grid, composer, width preference and drawer retain their layout. */
@media (prefers-reduced-motion: no-preference) {
  html[data-windows-titlebar]:has([data-sidebar-rail])
  [data-animating][data-rightbar-collapsed]:not([data-sidebar-drawer]):not([data-dragging])
  [data-slot="main.conversation"] [data-conversation-content]:not([data-conversation-variant="embedded"]) {
    --dsh-conversation-column-width: calc(100dvw - var(--sidebar-compact-rail-width) - var(--dsh-windows-sidebar-width)) !important;
    width: var(--dsh-conversation-column-width);
    align-self: center;
  }
}

html[data-windows-titlebar]:has([data-sidebar-rail]) #root::before {
  content: '';
  position: fixed;
  inset: 0 auto auto 0;
  width: var(--sidebar-compact-rail-width);
  height: var(--dsh-windows-titlebar-height, 40px);
  -webkit-app-region: drag;
}

/* The caption stays put while the column folds. Its toggle is fixed at 12px in
   both states, and the two history buttons follow it at 48px, so this offset is
   the constant end of the cluster; the shell only widened it for controls this
   bundle removes. */
html[data-windows-titlebar]:has([data-sidebar-history]) {
  --dsh-windows-menu-start: 112px !important;
}

/* Back/forward live in the caption, right after the sidebar toggle and ahead of
   the Desktop-owned menus. 28px controls, the caption's own radius and ink. */
[data-sidebar-history] {
  position: fixed;
  top: calc((var(--dsh-windows-titlebar-height, 40px) - 28px) / 2);
  left: 48px;
  z-index: 30;
  display: flex;
  gap: 2px;
  -webkit-app-region: no-drag;
}

[data-sidebar-history] button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}

[data-sidebar-history] button:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-sidebar-history] button:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

[data-sidebar-history] button:disabled {
  color: var(--dsw-alias-label-tertiary);
  opacity: 0.45;
  cursor: default;
}

html[data-windows-titlebar]:has([data-sidebar-rail]) [data-sidebar-scrollport] > nav {
  display: none !important;
}

[data-sidebar-rail] {
  position: fixed;
  top: calc(var(--dsh-windows-titlebar-height, 40px));
  bottom: 0;
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: var(--sidebar-compact-rail-width);
  padding: 8px 0;
  box-sizing: border-box;
  /* The strip paints the surface it sits next to: the sidebar's fill while the
     column is open, the conversation's base while it is folded, so the rail
     never reads as a separate band beside the content. */
  background: var(--dsw-specific-sidebar-fill);
  transition: background-color 0.3s var(--ds-ease-in-out, ease) 0s;
  /* The strip itself is transparent furniture: only its buttons take clicks,
     so anything pinned behind it (the account cluster below the buttons) stays
     reachable. */
  pointer-events: none;
}

/* The colour change runs with the column, not after it: the strip starts
   fading to the conversation's tone the moment the column starts to slide,
   over the same 0.3s and curve, so the two read as one movement. Expanding
   uses the same timing, so the strip is already matching the sidebar sliding
   in. */
html[data-windows-titlebar]:has([data-sidebar-rail]):has([data-sidebar-collapsed]) [data-sidebar-rail] {
  background: var(--dsw-alias-bg-base);
}

/* The conversation keeps its rounded top-left corner, and the frame behind that
   corner would otherwise show the sidebar's fill next to the rail's base. While
   the column is folded, the frame paints the same base, so only the rail's own
   divider marks the boundary.
 *
 * The delayed swap is a keyframe animation, not a transition: the shell eases
 * the column with its own grid-template-columns transition on this very
 * element, and declaring a transition here would replace that lone property and
 * turn the slide into a jump. An animation leaves the transition untouched,
 * holds the old tone through its 0.3s delay and then settles on the new one. */
@keyframes sidebar-compact-frame-fold {
  from { background-color: var(--dsw-specific-sidebar-fill); }
  to { background-color: var(--dsw-alias-bg-base); }
}

html[data-windows-titlebar]:has([data-sidebar-rail]) [data-sidebar-collapsed] {
  background-color: var(--dsw-alias-bg-base);
  animation: sidebar-compact-frame-fold 0.1s linear 0.3s both;
}

/* The divider stops short of both ends instead of fencing the whole rail. */
[data-sidebar-rail]::after {
  content: '';
  position: absolute;
  top: 12px;
  bottom: 12px;
  right: 0;
  width: 0.5px;
  background: var(--dsw-alias-border-l3);
  pointer-events: none;
}

/* Leave 80px for the pinned connection chip and account button. Only
   entries scroll. Home, the divider and the account cluster stay put. */
[data-sidebar-rail-scroll] {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-height: 0;
  margin-bottom: 80px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  pointer-events: auto;
}

[data-sidebar-rail-scroll] > * {
  flex-shrink: 0;
}

/* Right-click folds a rail entry into the More menu; the More button lists
   whatever was folded there. Both menus are fixed-position furniture that opens
   beside the strip, so they opt back into pointer events. */
[data-sidebar-rail] [data-sidebar-rail-more-wrap] {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 4px;
  pointer-events: auto;
}

/* The trigger reads as held while its list is open, so the pair looks joined. */
[data-sidebar-rail] [data-sidebar-rail-more][aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-sidebar-rail] [data-sidebar-rail-more-menu],
[data-sidebar-rail] [data-sidebar-rail-menu] {
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: min(176px, 100vw - 64px);
  max-width: calc(100vw - 64px);
  max-height: 60vh;
  overflow-y: auto;
  box-sizing: border-box;
  padding: 4px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base));
  box-shadow: var(--dsw-shadow-md, 0 8px 24px rgb(0 0 0 / 0.18));
  pointer-events: auto;
}

[data-sidebar-rail] [data-sidebar-rail-menu] {
  position: fixed;
  z-index: 41;
}

[data-sidebar-rail] [data-sidebar-rail-more-menu] {
  position: fixed;
  left: 52px;
}

[data-sidebar-rail] [data-sidebar-rail-more-row],
[data-sidebar-rail] [data-sidebar-rail-more-item],
[data-sidebar-rail] [data-sidebar-rail-menu-item] {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  margin: 0;
  padding: 0 8px;
  box-sizing: border-box;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  text-align: start;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
}

[data-sidebar-rail] [data-sidebar-rail-more-row]:hover,
[data-sidebar-rail] [data-sidebar-rail-more-row][data-active],
[data-sidebar-rail] [data-sidebar-rail-more-row][data-context],
[data-sidebar-rail] [data-sidebar-rail-menu-item]:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}

/* A menu row is the only interactive surface inside a menu. Rail actions render
   their own control again here, and that control must stay flat: otherwise it
   paints a second hover layer on top of the row and its own padding shifts the
   glyph off the row's rhythm. Rows themselves are buttons, so they are exempt. */
[data-sidebar-rail] :is([data-sidebar-rail-more-menu], [data-sidebar-rail-menu]) button:not([data-sidebar-rail-more-row]):not([data-sidebar-rail-menu-item]) {
  position: static;
  flex: none;
  width: auto;
  height: auto;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: inherit;
}

[data-sidebar-rail] :is([data-sidebar-rail-more-menu], [data-sidebar-rail-menu]) button:not([data-sidebar-rail-more-row]):not([data-sidebar-rail-menu-item]):hover,
[data-sidebar-rail] :is([data-sidebar-rail-more-menu], [data-sidebar-rail-menu]) button:not([data-sidebar-rail-more-row]):not([data-sidebar-rail-menu-item])[data-active] {
  background: transparent;
}

[data-sidebar-rail] :is([data-sidebar-rail-more-menu], [data-sidebar-rail-menu]) button::after {
  content: none;
}

[data-sidebar-rail] [data-sidebar-rail-more-label] {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
}

[data-sidebar-rail] [data-sidebar-rail-more-action] {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}

/* Menu rows are not rail buttons: smaller glyphs, no hover label. */
[data-sidebar-rail] [data-sidebar-rail-more-menu] [data-sidebar-rail-glyph] svg {
  width: 16px !important;
  height: 16px !important;
}

[data-sidebar-rail] [data-sidebar-rail-more-menu] [data-sidebar-rail-more-action] button[aria-label] {
  width: 100%;
  justify-content: flex-start;
  gap: 8px;
}

[data-sidebar-rail] [data-sidebar-rail-more-action] button[aria-label]::after {
  content: attr(aria-label);
  position: static;
  display: block;
  opacity: 1;
  color: inherit;
  background: transparent;
  padding: 0;
}

/* Drag-to-reorder: the held entry dims, the hovered neighbour shows the edge
   the drop would land on. */
[data-sidebar-rail] [data-rail-dragging] {
  opacity: 0.4;
}

[data-sidebar-rail] [data-rail-drop='before'] {
  box-shadow: inset 0 2px 0 var(--dsw-alias-state-business-primary);
}

[data-sidebar-rail] [data-rail-drop='after'] {
  box-shadow: inset 0 -2px 0 var(--dsw-alias-state-business-primary);
}
/* Extra rail entries other plugins register. The rail supplies the hit target,
   the hover/focus chrome and the hover label; the registrant renders the
   control inside. */
[data-sidebar-rail] [data-sidebar-rail-action] {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  pointer-events: auto;
}

/* A little air between Home and the panel entries. */
[data-sidebar-rail] [data-sidebar-rail-home] {
  margin-bottom: 4px;
}

[data-sidebar-rail] button {
  position: static;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  pointer-events: auto;
}

[data-sidebar-rail] button:hover,
[data-sidebar-rail] button[data-active] {
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-sidebar-rail] button:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

[data-sidebar-rail] [data-sidebar-rail-glyph] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* A larger mark than the shell's 18px rows: the rail is icon-only, so the
   glyph carries the whole identity of the entry. */
[data-sidebar-rail] [data-sidebar-rail-glyph] svg {
  width: 22px !important;
  height: 22px !important;
}

/* DSH sets non-scaling strokes on shared symbols. Pass the width through
   <use> only for the two 22px rail buttons, leaving More and other uses at 1. */
[data-sidebar-rail] button:is([data-rail-key='panel:plugins'], [data-rail-key='panel:schedules']) [data-sidebar-rail-glyph] {
  --sidebar-compact-icon-stroke: 1.6px;
}
:where(symbol#dsw-icon-plugin-pinwheel-outline-regular, symbol#dsw-icon-clock-outline-regular)[stroke-width='1'] {
  stroke-width: var(--sidebar-compact-icon-stroke, 1);
}

/* Rail tooltip: to the right of the icon, in the shell tooltip's typography. */
[data-sidebar-rail] button::after {
  content: attr(aria-label);
  position: absolute;
  /* The fixed rail is the containing block, outside the scroller. The
     flex button supplies the vertical static position of its label. */
  left: 58px;
  z-index: 100;
  display: block;
  max-width: 180px;
  overflow: hidden;
  box-sizing: border-box;
  padding: 3px 7px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-tooltip-bg);
  color: var(--dsw-alias-tooltip-label);
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 80ms var(--ds-ease-in-out);
}

[data-sidebar-rail] button:hover::after {
  opacity: 1;
  transition-delay: 320ms;
}

[data-sidebar-rail] button:focus-visible::after {
  opacity: 1;
  transition-delay: 0s;
}

@media (prefers-reduced-motion: reduce) {
  [data-sidebar-rail] button::after {
    transition: none;
  }
}

/* ------------------------------------------------------------------ *
 * 5. Windows desktop shell: the account cluster joins the rail's foot.
 *
 * The sidebar foot hosts the settings seat; the account menu occupies its
 * launcher slot (settings.launcher) as an avatar + name button, and the seat's
 * row also holds the connection chip. The whole row is pinned here as the
 * rail's foot cluster, so the avatar keeps its own component, menu and aria
 * state and the chip keeps its reconnect action. Pinning the row — instead of
 * clipping the seat to zero height — keeps every control in a normal fixed
 * box, which is what makes it hit-testable.
 * ------------------------------------------------------------------ */
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] > div {
  position: fixed;
  left: 10px;
  bottom: 10px;
  z-index: 32;
  /* The collapsed swap hides the foot around this row; visibility is inherited,
     so pin it here as well as keeping the foot displayed. */
  visibility: visible !important;
  display: flex !important;
  flex-direction: column-reverse !important;
  align-items: center !important;
  gap: 6px !important;
  width: 36px !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* The launcher outlet and the chip both shrink to the rail's 36px column. */
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] > div > * {
  flex: none !important;
  margin-inline: 0 !important;
}

/* Account trigger: icon-only 36x36, the rail's own hit target. */
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] [data-slot='settings.launcher'] button[aria-haspopup] {
  width: 36px !important;
  height: 36px !important;
  padding: 0 !important;
  gap: 0 !important;
  border-inline: 0 !important;
  justify-content: center !important;
}

/* Keep the mark, drop its name. */
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] [data-slot='settings.launcher'] button > span:not(:first-child) {
  display: none !important;
}

/* The connection chip rides above the avatar, icon-only. */
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] > div > button:not([aria-haspopup]),
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] > div > [role='status'] {
  width: 36px !important;
  height: 28px !important;
  padding: 0 !important;
  column-gap: 0 !important;
  justify-content: center !important;
}

html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] > div > button:not([aria-haspopup]) > span:not(:first-child),
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar.settings'] > div > [role='status'] > span:not(:first-child) {
  display: none !important;
}

/* The pinned row lives inside the sidebar's foot. The shell hides that foot as
   soon as the column is collapsed, and it also fades its children out and the
   foot back in while swapping to the collapsed layout — the avatar would blink
   through all of that. Keep the foot displayed and opaque at all times: the row
   is pinned out of flow, so the foot itself holds nothing visible. */
html[data-windows-titlebar]:has([data-sidebar-rail]) [data-slot='sidebar'] > div > div:has(> div > [data-slot='sidebar.settings']) {
  display: flex !important;
  opacity: 1 !important;
  animation: none !important;
  transition: none !important;
}
/* Windows Mica surfaces share the rail and window-caption geometry above. */
html[data-dsh-windows-mica],
html[data-dsh-windows-mica] body {
  background-color: transparent;
}

html[data-dsh-windows-mica] #root {
  --dsh-mica-side-fill: color-mix(in srgb, var(--dsw-specific-sidebar-fill) 75%, transparent);
  --dsh-mica-main-fill: color-mix(in srgb, var(--dsw-alias-bg-base) 90%, transparent);
  --dsh-mica-buttons: clamp(
    0px,
    calc(env(titlebar-area-x, 0px) + env(titlebar-area-width, 100dvw) - 16px),
    calc(100dvw - 168px)
  );
  --dsh-mica-fade: max(0px, calc(var(--dsh-mica-buttons) - 100px));
  background-color: transparent;

  &::before,
  & :has(> [data-shell-overlay])::before {
    background-color: transparent;
    background-image: var(--dsh-mica-settings-scrim, none), linear-gradient(
      to right,
      var(--dsh-mica-side-fill) var(--dsh-mica-fade),
      var(--dsw-specific-sidebar-fill) var(--dsh-mica-buttons)
    );
    background-size: 100dvw 100%;
    background-repeat: no-repeat;
    background-position: 0 0;
  }

  & :has(> [data-shell-overlay] [data-sidebar-rail])::before {
    background-position-x: -56px;
  }

  & :has(> [data-shell-overlay]) {
    --dsh-mica-rail-fill: var(--dsh-mica-side-fill);
    background-color: transparent;

    &[data-sidebar-collapsed] {
      --dsh-mica-rail-fill: var(--dsh-mica-main-fill);
      animation-name: none;
    }

    /* The small area revealed by the rounded main column follows the rail. */
    &::after {
      --dsh-mica-radius: var(--dsh-windows-content-radius, 16px);
      content: '';
      grid-area: 1 / 2;
      align-self: start;
      justify-self: start;
      width: var(--dsh-mica-radius);
      height: var(--dsh-mica-radius);
      background-image: radial-gradient(
        circle at bottom right,
        transparent calc(var(--dsh-mica-radius) - 0.5px),
        var(--dsh-mica-rail-fill) var(--dsh-mica-radius)
      );
      pointer-events: none;
    }

    & > :has(> [data-slot="sidebar"]) {
      background-color: var(--dsh-mica-side-fill);

      & > [data-slot="sidebar"] > div:only-child {
        background-color: transparent;
      }
    }

    & > [data-shell-overlay] [data-sidebar-rail] {
      background-color: var(--dsh-mica-rail-fill);
    }

    & > :has(> * > [data-slot="main"]) {
      background-color: var(--dsh-mica-main-fill);

      & [data-slot="main.conversation"] > [data-phase] {
        background-color: transparent;
      }
    }

    & > [data-rightbar-col] {
      background-color: var(--dsw-specific-sidebar-fill);
    }

    &[data-sidebar-collapsed] > [data-rightbar-col] {
      background-color: var(--dsw-alias-bg-base);
    }
  }
}

html[data-dsh-windows-mica] body:not([data-sidebar-compact-caption-dimmed]):has(> [role="presentation"] > [data-shortcut-modal="settings"][role="dialog"]) #root {
  --dsh-mica-settings-scrim: linear-gradient(
    to right,
    var(--dsw-alias-bg-mask-1) var(--dsh-mica-fade),
    transparent var(--dsh-mica-buttons)
  );
}

html[data-dsh-windows-mica] body[data-sidebar-compact-caption-dimmed] #root {
  --dsh-mica-settings-scrim: linear-gradient(var(--dsw-alias-bg-mask-1), var(--dsw-alias-bg-mask-1));
}

html[data-dsh-windows-mica] body[data-sidebar-compact-caption-dimmed] > [data-sidebar-compact-caption-palette] {
  background-color: var(--dsh-mica-caption-button-fill) !important;
  color: var(--dsh-mica-caption-button-symbol) !important;
}

.dsh-mica-install {
  display: grid;
  justify-items: start;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
}

.dsh-mica-install button {
  padding: 5px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: inherit;
}

.dsh-mica-install button:enabled {
  cursor: pointer;
}

.dsh-mica-install button:enabled:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}

.dsh-mica-install button:disabled,
.dsh-mica-install p {
  color: var(--dsw-alias-label-secondary);
}

.dsh-mica-install p {
  margin: 0;
  font-size: 0.9em;
}

`

    /** Desktop navigation. The web shell still owns its panel buttons. */
    function createRail(ctx, faces) {
      const React = require('react')
      const h = React.createElement
      const { useEffect, useState } = React

      const rowsOf = (name) => ctx.slots.entriesOfSlot(name)
        .filter(entry => typeof entry.options.id === 'string' && entry.options.id !== '')
        .map(entry => ({ entry, order: entry.options.order ?? 0, id: entry.options.id }))
        .sort((a, b) => a.order - b.order)

      const labelOf = (entry) => {
        try {
          const raw = entry.options.label
          const text = typeof raw === 'function' ? raw() : raw
          if (typeof text === 'string' && text.trim()) return text
        } catch (error) {
          console.warn('sidebar-compact: panel label unavailable', error)
        }
        return entry.options.id
      }

      // Older shells have no factory renderer. Isolate directly rendered
      // components and allow a fresh registration to recover after a crash.
      class GlyphBoundary extends React.Component {
        constructor(props) {
          super(props)
          this.state = { failed: false, entry: props.entry }
        }

        static getDerivedStateFromProps(props, state) {
          return props.entry === state.entry ? null : { failed: false, entry: props.entry }
        }

        static getDerivedStateFromError() {
          return { failed: true }
        }

        componentDidCatch(error) {
          console.error('sidebar-compact: rail entry failed to render', error)
        }

        render() {
          return this.state.failed ? this.props.fallback ?? null : this.props.children
        }
      }

      /** Outline home glyph, drawn to sit beside the shell's own outline icons. */
      const HomeGlyph = () => h('svg', {
        width: 22, height: 22, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
      },
      h('path', {
        d: 'M2.6 7.7 8 3l5.4 4.7', stroke: 'currentColor', strokeWidth: 1.4,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M4.5 6.9v6.3h7V6.9', stroke: 'currentColor', strokeWidth: 1.4,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M6.7 13.2v-2.9h2.6v2.9', stroke: 'currentColor', strokeWidth: 1.4,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }))

      /** The More mark: three dots, the rail's only non-plugin glyph. */
      function MoreGlyph() {
        return h('svg', {
          viewBox: '0 0 16 16', width: 16, height: 16, fill: 'currentColor', 'aria-hidden': 'true',
        },
        h('circle', { cx: 3.4, cy: 8, r: 1.4 }),
        h('circle', { cx: 8, cy: 8, r: 1.4 }),
        h('circle', { cx: 12.6, cy: 8, r: 1.4 }))
      }

      /* ---- browser-local drag order and Move to More preferences -------- */
      const ORDER_KEY = 'dsh.sidebar-compact.railOrder.v1'
      const HIDDEN_KEY = 'dsh.sidebar-compact.railHidden.v1'
      const readKeys = key => {
        try {
          const raw = window.localStorage.getItem(key)
          const parsed = raw === null ? null : JSON.parse(raw)
          return Array.isArray(parsed) ? parsed.filter(entry => typeof entry === 'string') : []
        } catch {
          return []
        }
      }
      const writeKeys = (key, list) => {
        try {
          window.localStorage.setItem(key, JSON.stringify(list))
        } catch {
          // Private mode or a full quota: keep the preference in memory.
        }
      }

      /** Set while a drop is being applied, so the trailing click is ignored. */
      let lastDropAt = 0

      return function PanelRail({ t, renderFactorySlot, renderSlot }) {
        const [, bump] = useState(0)
        const active = React.useSyncExternalStore(faces.subscribePanel, faces.activePanel)
        const [order, setOrder] = useState(() => readKeys(ORDER_KEY))
        const [dragKey, setDragKey] = useState(null)
        const [dropHint, setDropHint] = useState(null)
        const [hidden, setHidden] = useState(() => readKeys(HIDDEN_KEY))
        const [menu, setMenu] = useState(null)
        const [moreOpen, setMoreOpen] = useState(false)
        const [moreAnchor, setMoreAnchor] = useState(null)

        useEffect(() => {
          const refresh = () => {
            setMenu(null)
            setMoreOpen(false)
            bump(n => n + 1)
          }
          const off = ['sidebar.panellist', 'sidebarCompact.railAction', 'sidebarCompact.rail']
            .map(name => ctx.slots.subscribe(name, refresh))
          refresh()
          return () => { for (const unsubscribe of off) unsubscribe() }
        }, [])
        // Escape closes both menus; a press outside them does too. A press
        // *inside* one menu keeps that menu: pressing the More list only drops
        // the one-row menu it spawned, so the list survives the right-click.
        useEffect(() => {
          if (menu === null && !moreOpen) return undefined
          const close = (event) => {
            if (event.type === 'keydown') {
              if (event.key !== 'Escape') return
            } else if (typeof Element === 'function' && event.target instanceof Element) {
              if (event.target.closest('[data-sidebar-rail-menu], [data-sidebar-rail-more]')) return
              if (event.target.closest('[data-sidebar-rail-more-menu]') !== null) {
                if (event.button === 0) setMenu(null)
                return
              }
            }
            setMenu(null)
            setMoreOpen(false)
          }
          window.addEventListener('resize', close)
          document.addEventListener('pointerdown', close, true)
          document.addEventListener('keydown', close, true)
          return () => {
            window.removeEventListener('resize', close)
            document.removeEventListener('pointerdown', close, true)
            document.removeEventListener('keydown', close, true)
          }
        }, [menu, moreOpen])

        if (!document.documentElement.hasAttribute('data-windows-titlebar')) return null
        const rows = rowsOf('sidebar.panellist')
        const extras = rowsOf('sidebarCompact.railAction')
        const text = (key) => (typeof t === 'function' ? t(key) : undefined)
        const onHome = active === null
        const replacement = ctx.slots.entriesOfSlot('sidebarCompact.rail')[0]
        const icon = (item, size, isActive) => {
          const props = { size, active: isActive }
          const fallback = h(item.entry.component, props)
          return h(GlyphBoundary, { entry: item.entry, fallback: '?' },
            renderFactorySlot
              ? renderFactorySlot('sidebar.panel.icon', { id: item.id, ...props }, { fallback })
              : fallback)
        }
        const action = (item, size) => h(GlyphBoundary, { entry: item.entry },
          renderSlot
            ? renderSlot('sidebarCompact.railAction', { size }, { only: item.id })
            : h(item.entry.component, { size }))

        // One draggable list for the panel entries and the plugin entries, so a
        // plugin's control can sit between two panels and the order survives a
        // reload. Home is not draggable: it is the rail's fixed anchor.
        const railItems = [
          ...rows.map(({ entry, id }) => ({ key: 'panel:' + id, kind: 'panel', entry, id })),
          ...extras.map(({ entry, id }) => ({ key: 'action:' + id, kind: 'action', entry, id })),
        ]
        const rank = new Map(order.map((key, i) => [key, i]))
        const rankOf = item => rank.get(item.key) ?? order.length
        railItems.sort((a, b) => rankOf(a) - rankOf(b))
        const visibleKeys = railItems.map(item => item.key)
        const hiddenSet = new Set(hidden)
        const shownItems = railItems.filter(item => !hiddenSet.has(item.key))
        const foldedItems = railItems.filter(item => hiddenSet.has(item.key))

        const beginDrag = (event, key) => {
          if (event.dataTransfer !== null && event.dataTransfer !== undefined) {
            event.dataTransfer.effectAllowed = 'move'
            try {
              event.dataTransfer.setData('text/plain', key)
            } catch {
              // Some platforms refuse custom data on a drag; the key is in state.
            }
          }
          setDragKey(key)
        }
        const hoverItem = (event, key) => {
          if (dragKey === null || dragKey === key) return
          event.preventDefault()
          if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = 'move'
          const rect = event.currentTarget.getBoundingClientRect()
          const side = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
          if (dropHint === null || dropHint.key !== key || dropHint.side !== side) setDropHint({ key, side })
        }
        const dropItem = (event, key) => {
          event.preventDefault()
          const source = dragKey
          const side = dropHint !== null && dropHint.key === key ? dropHint.side : 'before'
          setDragKey(null)
          setDropHint(null)
          if (source === null || source === key) return
          const from = visibleKeys.indexOf(source)
          if (from === -1) return
          const next = visibleKeys.slice()
          next.splice(from, 1)
          const target = next.indexOf(key)
          if (target === -1) return
          next.splice(target + (side === 'after' ? 1 : 0), 0, source)
          writeKeys(ORDER_KEY, next)
          setOrder(next)
          lastDropAt = Date.now()
        }
        const endDrag = () => {
          setDragKey(null)
          setDropHint(null)
        }
        const toggleFolded = (key) => {
          const next = hiddenSet.has(key) ? hidden.filter(entry => entry !== key) : [...hidden, key]
          writeKeys(HIDDEN_KEY, next)
          setHidden(next)
          // The choice consumed both menus: the list must not linger over the
          // rail after an entry has been moved.
          setMenu(null)
          setMoreOpen(false)
        }
        /**
         * Open the one-row context menu for an entry.
         *
         * Opened from the rail, it replaces the More list. Opened from a row
         * *inside* the More list, the list stays put: the row you right-clicked
         * keeps its place until you actually pick an action, so the menu does
         * not vanish before the choice is made.
         */
        const openMenu = (event, key, fromMore) => {
          event.preventDefault()
          event.stopPropagation()
          const limitX = (typeof window.innerWidth === 'number' ? window.innerWidth : 1280) - 200
          const limitY = (typeof window.innerHeight === 'number' ? window.innerHeight : 800) - 48
          if (fromMore !== true) setMoreOpen(false)
          setMenu({
            key,
            x: Math.max(56, Math.min(event.clientX, limitX)),
            y: Math.max(8, Math.min(event.clientY, limitY)),
          })
        }
        /**
         * The More list hangs off the More button, not off the window: its top
         * edge lines up with the icon's top edge, so the first row sits beside
         * the mark. When the button is too low for that, the list flips above
         * it instead of running off the screen. Either way its height is capped
         * by the side it took, so a long list scrolls inside the menu.
         */
        const openMore = (event) => {
          setMenu(null)
          if (moreOpen) {
            setMoreOpen(false)
            return
          }
          const rect = event.currentTarget.getBoundingClientRect()
          const viewport = typeof window.innerHeight === 'number' ? window.innerHeight : 800
          const room = 12
          // The glyph is centred in the 36px target, so its top edge is inset.
          const glyphTop = rect.top + Math.max(0, (rect.height - 22) / 2)
          const below = viewport - glyphTop - room
          const above = rect.top - room
          const cap = Math.min(viewport * 0.6, 420)
          setMoreAnchor(below >= Math.min(cap, 160)
            ? { top: Math.round(glyphTop), maxHeight: Math.max(120, Math.min(cap, below)) }
            : { bottom: Math.round(viewport - rect.top + 4), maxHeight: Math.max(96, Math.min(cap, above)) })
          setMoreOpen(true)
        }

        const homeButton = h('button', {
          key: 'home',
          type: 'button',
          'data-sidebar-rail-home': '',
          'aria-label': text('rail.home') ?? 'Home',
          'aria-current': onHome ? 'page' : undefined,
          'data-active': onHome ? '' : undefined,
          onClick: () => { faces.home() },
        }, h('span', { 'data-sidebar-rail-glyph': '', 'aria-hidden': 'true' }, h(HomeGlyph)))
        const buttons = shownItems.map((item) => {
          const dragging = dragKey === item.key
          const hint = dropHint !== null && dropHint.key === item.key ? dropHint.side : undefined
          const dragProps = {
            draggable: true,
            'data-rail-key': item.key,
            'data-rail-dragging': dragging ? '' : undefined,
            'data-rail-drop': hint,
            onDragStart: (event) => { beginDrag(event, item.key) },
            onDragOver: (event) => { hoverItem(event, item.key) },
            onDragEnd: endDrag,
            onDrop: (event) => { dropItem(event, item.key) },
          }
          if (item.kind === 'action') {
            return h('div', {
              key: item.key,
              'data-sidebar-rail-action': '',
              ...dragProps,
              onContextMenu: (event) => { openMenu(event, item.key) },
            },
              action(item, 22))
          }
          const label = labelOf(item.entry)
          const isActive = active === item.id
          return h('button', {
            key: item.key,
            type: 'button',
            'aria-label': label,
            'aria-current': isActive ? 'page' : undefined,
            'data-active': isActive ? '' : undefined,
            ...dragProps,
            onContextMenu: (event) => { openMenu(event, item.key) },
            onClick: () => {
              // A drag ends with a click on this same button; ignore that one.
              if (Date.now() - lastDropAt < 250) return
              faces.select(item.id)
            },
          }, h('span', { 'data-sidebar-rail-glyph': '', 'aria-hidden': 'true' },
            icon(item, 22, isActive)))
        })
        const moreButton = foldedItems.length > 0 ? h('div', { key: 'more', 'data-sidebar-rail-more-wrap': '' },
          h('button', {
            key: 'button',
            type: 'button',
            'data-sidebar-rail-more': '',
            'aria-label': text('more.label') ?? 'More',
            'aria-haspopup': 'menu',
            'aria-expanded': moreOpen ? 'true' : 'false',
            onClick: openMore,
          }, h('span', { 'data-sidebar-rail-glyph': '', 'aria-hidden': 'true' }, h(MoreGlyph))),
          moreOpen ? h('div', {
            key: 'menu',
            'data-sidebar-rail-more-menu': '',
            role: 'menu',
            style: moreAnchor === null
              ? undefined
              : {
                maxHeight: moreAnchor.maxHeight + 'px',
                ...(moreAnchor.top !== undefined
                  ? { top: moreAnchor.top + 'px' }
                  : { bottom: moreAnchor.bottom + 'px' }),
              },
          },
            foldedItems.map(item => {
              const isActive = item.kind === 'panel' && active === item.id
              // Right-clicking a folded entry offers to put it back, without
              // closing the list it came from.
              const onContextMenu = (event) => { openMenu(event, item.key, true) }
              const held = menu !== null && menu.key === item.key
              // One interactive element per row: a panel row *is* the menu item,
              // so the hover paints once and the glyph keeps the row's inset.
              return item.kind === 'panel'
                ? h('button', {
                  key: item.key,
                  type: 'button',
                  role: 'menuitem',
                  'data-sidebar-rail-more-row': '',
                  'data-sidebar-rail-more-item': '',
                  'data-active': isActive ? '' : undefined,
                  'data-context': held ? '' : undefined,
                  onContextMenu,
                  onClick: () => { setMoreOpen(false); faces.select(item.id) },
                },
                h('span', { 'data-sidebar-rail-glyph': '', 'aria-hidden': 'true' },
                  icon(item, 16, isActive)),
                h('span', { 'data-sidebar-rail-more-label': '' }, labelOf(item.entry)))
                : h('div', {
                  key: item.key,
                  'data-sidebar-rail-more-row': '',
                  'data-context': held ? '' : undefined,
                  onContextMenu,
                  onClick: () => { setMoreOpen(false) },
                }, h('span', { 'data-sidebar-rail-more-action': '' },
                  action(item, 16)))
            })
          ) : null) : null
        const contextMenu = menu !== null && visibleKeys.includes(menu.key) ? h('div', {
          key: 'context',
          'data-sidebar-rail-menu': '',
          role: 'menu',
          style: { left: menu.x + 'px', top: menu.y + 'px' },
        }, h('button', {
          type: 'button',
          role: 'menuitem',
          'data-sidebar-rail-menu-item': '',
          onClick: () => { toggleFolded(menu.key) },
        }, hiddenSet.has(menu.key)
          ? (text('more.show') ?? 'Move back to the rail')
          : (text('more.hide') ?? 'Move to More'))) : null

        const scroller = h('div', {
          'data-sidebar-rail-scroll': '',
          // A delayed scroll event from bringing an icon into view can arrive
          // after its context menu opens. Only dismiss for a new wheel gesture.
          onWheel: event => {
            if (!event.target.closest('[role="menu"]')) {
              setMenu(null)
              setMoreOpen(false)
            }
          },
        }, buttons, moreButton)
        const defaults = h(React.Fragment, null, homeButton, scroller, contextMenu)

        return h('div', {
          'data-sidebar-rail': '',
          role: 'navigation',
          'aria-label': text('rail.label') ?? 'Panels',
        }, replacement
          ? h(GlyphBoundary, { entry: replacement, fallback: defaults },
            h('div', { 'data-sidebar-rail-scroll': '' }, renderSlot
              ? renderSlot('sidebarCompact.rail', { size: 22 })
              : h(replacement.component, { size: 22 })))
          : defaults)
      }
    }

    // Register a distinct occupant for each winning entry. Changing A → B
    // must update the content even though both pages claim the same outlet.
    function installColumnRouter(ctx, currentColumn, subscribePanel) {
      const { createElement: h, Component } = require('react')
      let current
      let release
      let disposed = false

      class ColumnBoundary extends Component {
        static getDerivedStateFromError() {
          return { failed: true }
        }

        componentDidCatch(error) {
          console.error('sidebar-compact: page column failed to render', error)
          // Keep the failed registration marked current until it changes.
          // A stale boundary must never evict a newer page.
          if (current === this.props.entry) {
            release?.()
            release = undefined
          }
        }

        render() {
          return this.state?.failed ? null : this.props.children
        }
      }

      function sync() {
        if (disposed) return
        const entry = currentColumn()
        if (entry === current) return
        current = entry
        release?.()
        release = undefined
        if (!entry) return
        const PageColumn = () => h(ColumnBoundary, { entry },
          h(entry.component, { panelId: entry.options.key }))
        try {
          release = ctx.slots.register({ name: 'sidebar.workspaces', priority: -2000 }, PageColumn)
        } catch (error) {
          // A competing registration at the exact same priority is rejected by DSH.
          console.warn('sidebar-compact: cannot claim sidebar.workspaces', error)
        }
      }

      const offPanel = subscribePanel(sync)
      const offSlot = ctx.slots.subscribe('sidebarCompact.column', sync)
      sync()
      return () => {
        disposed = true
        offPanel()
        offSlot()
        release?.()
        current = undefined
        release = undefined
      }
    }

    /**
     * Build the caption's back/forward pair.
     * @param ctx - client root context.
     * @param faces - history snapshot and the two moves.
     * @returns a component that renders the pair, or null off the desktop shell.
     */
    function createHistory(ctx, faces) {
      const React = require('react')
      const h = React.createElement
      const { useEffect, useState } = React

      const Arrow = ({ direction }) => h('svg', {
        width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
      }, h('path', {
        d: direction === 'back' ? 'M9.6 3.6 5 8l4.6 4.4' : 'M6.4 3.6 11 8l-4.6 4.4',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))

      return function CaptionHistory({ t }) {
        const text = (key) => (typeof t === 'function' ? t(key) : undefined)
        const [state, setState] = useState(faces.snapshot)
        useEffect(() => {
          const sync = () => { setState(faces.snapshot()) }
          sync()
          const off = faces.subscribe(sync)
          return () => { if (typeof off === 'function') off() }
        }, [])
        if (!document.documentElement.hasAttribute('data-windows-titlebar')) return null
        const back = text('history.back') ?? 'Back'
        const forward = text('history.forward') ?? 'Forward'
        return h('div', {
          'data-sidebar-history': '',
          role: 'group',
          'aria-label': text('history.label'),
        },
        h('button', {
          type: 'button',
          'aria-label': back,
          title: back,
          disabled: state.canBack !== true,
          onClick: () => { faces.back() },
        }, h(Arrow, { direction: 'back' })),
        h('button', {
          type: 'button',
          'aria-label': forward,
          title: forward,
          disabled: state.canForward !== true,
          onClick: () => { faces.forward() },
        }, h(Arrow, { direction: 'forward' })))
      }
    }

    function installCaptionScrim() {
      const body = document.body
      const settingsPortal = '[role="presentation"]:has(> [data-shortcut-modal="settings"][role="dialog"])'
      const paletteAttribute = 'data-sidebar-compact-caption-palette'
      const dimmedAttribute = 'data-sidebar-compact-caption-dimmed'
      const fillVariable = '--dsh-mica-caption-button-fill'
      const symbolVariable = '--dsh-mica-caption-button-symbol'
      let probe
      let canvasContext
      let paletteKey = ''

      function clear() {
        if (!probe) return
        body.removeAttribute(dimmedAttribute)
        body.style.removeProperty(fillVariable)
        body.style.removeProperty(symbolVariable)
        probe.removeAttribute(paletteAttribute)
        probe = undefined
        paletteKey = ''
      }

      function tint(color, mask) {
        canvasContext.clearRect(0, 0, 1, 1)
        canvasContext.fillStyle = color
        canvasContext.fillRect(0, 0, 1, 1)
        canvasContext.fillStyle = mask
        canvasContext.fillRect(0, 0, 1, 1)
        const [r, g, b, a] = canvasContext.getImageData(0, 0, 1, 1).data
        return `rgba(${r}, ${g}, ${b}, ${a / 255})`
      }

      function sync() {
        if (!body.querySelector(`:scope > ${settingsPortal}`)) {
          clear()
          return
        }
        if (!probe) {
          // DSH's Windows preload reads this hidden span and sends its colors to the native overlay.
          probe = Array.from(body.children).find((element) => element instanceof HTMLSpanElement &&
            element.style.position === 'fixed' && element.style.visibility === 'hidden' &&
            element.style.pointerEvents === 'none' && element.style.backgroundColor === 'var(--dsw-specific-sidebar-fill)' &&
            element.style.color === 'var(--dsw-alias-label-primary)')
          if (!probe) return
        }
        const style = getComputedStyle(body)
        const fill = style.getPropertyValue('--dsw-specific-sidebar-fill').trim()
        const symbol = style.getPropertyValue('--dsw-alias-label-primary').trim()
        const mask = style.getPropertyValue('--dsw-alias-bg-mask-1').trim()
        if (![fill, symbol, mask].every((color) => window.CSS.supports('color', color))) { clear(); return }
        const nextPalette = `${fill}\n${symbol}\n${mask}`
        if (nextPalette === paletteKey) return

        if (!canvasContext) {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 1
          canvasContext = canvas.getContext('2d', { willReadFrequently: true })
          if (!canvasContext) { clear(); return }
        }
        paletteKey = nextPalette
        probe.setAttribute(paletteAttribute, '')
        body.setAttribute(dimmedAttribute, '')
        // The preload already watches body style changes. These writes refresh its color probe.
        body.style.setProperty(fillVariable, tint(fill, mask))
        body.style.setProperty(symbolVariable, tint(symbol, mask))
      }

      const observer = new MutationObserver((records) => {
        if (records.some((record) => record.type === 'attributes' ? Boolean(probe) :
          [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && node.matches(settingsPortal)))) sync()
      })
      observer.observe(body, { childList: true, attributes: true, attributeFilter: ['data-ds-dark-theme', 'style'] })
      sync()
      return () => { observer.disconnect(); clear() }
    }

    const MICA_STATUS = new Set(['ready', 'installed', 'pending', 'unsupported', 'unavailable', 'locked', 'changed', 'error'])

    async function micaRequest(method, signal) {
      const response = await fetch('/api/sidebar-compact/windows-mica', {
        method,
        signal,
        headers: { 'X-Sidebar-Compact-Mica': '1' },
        cache: 'no-store',
      })
      if (response.status === 404) return 'host-missing'
      if (response.status === 403) return 'host-rejected'
      if (!response.ok) return 'error'
      const { status } = await response.json()
      return MICA_STATUS.has(status) ? status : 'error'
    }

    function MicaConfig({ t }) {
      const { createElement: h, useEffect, useRef, useState } = require('react')
      const micaActive = document.documentElement.hasAttribute('data-dsh-windows-mica')
      const [status, setStatus] = useState('checking')
      const lifetime = useRef(null)

      useEffect(() => {
        if (micaActive) return
        const controller = new AbortController()
        lifetime.current = controller
        micaRequest('GET', controller.signal).then(
          (next) => { if (!controller.signal.aborted) setStatus(next) },
          () => { if (!controller.signal.aborted) setStatus('error') },
        )
        return () => { controller.abort() }
      }, [micaActive])

      const text = (key) => {
        const translated = t(`mica.${key}`)
        return !translated || translated === `mica.${key}` ? LOCALE.en[`mica.${key}`] : translated
      }
      const canApply = !micaActive && ['ready', 'pending', 'locked', 'error'].includes(status)
      const statusLabel = micaActive ? 'active' : status

      async function applyMaterial() {
        const signal = lifetime.current?.signal
        if (!canApply || !signal || signal.aborted) return
        setStatus('applying')
        let next
        try {
          next = await micaRequest('POST', signal)
        } catch {
          next = 'error'
        }
        if (!signal.aborted) setStatus(next)
      }

      return h('div', { className: 'dsh-mica-install' },
        h('button', { type: 'button', disabled: !canApply, onClick: applyMaterial }, text('apply')),
        h('p', { role: 'status' }, text(statusLabel)),
      )
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, LOCALE), 'sidebar-compact: dictionary')
        ctx.effect(() => {
          for (const stale of document.querySelectorAll('style[data-sidebar-compact]')) stale.remove()
          const style = document.createElement('style')
          style.setAttribute('data-sidebar-compact', '')
          style.textContent = CSS
          document.head.append(style)
          return () => { style.remove() }
        }, 'sidebar-compact: styles')
        if (document.documentElement.hasAttribute('data-dsh-windows-mica')) {
          ctx.effect(installCaptionScrim, 'sidebar-compact: caption scrim')
        }

        if (document.documentElement.hasAttribute('data-windows-titlebar')) {
          ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
            name: 'plugins.bundle.config',
            key: '@local/sidebar-compact',
            locale: NS,
          }, MicaConfig))
        }

        const info = ctx.layout.panelInfo
        const activePanel = () => info.getSnapshot().activePanelId ?? null
        const subscribePanel = listener => info.subscribe(listener)
        const currentColumn = () => {
          const id = activePanel()
          if (id !== null) return ctx.slots.entriesOfSlot('sidebarCompact.column')
            .find(entry => entry.options.key === id)
        }
        const pageOwnsColumn = id => id === null ||
          ctx.slots.entriesOfSlot('sidebarCompact.page').some(entry => entry.options.id === id)

        // AppFrame measures its own box, which already excludes any desktop rail.
        const frame = () => document.querySelector('[data-shell-overlay]')?.parentElement
        const isNarrow = root => root.getBoundingClientRect().width < 1024
        // Treat a panel that was already active at plugin load as a visit.
        // The initial conversation keeps the user's saved sidebar preference.
        let lastPanelId = null
        let lastOwns = true
        let hadColumn = false
        let homeRequested = false
        let queued = null
        let disposed = false
        let autoFolded = false
        let defaultHasContent

        function flush() {
          queued = null
          if (disposed) return
          const id = activePanel()
          const owns = pageOwnsColumn(id)
          const column = currentColumn()
          const newContent = owns && column && !hadColumn
          hadColumn = Boolean(column)
          const home = homeRequested && id === null
          homeRequested = false
          if (id === lastPanelId && owns === lastOwns && !home && !newContent) {
            if (autoFolded && !frame()?.hasAttribute('data-sidebar-collapsed')) autoFolded = false
            return
          }
          lastPanelId = id
          lastOwns = owns
          const root = frame()
          if (!root || !root.querySelector("[data-slot='sidebar']")) return
          const collapsed = root.hasAttribute('data-sidebar-collapsed')
          if (!collapsed) {
            autoFolded = false
            // A custom page can have an empty or loading tree. Never use its
            // dimensions to decide whether the session list should reopen.
            if (!column) {
              const region = root.querySelector("[data-slot='sidebar.workspaces']")
              if (region) defaultHasContent = Array.from(region.children)
                .some(child => child.getBoundingClientRect().height > 24)
            }
            if (!owns) {
              autoFolded = !isNarrow(root)
              ctx.layout.toggleSidebar()
            }
            return
          }
          if (!owns || isNarrow(root)) return
          // A collapsed startup has no usable measurement. A live workspace
          // registration is enough to try opening it for the first time.
          const content = column || (defaultHasContent ??
            ctx.slots.entriesOfSlot('sidebar.workspaces').length > 0)
          if (content) {
            autoFolded = false
            ctx.layout.toggleSidebar()
          }
        }
        function scheduleFlush() {
          if (!disposed && queued === null) queued = window.requestAnimationFrame(flush)
        }

        /* ---- page history ------------------------------------------------- */
        const history = { stack: [activePanel()], index: 0, listeners: new Set() }
        const notifyHistory = () => {
          for (const listener of [...history.listeners]) listener()
        }
        function select(id) {
          try {
            ctx.layout.selectPanel(id)
            return true
          } catch (error) {
            console.warn('sidebar-compact: cannot select panel', id, error)
            return false
          }
        }
        const historyFaces = {
          snapshot: () => ({
            canBack: history.index > 0,
            canForward: history.index < history.stack.length - 1,
          }),
          back: () => { walk(-1) },
          forward: () => { walk(1) },
          subscribe: (listener) => {
            history.listeners.add(listener)
            return () => { history.listeners.delete(listener) }
          },
        }
        function walk(step) {
          while (true) {
            const next = history.index + step
            if (next < 0 || next >= history.stack.length) break
            const id = history.stack[next]
            const previous = history.index
            // DSH notifies synchronously. Set the cursor before selecting so
            // recordPage sees the destination and leaves forward history intact.
            history.index = next
            if (id !== activePanel() && select(id)) break
            // The panel may have unregistered since the visit.
            history.stack.splice(next, 1)
            history.index = previous - (step < 0 ? 1 : 0)
          }
          notifyHistory()
        }
        const recordPage = () => {
          const id = activePanel()
          if (history.stack[history.index] === id) return
          history.stack = history.stack.slice(0, history.index + 1)
          history.stack.push(id)
          if (history.stack.length > 100) history.stack.shift()
          history.index = history.stack.length - 1
          notifyHistory()
        }

        const Rail = createRail(ctx, {
          activePanel, subscribePanel, select,
          home: () => {
            if (!select(null)) return
            homeRequested = true
            scheduleFlush()
          },
        })
        const History = createHistory(ctx, historyFaces)

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'sidebar-compact.history',
          locale: NS,
        }, History))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'sidebar-compact.rail',
          locale: NS,
          // Surface contracts other plugins plug into:
          //  - sidebarCompact.column (keyed by main key): what the session column
          //    shows while that page is active. The column's default — DSH's own
          //    workspace list, or a replacement such as thread-shelves — is
          //    untouched while nothing claims the key.
          //      ctx.slots.register({ name: 'sidebarCompact.column', key: 'my-page' }, Component)
          //  - sidebarCompact.rail (single): replaces the rail's entries.
          //      ctx.slots.register({ name: 'sidebarCompact.rail' }, ({ size }) => ...)
          //  - sidebarCompact.page: a custom main page claims the session column
          //      ctx.slots.register({ name: 'sidebarCompact.page', id: 'my-page' }, () => null)
          //  - sidebarCompact.railAction: an extra control in the rail, below the
          //    panels. The component renders its own button and receives { size };
          //    the rail supplies the 36px target, hover chrome and label bubble.
          //      ctx.slots.register({ name: 'sidebarCompact.railAction', id: 'my-action', order: 10 },
          //        ({ size }) => React.createElement('button', { type: 'button', 'aria-label': 'My action' }, ...))
          children: {
            'sidebarCompact.page': { kind: 'list', scope: 'root' },
            'sidebarCompact.railAction': { kind: 'list', scope: 'root' },
            'sidebarCompact.rail': { kind: 'single', scope: 'root' },
            'sidebarCompact.column': { kind: 'keyed', scope: 'root' },
          },
        }, Rail))

        ctx.slots.inject('sidebar.workspaces', () => installColumnRouter(ctx, currentColumn, subscribePanel))

        ctx.effect(() => {
          const offPage = ctx.slots.subscribe('sidebarCompact.page', scheduleFlush)
          const offColumn = ctx.slots.subscribe('sidebarCompact.column', scheduleFlush)
          const offPanel = subscribePanel(() => {
            recordPage()
            // Any manual reopen ends our responsibility for this fold.
            if (activePanel() !== lastPanelId || autoFolded) scheduleFlush()
          })
          if (activePanel() !== null) scheduleFlush()
          return () => {
            disposed = true
            offPanel()
            offPage()
            offColumn()
            if (queued !== null) window.cancelAnimationFrame(queued)
            history.listeners.clear()
            const root = frame()
            if (autoFolded && root?.hasAttribute('data-sidebar-collapsed') && !isNarrow(root)) {
              ctx.layout.toggleSidebar()
            }
          }
        }, 'sidebar-compact: page navigation')
      },
    }
  },
})
