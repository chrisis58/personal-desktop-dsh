// Adapted from dsh-antigravity-preset 0.8.7 (MIT). See LICENSE.
window.__ModuleLoader__.load({
  id: '@local/swarm',
  factory(require) {
    const { createElement: h, useState, useEffect, useRef } = require('react');
    const swarmStyles = `
.local-swarm-ui-dock { box-sizing:border-box; width:calc(100% - var(--dsh-composer-side-clearance, 16px) * 2 - var(--dsh-composer-dock-inset, 8px) * 4); max-width:calc(var(--dsh-composer-card-max-width, 780px) - var(--dsh-composer-dock-inset, 8px) * 4); margin:0 auto; display:flex; flex-direction:column; gap:6px; min-width:0; color:var(--dsw-alias-label-primary); font-size:13px; }
.local-swarm-ui-bar { isolation:isolate; box-sizing:border-box; width:100%; height:36px; border:0; border-radius:var(--dsw-radius-md, 10px); --dsw-elevation-stroke-color:var(--dsw-alias-border-l1); box-shadow:var(--dsw-elevation-panel, 0 1px 3px rgba(0,0,0,.06), 0 0 0 1px var(--dsw-alias-border-l1)); display:flex; align-items:center; justify-content:space-between; gap:10px; padding:4px 5px 4px 10px; position:relative; min-width:0; }
.local-swarm-ui-bar::before { z-index:-1; border-radius:inherit; background:var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1)); backdrop-filter:var(--dsw-menu-backdrop-filter); content:""; pointer-events:none; position:absolute; inset:0; }
.local-swarm-ui-meta { display:flex; align-items:center; gap:8px; min-width:0; flex:1; }
.local-swarm-ui-bar[data-phase="executing"] .local-swarm-ui-phase { background:rgba(16,185,129,.10); color:#059669; }
.local-swarm-ui-bar[data-phase="reviewing"] .local-swarm-ui-phase { background:rgba(245,158,11,.12); color:#d97706; }
.local-swarm-ui-bar[data-phase="executing"] .local-swarm-ui-dot { background:#10b981; }
.local-swarm-ui-bar[data-phase="reviewing"] .local-swarm-ui-dot { background:#f59e0b; }
.local-swarm-ui-actions { display:flex; align-items:center; gap:2px; flex:none; }
.local-swarm-ui-btn { border:none; border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; height:26px; padding:0 9px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.local-swarm-ui-btn:hover:not(:disabled) { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); }
.local-swarm-ui-btn:disabled { opacity:.45; cursor:not-allowed; }
.local-swarm-ui-icon-btn { width:28px; height:28px; border:none; border-radius:999px; background:transparent; color:var(--dsw-alias-label-tertiary); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; padding:0; transition:background .12s ease, color .12s ease; }
.local-swarm-ui-icon-btn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-secondary); }
.local-swarm-ui-icon-btn:disabled { opacity:.45; cursor:not-allowed; }
.local-swarm-ui-sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.local-swarm-ui-output { isolation:isolate; box-sizing:border-box; border:0; border-radius:var(--dsw-radius-md, 10px); --dsw-elevation-stroke-color:var(--dsw-alias-border-l1); box-shadow:var(--dsw-elevation-panel, 0 1px 3px rgba(0,0,0,.06), 0 0 0 1px var(--dsw-alias-border-l1)); padding:8px 10px 10px; position:relative; min-width:0; }
.local-swarm-ui-output::before { z-index:-1; border-radius:inherit; background:var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1)); backdrop-filter:var(--dsw-menu-backdrop-filter); content:""; pointer-events:none; position:absolute; inset:0; }
.local-swarm-ui-output[data-kind="error"] { --dsw-elevation-stroke-color:color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 45%, transparent); }
.local-swarm-ui-output-head { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:24px; }
.local-swarm-ui-output-title { display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:500; color:var(--dsw-alias-label-primary); }
.local-swarm-ui-pill { font-size:11px; padding:1px 7px; border-radius:999px; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); color:var(--dsw-alias-label-secondary); font-weight:500; }
.local-swarm-ui-output[data-kind="error"] .local-swarm-ui-pill { color:var(--dsw-alias-state-error-primary, #e5484d); background:color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 12%, transparent); }
.local-swarm-ui-output[data-kind="error"] .local-swarm-ui-pre { color:var(--dsw-alias-state-error-primary, #e5484d); }
.local-swarm-badge { display:inline-flex; align-items:center; gap:6px; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:500; line-height:18px; white-space:nowrap; flex:none; background:rgba(139,92,246,.12); color:#7c3aed; }
.local-swarm-dock-badge { flex:0 1 auto; min-width:0; max-width:min(380px, 60%); overflow:hidden; }
.local-swarm-badge-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.local-swarm-dock-stats { flex:0 0 auto; white-space:nowrap; font-size:12.5px; color:var(--dsw-alias-label-tertiary); }
.local-swarm-dot { width:6px; height:6px; border-radius:50%; flex:none; background:#8b5cf6; }
.local-swarm-panel { display:flex; flex-direction:column; height:100%; min-height:0; color:var(--dsw-alias-label-primary); font-size:13px; background:var(--dsw-alias-bg-base); }
.local-swarm-head { padding:12px 14px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); display:flex; flex-direction:column; gap:8px; flex:none; }
.local-swarm-title-row { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.local-swarm-title { font-size:14px; font-weight:600; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.local-swarm-stats { display:flex; flex-wrap:wrap; align-items:center; gap:6px; font-size:11.5px; color:var(--dsw-alias-label-secondary); }
.local-swarm-chip { padding:1px 7px; border-radius:999px; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); font-variant-numeric:tabular-nums; }
.local-swarm-tabs { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 14px; border-bottom:1px solid var(--dsw-alias-border-l1); flex:none; }
.local-swarm-tabs-left { display:flex; align-items:center; gap:4px; }
.local-swarm-tab { border:none; border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; font-weight:500; padding:4px 10px; cursor:pointer; }
.local-swarm-tab[data-active="true"] { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); color:var(--dsw-alias-label-primary); }
.local-swarm-sort-btn { display:inline-flex; align-items:center; gap:4px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; font-weight:500; line-height:16px; padding:3px 8px; cursor:pointer; white-space:nowrap; transition:background .12s ease, color .12s ease, border-color .12s ease; }
.local-swarm-sort-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-primary); }
.local-swarm-body { flex:1; min-height:0; overflow:auto; padding:10px 12px; display:flex; flex-direction:column; gap:8px; }
.local-swarm-toolbar { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:11.5px; color:var(--dsw-alias-label-secondary); padding:0 2px 2px; flex:none; }
.local-swarm-link-btn { border:none; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; padding:2px 6px; border-radius:6px; cursor:pointer; }
.local-swarm-link-btn:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); }
.local-swarm-feed { display:flex; flex-direction:column; gap:8px; min-width:0; }
.local-swarm-msg-card { border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-1); min-width:0; max-width:92%; width:fit-content; overflow:hidden; transition:border-color .15s ease, background-color .15s ease; }
.local-swarm-msg-card[data-align="left"] { align-self:flex-start; border-left:3px solid #8b5cf6; border-top-left-radius:4px; }
.local-swarm-msg-card[data-align="right"] { align-self:flex-end; border-right:3px solid #10b981; border-top-right-radius:4px; background:rgba(16,185,129,.04); }
.local-swarm-msg-card[data-align="center"] { align-self:stretch; width:100%; max-width:100%; border-style:dashed; background:transparent; }
.local-swarm-msg-card[data-expanded="true"] { width:92%; }
.local-swarm-msg-card[data-align="center"][data-expanded="true"] { width:100%; }
.local-swarm-msg-trigger { width:100%; border:none; background:transparent; color:inherit; font:inherit; text-align:left; padding:7px 10px; display:flex; flex-direction:column; gap:4px; cursor:pointer; min-width:0; }
.local-swarm-msg-trigger:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.05)); }
.local-swarm-msg-top { display:flex; align-items:center; justify-content:space-between; gap:8px; min-width:0; width:100%; }
.local-swarm-msg-meta { display:flex; align-items:center; gap:5px; min-width:0; flex:1; flex-wrap:wrap; }
.local-swarm-seq { font-size:10.5px; font-weight:600; font-variant-numeric:tabular-nums; padding:0 5px; border-radius:999px; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-secondary); flex:none; }
.local-swarm-kind { font-size:10.5px; font-weight:500; padding:0 6px; border-radius:999px; flex:none; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-secondary); }
.local-swarm-kind[data-kind="brief"] { background:rgba(139,92,246,.13); color:#7c3aed; }
.local-swarm-kind[data-kind="post"] { background:rgba(16,185,129,.13); color:#059669; }
.local-swarm-kind[data-kind="status"] { background:rgba(59,130,246,.13); color:#2563eb; }
.local-swarm-kind[data-kind="system"] { background:rgba(107,114,128,.13); color:var(--dsw-alias-label-secondary); }
.local-swarm-author { display:inline-flex; align-items:center; gap:5px; font-weight:600; font-size:12px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.local-swarm-target { font-size:11.5px; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:140px; }
.local-swarm-right-meta { display:inline-flex; align-items:center; gap:5px; flex:none; }
.local-swarm-time { font-size:10.5px; color:var(--dsw-alias-label-tertiary); flex:none; font-variant-numeric:tabular-nums; }
.local-swarm-chevron { font-size:10px; color:var(--dsw-alias-label-tertiary); transition:transform .15s ease; display:inline-block; }
.local-swarm-msg-card[data-expanded="true"] .local-swarm-chevron { transform:rotate(90deg); }
.local-swarm-preview { font-size:12px; line-height:1.4; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; width:100%; }
.local-swarm-msg-body { padding:0 10px 9px; border-top:1px solid var(--dsw-alias-border-l1); padding-top:8px; }
.local-swarm-msg { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; font-family:inherit; font-size:12.5px; line-height:1.55; color:var(--dsw-alias-label-primary); user-select:text; }
.local-swarm-list { display:flex; flex-direction:column; min-width:0; }
.local-swarm-row { display:flex; flex-direction:column; gap:5px; padding:9px 4px; border-bottom:1px solid var(--dsw-alias-border-l1); min-width:0; }
.local-swarm-row:last-child { border-bottom:none; }
.local-swarm-row-main { display:flex; align-items:center; justify-content:space-between; gap:8px; min-width:0; }
.local-swarm-row-left { display:flex; align-items:center; gap:7px; min-width:0; flex:1; }
.local-swarm-row-actions { display:inline-flex; align-items:center; gap:6px; flex:none; }
.local-swarm-sub { font-size:11.5px; color:var(--dsw-alias-label-secondary); overflow-wrap:anywhere; padding-left:14px; }
.local-swarm-live-btn { align-self:flex-start; margin-left:14px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; padding:2px 8px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; max-width:calc(100% - 14px); }
.local-swarm-live-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); color:var(--dsw-alias-label-primary); }
.local-swarm-live-box { margin-left:14px; padding:6px 8px; border-left:2px solid #8b5cf6; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.05)); border-radius:0 6px 6px 0; font-size:12px; line-height:1.45; white-space:pre-wrap; overflow-wrap:anywhere; color:var(--dsw-alias-label-primary); user-select:text; }
.local-swarm-kill-btn { border:1px solid transparent; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; padding:2px 7px; cursor:pointer; }
.local-swarm-kill-btn:hover:not(:disabled) { border-color:rgba(229,72,77,.35); background:rgba(229,72,77,.08); color:#e5484d; }
.local-swarm-kill-btn:disabled { opacity:.5; cursor:wait; }
.local-swarm-empty { padding:24px 12px; text-align:center; color:var(--dsw-alias-label-secondary); font-size:12.5px; line-height:1.6; }
.local-swarm-state-dot { width:7px; height:7px; border-radius:50%; flex:none; background:#6b7280; }
.local-swarm-state-dot[data-state="working"] { background:#10b981; animation:local-swarm-breathe-working 1.8s ease-in-out infinite; }
.local-swarm-state-dot[data-state="waiting"] { background:#3b82f6; animation:local-swarm-breathe-waiting 2.4s ease-in-out infinite; }
.local-swarm-state-dot[data-state="paused"] { background:#f59e0b; }
.local-swarm-state-dot[data-state="killed"] { background:#9ca3af; }
@keyframes local-swarm-breathe-working {
  0%, 100% { box-shadow:0 0 0 0 rgba(16,185,129,.42); opacity:1; transform:scale(1); }
  50% { box-shadow:0 0 0 4px rgba(16,185,129,.10); opacity:.78; transform:scale(.92); }
}
@keyframes local-swarm-breathe-waiting {
  0%, 100% { box-shadow:0 0 0 0 rgba(59,130,246,.38); opacity:1; transform:scale(1); }
  50% { box-shadow:0 0 0 4px rgba(59,130,246,.08); opacity:.72; transform:scale(.92); }
}
@keyframes local-swarm-svg-halo {
  0%, 100% { transform:scale(1); opacity:.58; }
  50% { transform:scale(2.35); opacity:0; }
}
@keyframes local-swarm-svg-core {
  0%, 100% { transform:scale(1); opacity:1; }
  50% { transform:scale(.88); opacity:.68; }
}
.local-swarm-svg-halo { transform-box:fill-box; transform-origin:center; pointer-events:none; }
.local-swarm-svg-halo[data-state="working"] { animation:local-swarm-svg-halo 1.8s ease-in-out infinite; }
.local-swarm-svg-halo[data-state="waiting"] { animation:local-swarm-svg-halo 2.4s ease-in-out infinite; }
.local-swarm-svg-dot { transform-box:fill-box; transform-origin:center; }
.local-swarm-svg-dot[data-state="working"] { animation:local-swarm-svg-core 1.8s ease-in-out infinite; }
.local-swarm-svg-dot[data-state="waiting"] { animation:local-swarm-svg-core 2.4s ease-in-out infinite; }
@keyframes local-swarm-flow {
  from { stroke-dashoffset:36; }
  to { stroke-dashoffset:0; }
}
.local-swarm-flow-dots { animation:local-swarm-flow 1.4s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .local-swarm-state-dot[data-state="working"],
  .local-swarm-state-dot[data-state="waiting"],
  .local-swarm-svg-halo,
  .local-swarm-svg-dot,
  .local-swarm-flow-dots { animation:none; }
}
.local-swarm-graph-stage { position:relative; flex:1; min-height:360px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; overflow:hidden; background-color:var(--dsw-alias-bg-layer-1, transparent); background-image:radial-gradient(rgba(127,127,127,.22) 1px, transparent 1px); background-size:16px 16px; cursor:grab; user-select:none; touch-action:none; }
.local-swarm-graph-stage[data-dragging="true"] { cursor:grabbing; }
.local-swarm-graph-layouts { position:absolute; top:8px; left:8px; display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); backdrop-filter:blur(6px); z-index:2; }
.local-swarm-layout-btn { border:none; border-radius:5px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; font-weight:500; height:24px; padding:0 7px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.local-swarm-layout-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); color:var(--dsw-alias-label-primary); }
.local-swarm-layout-btn[data-active="true"] { background:rgba(139,92,246,.14); color:#7c3aed; font-weight:600; }
.local-swarm-graph-tools { position:absolute; top:8px; right:8px; display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); backdrop-filter:blur(6px); z-index:2; }
.local-swarm-graph-btn { border:none; border-radius:5px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:11.5px; font-weight:500; min-width:24px; height:24px; padding:0 6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; font-variant-numeric:tabular-nums; }
.local-swarm-graph-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }
.local-swarm-graph-filters { position:absolute; top:40px; right:8px; display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); backdrop-filter:blur(6px); z-index:2; }
.local-swarm-filter-btn { border:none; border-radius:5px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; font-weight:500; height:22px; padding:0 6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.local-swarm-filter-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); color:var(--dsw-alias-label-primary); }
.local-swarm-filter-btn[data-active="true"] { background:rgba(139,92,246,.14); color:#7c3aed; font-weight:600; }
.local-swarm-graph-legend { position:absolute; left:8px; bottom:8px; display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:4px 8px; border-radius:7px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); font-size:10.5px; color:var(--dsw-alias-label-secondary); pointer-events:none; }
.local-swarm-legend-item { display:inline-flex; align-items:center; gap:4px; }
`;
    const swarmLocale = 'local-swarm';
    const SWARM_TAB_ID = '@local/swarm/swarm';
    const SWARM_TAB_KIND = 'local-swarm';
    const swarmEn = {
      badge: 'Swarm',
      tabTitle: 'Swarm',
      panelTitle: 'Swarm Cluster',
      on: 'Active',
      off: 'Inactive',
      panel: 'Panel',
      turnOff: 'Off',
      dismiss: 'Dismiss',
      ok: 'OK',
      error: 'Error',
      running: 'Running…',
      working: 'working',
      members: 'members',
      posts: 'posts',
      board: 'Board',
      roster: 'Members',
      graph: 'Graph',
      kill: 'Kill',
      emptySwarm: 'Swarm is inactive. Run /swarm on in chat to enable multi-agent coordination.',
      emptyBoard: 'No messages posted to the Swarm board yet.',
      coordinator: 'Coordinator',
      worktree: 'worktree',
      orchestratorLabel: 'Orchestrator',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      sortNewest: 'Newest',
      sortOldest: 'Oldest',
      sortToOldestTip: 'Newest first — click to sort oldest first',
      sortToNewestTip: 'Oldest first — click to sort newest first',
      latestInput: 'Latest update',
      noLiveInput: 'No live updates yet',
      kindSystem: 'System',
      kindBrief: 'Brief',
      kindPost: 'Post',
      kindStatus: 'Status',
      stateWorking: 'working',
      stateWaiting: 'waiting',
      statePaused: 'paused',
      stateStopped: 'stopped',
      stateKilled: 'killed',
      roleVerifier: 'verifier',
      roleMonitor: 'monitor',
      rootRole: 'root',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      resetView: 'Focus coordinator',
      fitView: 'Fit entire graph',
      layoutGroup: 'Graph layout',
      layoutSpine: 'Spine',
      layoutSpineTip: '2-Column Spine Tree',
      layoutHorizontal: 'Tree',
      layoutHorizontalTip: 'Left-to-Right Tree',
      layoutIndented: 'Outline',
      layoutIndentedTip: 'Indented Tree + Arc Rail',
      layoutRadial: 'Radial',
      layoutRadialTip: 'Hub-and-Spoke Radial Ellipse',
      filterGroup: 'Member filter',
      filterActive: 'Active',
      filterDefault: 'Default',
      filterAll: 'All',
      filterActiveTip: 'Show active members only',
      filterDefaultTip: 'Hide oldest terminated members with no links',
      filterAllTip: 'Show all members',
      mentionEdge: 'mentions',
      oneWayEdge: 'One-way',
      twoWayEdge: 'Two-way',
      cmdLabel: 'Swarm',
      cmdDesc: 'Enable or manage native multi-agent Swarm collaboration',
    };
    const swarmZh = {
      badge: 'Swarm',
      tabTitle: 'Swarm',
      panelTitle: 'Swarm 协作面板',
      on: '运行中',
      off: '未开启',
      panel: '面板',
      turnOff: '关闭',
      dismiss: '关闭提示',
      ok: '完成',
      error: '错误',
      running: '执行中…',
      working: '执行中',
      members: '成员',
      posts: '消息',
      board: '消息板',
      roster: '成员',
      graph: '关系图',
      kill: '终止',
      emptySwarm: 'Swarm 尚未开启。请在对话中输入 /swarm on 启用多智能体协同。',
      emptyBoard: '消息板暂无记录。',
      coordinator: '协调者',
      worktree: '隔离工作树',
      orchestratorLabel: '编排阶段',
      expandAll: '全部展开',
      collapseAll: '全部折叠',
      sortNewest: '从新到旧',
      sortOldest: '从旧到新',
      sortToOldestTip: '当前从新到旧，点击切换为从旧到新',
      sortToNewestTip: '当前从旧到新，点击切换为从新到旧',
      latestInput: '最新动态',
      noLiveInput: '暂无动态输入',
      kindSystem: '系统',
      kindBrief: '指派',
      kindPost: '汇报',
      kindStatus: '状态',
      stateWorking: '执行中',
      stateWaiting: '等待中',
      statePaused: '限流暂停',
      stateStopped: '已停止',
      stateKilled: '已终止',
      roleVerifier: '验证者',
      roleMonitor: '监控者',
      rootRole: '根协调者',
      zoomIn: '放大',
      zoomOut: '缩小',
      resetView: '聚焦协调者',
      fitView: '适应全图',
      layoutGroup: '关系图布局',
      layoutSpine: '双列',
      layoutSpineTip: '双列总线树',
      layoutHorizontal: '横树',
      layoutHorizontalTip: '左→右层级树',
      layoutIndented: '大纲',
      layoutIndentedTip: '缩进树 + 通信轨',
      layoutRadial: '星网',
      layoutRadialTip: '中心星网椭圆',
      filterGroup: '成员筛选',
      filterActive: '仅活跃',
      filterDefault: '默认',
      filterAll: '全部',
      filterActiveTip: '仅显示活跃成员',
      filterDefaultTip: '默认隐藏无连线的最旧已终止成员',
      filterAllTip: '显示全部成员',
      mentionEdge: '提及通信',
      oneWayEdge: '单向通信',
      twoWayEdge: '双向通信',
      cmdLabel: 'Swarm',
      cmdDesc: '开启或管理原生多智能体 Swarm 协作',
    };

    function createCommandOutputStore() {
      const map = new Map();
      const listeners = new Set();
      let seq = 0;
      const notify = () => {
        for (const listener of listeners) {
          try { listener(); } catch { /* ignore listener error */ }
        }
      };
      return {
        get: (sessionId) => (sessionId ? map.get(sessionId) ?? null : null),
        set(sessionId, payload) {
          if (!sessionId) return;
          seq += 1;
          map.set(sessionId, {
            seq,
            kind: payload?.kind === 'error' ? 'error' : 'success',
            text: typeof payload?.text === 'string' ? payload.text : '',
          });
          notify();
        },
        clear(sessionId) {
          if (!sessionId || !map.has(sessionId)) return;
          map.delete(sessionId);
          notify();
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        clearAll() {
          map.clear();
          listeners.clear();
        },
      };
    }

    const swarmOutputStore = createCommandOutputStore();

    function useCommandFeedback(store, sessionId, running) {
      const [output, setOutput] = useState(() => store.get(sessionId));
      const [busy, setBusy] = useState(false);
      const prevRunningRef = useRef(false);

      useEffect(() => {
        setOutput(store.get(sessionId));
        if (!sessionId) return undefined;
        return store.subscribe(() => {
          setOutput(store.get(sessionId));
        });
      }, [store, sessionId]);

      useEffect(() => {
        if (!prevRunningRef.current && running && sessionId) {
          store.clear(sessionId);
        }
        prevRunningRef.current = running;
      }, [store, running, sessionId]);

      return { output, busy, setBusy };
    }

    async function executeDockCommand(getRemoteRunner, store, sessionId, line, clearOnSuccess, setBusy) {
      const runRemoteCommand = typeof getRemoteRunner === 'function' ? getRemoteRunner() : null;
      if (!sessionId || typeof runRemoteCommand !== 'function') return;
      setBusy(true);
      try {
        const res = await runRemoteCommand(sessionId, line);
        if (res && res.ok === false) {
          store.set(sessionId, {
            kind: 'error',
            text: res.error?.message || String(res.error?.code || 'Command failed'),
          });
        } else if (res?.ok && res.value?.result?.kind === 'error') {
          store.set(sessionId, {
            kind: 'error',
            text: res.value.result.text || 'Command failed',
          });
        } else if (clearOnSuccess) {
          store.clear(sessionId);
        }
      } catch (error) {
        store.set(sessionId, {
          kind: 'error',
          text: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setBusy(false);
      }
    }

    function renderCloseGlyph() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      }, h('path', { d: 'M4.5 4.5l7 7 M11.5 4.5l-7 7' }));
    }

    function renderCommandOutputBox({ commandName, output, onDismiss, t }) {
      if (!output) return null;
      return h('div', { className: 'local-swarm-ui-output', 'data-kind': output.kind },
        h('div', { className: 'local-swarm-ui-output-head' },
          h('div', { className: 'local-swarm-ui-output-title' },
            h('span', null, `>_ /${commandName}`),
            h('span', { className: 'local-swarm-ui-pill' }, output.kind === 'error' ? t('error') : t('ok'))),
          h('button', {
            type: 'button', className: 'local-swarm-ui-icon-btn',
            title: t('dismiss'), 'aria-label': t('dismiss'),
            onClick: onDismiss,
          }, renderCloseGlyph(), h('span', { className: 'local-swarm-ui-sr' }, t('dismiss')))),
        output.text && h('pre', { className: 'local-swarm-ui-pre' }, output.text));
    }

    function formatShortRoute(route) {
      if (!route || !route.provider || !route.model) return '(unset)';
      return route.reasoningEffort
        ? `${route.provider}/${route.model}@${route.reasoningEffort}`
        : `${route.provider}/${route.model}`;
    }
    function clipDisplayTitle(raw, max = 35) {
      const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
      if (text.length <= max) return text;
      return `${text.slice(0, max)}...`;
    }

    function createSwarmDock(getRemoteRunner, openSwarmTab) {
      return function SwarmDock({ sessionId, useSession, useProjection, t }) {
        const state = typeof useProjection === 'function' ? useProjection('localSwarm') : null;
        const running = typeof useSession === 'function' ? Boolean(useSession((s) => s?.running)) : false;
        const { output, busy, setBusy } = useCommandFeedback(swarmOutputStore, sessionId, running);

        const enabled = Boolean(state && state.enabled);
        if (!enabled && !output) return null;

        const runRemoteCommand = typeof getRemoteRunner === 'function' ? getRemoteRunner() : null;
        const actionDisabled = busy || running;
        const runQuick = (line, clearOnSuccess = false) => {
          if (actionDisabled) return undefined;
          return executeDockCommand(getRemoteRunner, swarmOutputStore, sessionId, line, clearOnSuccess, setBusy);
        };

        const members = Object.values(state?.members ?? {});
        const activeCount = members.filter((m) => m.state !== 'killed').length;
        const workingCount = members.filter((m) => m.state === 'working').length;
        const fullTitle = typeof state?.title === 'string' ? state.title.trim() : '';
        const fullLabel = fullTitle ? `${t('badge')} · ${fullTitle}` : t('badge');
        const displayTitle = fullTitle ? clipDisplayTitle(fullTitle, 35) : '';
        const label = displayTitle ? `${t('badge')} · ${displayTitle}` : t('badge');
        const statsLine = `${workingCount} ${t('working')} · ${activeCount} ${t('members')} · ${state?.totalPosts ?? 0} ${t('posts')}`;

        return h('div', { className: 'local-swarm-ui-dock' },
          h('style', null, swarmStyles),
          enabled && h('div', { className: 'local-swarm-ui-bar', title: fullLabel },
            h('div', { className: 'local-swarm-ui-meta' },
              h('span', { className: 'local-swarm-badge local-swarm-dock-badge', title: fullLabel },
                h('span', { className: 'local-swarm-dot', 'aria-hidden': true }),
                h('span', { className: 'local-swarm-badge-text' }, label)),
              h('span', { className: 'local-swarm-dock-stats', title: statsLine }, statsLine)),
            h('div', { className: 'local-swarm-ui-actions' },
              typeof openSwarmTab === 'function' && sessionId && h('button', {
                type: 'button', className: 'local-swarm-ui-btn',
                onClick: () => openSwarmTab(sessionId),
              }, t('panel')),
              runRemoteCommand && sessionId && h('button', {
                type: 'button', className: 'local-swarm-ui-icon-btn', disabled: actionDisabled,
                title: t('turnOff'), 'aria-label': t('turnOff'),
                onClick: () => runQuick('/swarm off', true),
              }, renderCloseGlyph(), h('span', { className: 'local-swarm-ui-sr' }, t('turnOff'))))),
          renderCommandOutputBox({
            commandName: 'swarm',
            output,
            onDismiss: () => swarmOutputStore.clear(sessionId),
            t,
          }));
      };
    }

    function formatTimestamp(ts) {
      if (!ts || typeof ts !== 'number') return '';
      try {
        return new Date(ts).toTimeString().slice(0, 8);
      } catch {
        return '';
      }
    }

    function getPostPreview(body) {
      const text = typeof body === 'string' ? body : String(body ?? '');
      const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      return lines[0] ? lines[0].replace(/\s+/g, ' ') : '';
    }

    function getPostAlignment(post) {
      if (!post) return 'center';
      if (post.kind === 'system' || post.kind === 'status') return 'center';
      return post.from === 'coordinator' ? 'left' : 'right';
    }

    function getPostKindLabel(kind, t) {
      switch (kind) {
        case 'system': return t('kindSystem');
        case 'brief': return t('kindBrief');
        case 'post': return t('kindPost');
        case 'status': return t('kindStatus');
        default: return String(kind || 'post');
      }
    }

    function getMemberStateLabel(state, t) {
      switch (state) {
        case 'working': return t('stateWorking');
        case 'waiting': return t('stateWaiting');
        case 'paused': return t('statePaused');
        case 'stopped': return t('stateStopped');
        case 'killed': return t('stateKilled');
        default: return String(state || 'waiting');
      }
    }

    function clipToRectEdge(from, to, halfW, halfH) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (dx === 0 && dy === 0) return { x: to.x, y: to.y };
      const tx = dx === 0 ? Infinity : halfW / Math.abs(dx);
      const ty = dy === 0 ? Infinity : halfH / Math.abs(dy);
      const scale = Math.min(tx, ty, 1);
      return {
        x: to.x - dx * scale,
        y: to.y - dy * scale,
      };
    }

    const SWARM_GRAPH_LAYOUTS = ['radial', 'spine', 'horizontal', 'indented'];
    const DEFAULT_SWARM_GRAPH_LAYOUT = 'radial';
    const SWARM_LAYOUT_STORAGE_KEY = 'dsh-local-swarm:swarm-graph-layout';
    const SWARM_BOARD_SORT_STORAGE_KEY = 'dsh-local-swarm:swarm-board-sort';
    const SWARM_MIN_READABLE_SCALE = 0.76;

    function readSavedBoardSort() {
      try {
        const saved = typeof window !== 'undefined' && window?.localStorage?.getItem?.(SWARM_BOARD_SORT_STORAGE_KEY);
        return saved === 'asc' || saved === 'desc' ? saved : 'desc';
      } catch {
        return 'desc';
      }
    }

    function saveBoardSort(order) {
      if (order !== 'asc' && order !== 'desc') return;
      try {
        if (typeof window !== 'undefined' && window?.localStorage?.setItem) {
          window.localStorage.setItem(SWARM_BOARD_SORT_STORAGE_KEY, order);
        }
      } catch {
        /* ignore storage errors */
      }
    }

    function readSavedSwarmLayout() {
      try {
        const saved = typeof window !== 'undefined' && window?.localStorage?.getItem?.(SWARM_LAYOUT_STORAGE_KEY);
        return SWARM_GRAPH_LAYOUTS.includes(saved) ? saved : DEFAULT_SWARM_GRAPH_LAYOUT;
      } catch {
        return DEFAULT_SWARM_GRAPH_LAYOUT;
      }
    }

    function saveSwarmLayout(mode) {
      if (!SWARM_GRAPH_LAYOUTS.includes(mode)) return;
      try {
        if (typeof window !== 'undefined' && window?.localStorage?.setItem) {
          window.localStorage.setItem(SWARM_LAYOUT_STORAGE_KEY, mode);
        }
      } catch {
        /* ignore storage errors */
      }
    }

    function buildQuadPaths(p0, ctrl, p2, bidirectional, halfGap = 2.8) {
      const dx = p2.x - p0.x;
      const dy = p2.y - p0.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const quadStr = (sign, reverseDir) => {
        const ox = sign * halfGap * nx;
        const oy = sign * halfGap * ny;
        const sx = p0.x + ox;
        const sy = p0.y + oy;
        const cx = ctrl.x + ox;
        const cy = ctrl.y + oy;
        const ex = p2.x + ox;
        const ey = p2.y + oy;
        return reverseDir
          ? `M ${ex} ${ey} Q ${cx} ${cy} ${sx} ${sy}`
          : `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;
      };
      if (!bidirectional) {
        return { forwardD: quadStr(0, false), reverseD: null };
      }
      return {
        forwardD: quadStr(-1, false),
        reverseD: quadStr(1, true),
      };
    }

    function filterSwarmForGraph(swarm, filterMode = 'default') {
      const members = Object.values(swarm?.members ?? {});
      const posts = Array.isArray(swarm?.posts) ? swarm.posts : [];
      const memberMap = new Map(members.map((m) => [m.name, m]));
      const parentOf = new Map();
      for (const m of members) {
        parentOf.set(m.name, m.parent && m.parent !== m.name && memberMap.has(m.parent) ? m.parent : 'coordinator');
      }

      const validIds = new Set(['coordinator', ...memberMap.keys()]);
      const commNodeIds = new Set();
      for (const p of posts) {
        if (!validIds.has(p.from)) continue;
        for (const target of p.to ?? []) {
          if (!validIds.has(target) || p.from === target) continue;
          commNodeIds.add(p.from);
          commNodeIds.add(target);
        }
      }

      const protectedFromDefault = new Set();
      const markAncestors = (name, targetSet) => {
        let cur = name;
        const seen = new Set();
        while (cur && cur !== 'coordinator' && !seen.has(cur)) {
          seen.add(cur);
          targetSet.add(cur);
          cur = parentOf.get(cur);
        }
      };

      let activeCount = 0;
      let killedCount = 0;
      for (const m of members) {
        const isKilled = m.state === 'killed';
        if (isKilled) killedCount += 1;
        else activeCount += 1;
        if (!isKilled || commNodeIds.has(m.name)) {
          markAncestors(m.name, protectedFromDefault);
        }
      }

      const silentKilledIds = new Set();
      for (const m of members) {
        if (m.state === 'killed' && !commNodeIds.has(m.name) && !protectedFromDefault.has(m.name)) {
          silentKilledIds.add(m.name);
        }
      }

      const keptIds = new Set();
      if (filterMode === 'active') {
        for (const m of members) {
          if (m.state !== 'killed') markAncestors(m.name, keptIds);
        }
      } else if (filterMode === 'all') {
        for (const m of members) keptIds.add(m.name);
      } else {
        for (const m of members) {
          if (!silentKilledIds.has(m.name)) keptIds.add(m.name);
        }
      }

      const filteredMembers = {};
      for (const m of members) {
        if (keptIds.has(m.name)) filteredMembers[m.name] = m;
      }

      return {
        filteredSwarm: swarm ? { ...swarm, members: filteredMembers } : swarm,
        totalMembers: members.length,
        activeCount,
        killedCount,
        silentKilledCount: silentKilledIds.size,
        hiddenCount: members.length - keptIds.size,
      };
    }

    function buildSwarmGraphTopology(swarm, t) {
      const members = Object.values(swarm?.members ?? {});
      const posts = Array.isArray(swarm?.posts) ? swarm.posts : [];
      const memberMap = new Map(members.map((m) => [m.name, m]));

      const childrenByParent = new Map();
      childrenByParent.set('coordinator', []);
      for (const m of members) childrenByParent.set(m.name, []);

      for (const m of members) {
        const parentKey = m.parent && m.parent !== m.name && memberMap.has(m.parent) ? m.parent : 'coordinator';
        childrenByParent.get(parentKey).push(m.name);
      }

      // BFS tree construction guarantees every member is assigned a unique acyclic depth
      const treeChildren = new Map();
      const depthOf = new Map([['coordinator', 0]]);
      const visited = new Set(['coordinator']);
      const queue = ['coordinator'];
      while (queue.length > 0) {
        const current = queue.shift();
        const kids = [];
        for (const candidate of childrenByParent.get(current) ?? []) {
          if (visited.has(candidate)) continue;
          visited.add(candidate);
          depthOf.set(candidate, (depthOf.get(current) || 0) + 1);
          kids.push(candidate);
          queue.push(candidate);
        }
        treeChildren.set(current, kids);
      }

      for (const m of members) {
        if (visited.has(m.name)) continue;
        visited.add(m.name);
        depthOf.set(m.name, 1);
        treeChildren.get('coordinator').push(m.name);
        if (!treeChildren.has(m.name)) treeChildren.set(m.name, []);
      }

      const span = new Map();
      const calcSpan = (nodeId) => {
        const kids = treeChildren.get(nodeId) ?? [];
        if (kids.length === 0) {
          span.set(nodeId, 1);
          return 1;
        }
        let sum = 0;
        for (const k of kids) sum += calcSpan(k);
        const total = Math.max(1, sum);
        span.set(nodeId, total);
        return total;
      };
      calcSpan('coordinator');

      let maxDepth = 0;
      for (const d of depthOf.values()) {
        if (d > maxDepth) maxDepth = d;
      }

      const makePairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
      const hierarchyPairs = [];
      const hierarchyPairSet = new Map();
      for (const [parentId, kids] of treeChildren.entries()) {
        for (const kidId of kids) {
          const pairKey = makePairKey(parentId, kidId);
          const item = { key: `h:${parentId}:${kidId}`, pairKey, parentId, childId: kidId };
          hierarchyPairs.push(item);
          hierarchyPairSet.set(pairKey, item);
        }
      }

      const rawPairs = new Map();
      const validIds = new Set(['coordinator', ...memberMap.keys()]);
      for (const p of posts) {
        if (!validIds.has(p.from)) continue;
        for (const target of p.to ?? []) {
          if (!validIds.has(target) || p.from === target) continue;
          const a = p.from < target ? p.from : target;
          const b = p.from < target ? target : p.from;
          const pairKey = `${a}|${b}`;
          let entry = rawPairs.get(pairKey);
          if (!entry) {
            entry = { a, b, abCount: 0, baCount: 0, firstSender: p.from };
            rawPairs.set(pairKey, entry);
          }
          if (p.from === a) entry.abCount += 1;
          else entry.baCount += 1;
        }
      }

      const commPairKeys = new Set(rawPairs.keys());
      const commSpecs = [];
      for (const [pairKey, entry] of rawPairs.entries()) {
        const bidirectional = entry.abCount > 0 && entry.baCount > 0;
        let fromId;
        let toId;
        if (!bidirectional) {
          fromId = entry.abCount > 0 ? entry.a : entry.b;
          toId = entry.abCount > 0 ? entry.b : entry.a;
        } else if (entry.a === 'coordinator') {
          fromId = 'coordinator';
          toId = entry.b;
        } else if (entry.b === 'coordinator') {
          fromId = 'coordinator';
          toId = entry.a;
        } else {
          const da = depthOf.get(entry.a) || 0;
          const db = depthOf.get(entry.b) || 0;
          if (da !== db) {
            fromId = da < db ? entry.a : entry.b;
            toId = da < db ? entry.b : entry.a;
          } else {
            fromId = entry.firstSender;
            toId = entry.firstSender === entry.a ? entry.b : entry.a;
          }
        }
        const hierInfo = hierarchyPairSet.get(pairKey);
        commSpecs.push({
          key: pairKey,
          bidirectional,
          fromId,
          toId,
          isHierarchy: Boolean(hierInfo),
          hierParentId: hierInfo?.parentId ?? null,
          hierChildId: hierInfo?.childId ?? null,
        });
      }

      const makeNode = (nodeId, x, y) => {
        const member = memberMap.get(nodeId);
        return nodeId === 'coordinator'
          ? {
            name: 'coordinator',
            x,
            y,
            label: `@${t('coordinator')}`,
            sub: swarm?.title || 'coordinator',
            state: 'working',
            isRoot: true,
          }
          : {
            name: nodeId,
            x,
            y,
            label: `@${nodeId}`,
            sub: formatShortRoute(member?.model) || member?.workspace || '',
            state: member?.state || 'waiting',
            isRoot: false,
          };
      };

      return {
        members,
        memberMap,
        treeChildren,
        depthOf,
        span,
        maxDepth,
        hierarchyPairs,
        commPairKeys,
        commSpecs,
        makeNode,
      };
    }

    function computeRadialGraphLayout(topo) {
      const nodeW = 148;
      const nodeH = 50;
      const { memberMap, treeChildren, depthOf, span, maxDepth, commSpecs, makeNode } = topo;
      const positions = new Map();
      const topKids = treeChildren.get('coordinator') ?? [];

      if (topo.members.length === 0) {
        positions.set('coordinator', makeNode('coordinator', 210, 150));
        return { mode: 'radial', width: 420, height: 300, nodeW, nodeH, positions, hierPaths: [], commPaths: [] };
      }

      if (topo.members.length === 1 && topKids.length === 1) {
        positions.set('coordinator', makeNode('coordinator', 210, 96));
        positions.set(topKids[0], makeNode(topKids[0], 210, 214));
      } else {
        const rawPts = new Map([['coordinator', { x: 0, y: 0 }]]);
        const placedList = [{ x: 0, y: 0 }];
        const gapW = nodeW + 14;
        const gapH = nodeH + 14;
        const collidesWithAny = (ringPts) => {
          for (let i = 0; i < ringPts.length; i += 1) {
            const p = ringPts[i];
            for (const q of placedList) {
              if (Math.abs(p.x - q.x) < gapW && Math.abs(p.y - q.y) < gapH) return true;
            }
            for (let j = i + 1; j < ringPts.length; j += 1) {
              const q = ringPts[j];
              if (Math.abs(p.x - q.x) < gapW && Math.abs(p.y - q.y) < gapH) return true;
            }
          }
          return false;
        };

        const placeRing = (ids, startRx, startRy, angleOfMap, angleOffset = 0) => {
          let rx = startRx;
          let ry = startRy;
          let ringPts = [];
          for (let iter = 0; iter < 100; iter += 1) {
            ringPts = ids.map((id, i) => {
              const ang = angleOfMap ? (angleOfMap.get(id) || 0) : (-Math.PI / 2 + angleOffset + (i / ids.length) * Math.PI * 2);
              return { id, x: rx * Math.cos(ang), y: ry * Math.sin(ang) };
            });
            if (!collidesWithAny(ringPts)) break;
            rx += 14;
            ry += 14;
          }
          for (const pt of ringPts) {
            rawPts.set(pt.id, { x: pt.x, y: pt.y });
            placedList.push({ x: pt.x, y: pt.y });
          }
          return { rx, ry };
        };

        const chunkArray = (list, firstCap, nextCap) => {
          const out = [];
          let idx = 0;
          while (idx < list.length) {
            const cap = out.length === 0 ? firstCap : nextCap;
            out.push(list.slice(idx, idx + cap));
            idx += cap;
          }
          return out;
        };

        if (maxDepth === 1 && topKids.length > 5) {
          const workingKids = [];
          const otherActiveKids = [];
          const killedKids = [];
          for (const id of topKids) {
            const st = memberMap.get(id)?.state;
            if (st === 'killed') killedKids.push(id);
            else if (st === 'working') workingKids.push(id);
            else otherActiveKids.push(id);
          }
          const activeKids = [...workingKids, ...otherActiveKids];
          const rings = [
            ...chunkArray(activeKids, 8, 12),
            ...chunkArray(killedKids, 12, 16),
          ];
          let prevRx = 0;
          let prevRy = 0;
          for (let r = 0; r < rings.length; r += 1) {
            const ringIds = rings[r];
            if (ringIds.length === 0) continue;
            const startRx = r === 0 ? 165 : prevRx + 152;
            const startRy = r === 0 ? 145 : prevRy + 126;
            const angleOffset = r % 2 === 1 ? Math.PI / ringIds.length : 0;
            const placed = placeRing(ringIds, startRx, startRy, null, angleOffset);
            prevRx = placed.rx;
            prevRy = placed.ry;
          }
        } else {
          const leafKilledTop = maxDepth >= 2 && topKids.length >= 8
            ? topKids.filter((id) => memberMap.get(id)?.state === 'killed' && (treeChildren.get(id)?.length ?? 0) === 0)
            : [];
          const leafKilledSet = new Set(leafKilledTop);
          const getRadialKids = (parentId) => {
            const kids = treeChildren.get(parentId) ?? [];
            return parentId === 'coordinator' && leafKilledSet.size > 0
              ? kids.filter((id) => !leafKilledSet.has(id))
              : kids;
          };

          const angleOf = new Map([['coordinator', 0]]);
          const assignWedges = (parentId, wStart, wEnd) => {
            const kids = getRadialKids(parentId);
            if (kids.length === 0) return;
            if (kids.length === 1) {
              const k = kids[0];
              angleOf.set(k, (wStart + wEnd) / 2);
              assignWedges(k, wStart, wEnd);
              return;
            }
            let totalW = 0;
            for (const k of kids) totalW += Math.max(1, span.get(k) || 1);
            let cursor = wStart;
            for (const k of kids) {
              const share = ((Math.max(1, span.get(k) || 1)) / totalW) * (wEnd - wStart);
              const mid = cursor + share / 2;
              angleOf.set(k, mid);
              assignWedges(k, cursor, cursor + share);
              cursor += share;
            }
          };
          assignWedges('coordinator', -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);

          const nodesByDepth = [];
          for (let d = 0; d <= maxDepth; d += 1) nodesByDepth.push([]);
          for (const [id, d] of depthOf.entries()) {
            if (d === 1 && leafKilledSet.has(id)) continue;
            nodesByDepth[d].push(id);
          }

          let prevRx = 0;
          let prevRy = 0;
          for (let d = 1; d <= maxDepth; d += 1) {
            const ids = nodesByDepth[d];
            if (!ids || ids.length === 0) continue;
            const startRx = d === 1 ? 148 : prevRx + 148;
            const startRy = d === 1 ? 174 : prevRy + 128;
            const placed = placeRing(ids, startRx, startRy, angleOf);
            prevRx = placed.rx;
            prevRy = placed.ry;
          }

          if (leafKilledTop.length > 0) {
            const outerRings = chunkArray(leafKilledTop, 12, 16);
            for (let r = 0; r < outerRings.length; r += 1) {
              const ringIds = outerRings[r];
              const placed = placeRing(ringIds, prevRx + 152, prevRy + 126, null, Math.PI / ringIds.length);
              prevRx = placed.rx;
              prevRy = placed.ry;
            }
          }
        }

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const p of rawPts.values()) {
          if (p.x - nodeW / 2 < minX) minX = p.x - nodeW / 2;
          if (p.x + nodeW / 2 > maxX) maxX = p.x + nodeW / 2;
          if (p.y - nodeH / 2 < minY) minY = p.y - nodeH / 2;
          if (p.y + nodeH / 2 > maxY) maxY = p.y + nodeH / 2;
        }
        const hasPeerArcs = commSpecs.some((c) => c.fromId !== 'coordinator' && c.toId !== 'coordinator' && !c.isHierarchy);
        const pad = hasPeerArcs ? 54 : 40;
        const width = Math.max(420, Math.round(maxX - minX + pad * 2));
        const height = Math.max(300, Math.round(maxY - minY + pad * 2));
        const shiftX = (width - (maxX + minX)) / 2;
        const shiftY = (height - (maxY + minY)) / 2;
        for (const [id, p] of rawPts.entries()) {
          positions.set(id, makeNode(id, p.x + shiftX, p.y + shiftY));
        }

        return finalizeRadialEdges(positions, width, height, nodeW, nodeH, topo);
      }

      return finalizeRadialEdges(positions, 420, 300, nodeW, nodeH, topo);
    }

    function finalizeRadialEdges(positions, width, height, nodeW, nodeH, topo) {
      const { hierarchyPairs, commPairKeys, commSpecs } = topo;
      const coord = positions.get('coordinator') ?? { x: width / 2, y: height / 2 };
      const buildRadialEdge = (fromId, toId, isHubOrHier, bidirectional) => {
        const a = positions.get(fromId);
        const b = positions.get(toId);
        if (!a || !b) return { forwardD: '', reverseD: null };
        if (isHubOrHier) {
          const p0 = clipToRectEdge(b, a, nodeW / 2 + 2, nodeH / 2 + 2);
          const p2 = clipToRectEdge(a, b, nodeW / 2 + 2, nodeH / 2 + 2);
          return buildQuadPaths(p0, { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 }, p2, bidirectional, 2.8);
        }
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const vx = mx - coord.x;
        const vy = my - coord.y;
        const vl = Math.hypot(vx, vy);
        let ctrl;
        if (vl < 8) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          ctrl = { x: mx + (-dy / dist) * 70, y: my + (dx / dist) * 70 };
        } else {
          ctrl = { x: mx + (vx / vl) * 38, y: my + (vy / vl) * 38 };
        }
        const p0 = clipToRectEdge(ctrl, a, nodeW / 2 + 2, nodeH / 2 + 2);
        const p2 = clipToRectEdge(ctrl, b, nodeW / 2 + 2, nodeH / 2 + 2);
        return buildQuadPaths(p0, ctrl, p2, bidirectional, 2.8);
      };

      const hierPaths = [];
      for (const h of hierarchyPairs) {
        if (commPairKeys.has(h.pairKey)) continue;
        hierPaths.push({ key: h.key, d: buildRadialEdge(h.parentId, h.childId, true, false).forwardD });
      }
      const commPaths = commSpecs.map((ch) => {
        const isHubOrHier = ch.isHierarchy || ch.fromId === 'coordinator' || ch.toId === 'coordinator';
        return { key: ch.key, bidirectional: ch.bidirectional, ...buildRadialEdge(ch.fromId, ch.toId, isHubOrHier, ch.bidirectional) };
      });
      return { mode: 'radial', width, height, nodeW, nodeH, positions, hierPaths, commPaths };
    }

    function computeSpineGraphLayout(topo) {
      const nodeW = 148;
      const nodeH = 50;
      const rowGap = 22;
      const pitchY = nodeH + rowGap;
      const { treeChildren, maxDepth, hierarchyPairs, commPairKeys, commSpecs, makeNode } = topo;
      const maxExtraIndent = Math.min(2, Math.max(0, maxDepth - 1)) * 14;
      const leftX = 118 + maxExtraIndent;
      const spineX = leftX + 104;
      const rightX = spineX + 104;
      const width = rightX + 118 + maxExtraIndent;

      const positions = new Map([['coordinator', makeNode('coordinator', spineX, 48)]]);
      const sideOf = new Map();
      const colY = { left: 116, right: 116 };

      const placeSub = (id, side, depth) => {
        const indent = Math.min(2, Math.max(0, depth - 1)) * 14;
        const cx = side === 'left' ? leftX - indent : rightX + indent;
        const cy = colY[side];
        colY[side] += pitchY;
        sideOf.set(id, side);
        positions.set(id, makeNode(id, cx, cy));
        for (const kid of treeChildren.get(id) ?? []) {
          placeSub(kid, side, depth + 1);
        }
      };

      for (const topKid of treeChildren.get('coordinator') ?? []) {
        const side = colY.left <= colY.right ? 'left' : 'right';
        placeSub(topKid, side, 1);
      }

      const hasWorkers = (treeChildren.get('coordinator') ?? []).length > 0;
      const maxBottom = hasWorkers
        ? Math.max(73, colY.left - rowGap + nodeH / 2, colY.right - rowGap + nodeH / 2)
        : 73;
      const height = Math.max(250, Math.round(maxBottom + 36));
      const root = positions.get('coordinator');

      const spinePath = (workerId, oy, reverse) => {
        const w = positions.get(workerId);
        const side = sideOf.get(workerId);
        const sx = spineX + (side === 'left' ? -Math.abs(oy) : Math.abs(oy));
        const sy = root.y + nodeH / 2;
        const ex = side === 'left' ? w.x + nodeW / 2 + 1 : w.x - nodeW / 2 - 1;
        const ey = w.y + oy;
        const dirX = side === 'left' ? -1 : 1;
        const r = 8;
        return reverse
          ? `M ${ex} ${ey} L ${sx + dirX * r} ${ey} Q ${sx} ${ey} ${sx} ${ey - r} L ${sx} ${sy}`
          : `M ${sx} ${sy} L ${sx} ${ey - r} Q ${sx} ${ey} ${sx + dirX * r} ${ey} L ${ex} ${ey}`;
      };

      const subTreePath = (parentId, childId, off, reverse) => {
        const p = positions.get(parentId);
        const c = positions.get(childId);
        const side = sideOf.get(childId);
        const px = side === 'left' ? p.x + nodeW / 2 - 10 + off : p.x - nodeW / 2 + 10 + off;
        const py = p.y + nodeH / 2;
        const cx = side === 'left' ? c.x + nodeW / 2 + 1 : c.x - nodeW / 2 - 1;
        const cy = c.y + off;
        const dirX = side === 'left' ? -1 : 1;
        const r = 7;
        return reverse
          ? `M ${cx} ${cy} L ${px + dirX * r} ${cy} Q ${px} ${cy} ${px} ${cy - r} L ${px} ${py}`
          : `M ${px} ${py} L ${px} ${cy - r} Q ${px} ${cy} ${px + dirX * r} ${cy} L ${cx} ${cy}`;
      };

      const peerPath = (fromId, toId, bidirectional) => {
        const a = positions.get(fromId);
        const b = positions.get(toId);
        const sA = sideOf.get(fromId);
        const sB = sideOf.get(toId);
        if (sA && sB && sA !== sB && Math.abs(a.y - b.y) < 4) {
          const leftNode = a.x < b.x ? a : b;
          const rightNode = a.x < b.x ? b : a;
          const ltr = a === leftNode;
          const xL = leftNode.x + nodeW / 2 + 1;
          const xR = rightNode.x - nodeW / 2 - 1;
          const mk = (oy, rev) => (rev
            ? `M ${xR} ${leftNode.y + oy} L ${xL} ${leftNode.y + oy}`
            : `M ${xL} ${leftNode.y + oy} L ${xR} ${leftNode.y + oy}`);
          return bidirectional
            ? { forwardD: mk(-2.6, !ltr), reverseD: mk(2.6, ltr) }
            : { forwardD: mk(0, !ltr), reverseD: null };
        }
        if (sA && sA === sB) {
          const sign = sA === 'left' ? -1 : 1;
          const xA = sA === 'left' ? a.x - nodeW / 2 - 1 : a.x + nodeW / 2 + 1;
          const xB = sB === 'left' ? b.x - nodeW / 2 - 1 : b.x + nodeW / 2 + 1;
          const bow = Math.min(34, 18 + Math.abs(b.y - a.y) * 0.08);
          const ctrl = { x: (xA + xB) / 2 + sign * bow, y: (a.y + b.y) / 2 };
          return buildQuadPaths({ x: xA, y: a.y }, ctrl, { x: xB, y: b.y }, bidirectional, 2.5);
        }
        const ctrl = { x: spineX, y: (a.y + b.y) / 2 };
        const p0 = clipToRectEdge(ctrl, a, nodeW / 2 + 2, nodeH / 2 + 2);
        const p2 = clipToRectEdge(ctrl, b, nodeW / 2 + 2, nodeH / 2 + 2);
        return buildQuadPaths(p0, ctrl, p2, bidirectional, 2.5);
      };

      const hierLookup = new Map(hierarchyPairs.map((h) => [h.pairKey, h]));
      const hierPaths = [];
      for (const h of hierarchyPairs) {
        if (commPairKeys.has(h.pairKey)) continue;
        hierPaths.push({
          key: h.key,
          d: h.parentId === 'coordinator' ? spinePath(h.childId, 0, false) : subTreePath(h.parentId, h.childId, 0, false),
        });
      }

      const commPaths = commSpecs.map((ch) => {
        const h = hierLookup.get(ch.key);
        if (h) {
          const down = ch.fromId === h.parentId;
          if (h.parentId === 'coordinator') {
            return ch.bidirectional
              ? { key: ch.key, bidirectional: true, forwardD: spinePath(h.childId, -2.6, !down), reverseD: spinePath(h.childId, 2.6, down) }
              : { key: ch.key, bidirectional: false, forwardD: spinePath(h.childId, 0, !down), reverseD: null };
          }
          return ch.bidirectional
            ? { key: ch.key, bidirectional: true, forwardD: subTreePath(h.parentId, h.childId, -2.4, !down), reverseD: subTreePath(h.parentId, h.childId, 2.4, down) }
            : { key: ch.key, bidirectional: false, forwardD: subTreePath(h.parentId, h.childId, 0, !down), reverseD: null };
        }
        return { key: ch.key, bidirectional: ch.bidirectional, ...peerPath(ch.fromId, ch.toId, ch.bidirectional) };
      });

      return { mode: 'spine', width, height, nodeW, nodeH, positions, hierPaths, commPaths };
    }

    function computeHorizontalGraphLayout(topo) {
      const nodeW = 148;
      const nodeH = 50;
      const pitchX = 192;
      const pitchY = 66;
      const padX = 24;
      const padY = 28;
      const { treeChildren, depthOf, span, maxDepth, hierarchyPairs, commPairKeys, commSpecs, makeNode } = topo;
      const totalUnits = span.get('coordinator') || 1;
      const positions = new Map();

      const place = (id, topUnit) => {
        const mySpan = span.get(id) || 1;
        const depth = depthOf.get(id) || 0;
        positions.set(id, makeNode(id, padX + nodeW / 2 + depth * pitchX, padY + (topUnit + mySpan / 2) * pitchY));
        let cursor = topUnit;
        for (const kid of treeChildren.get(id) ?? []) {
          place(kid, cursor);
          cursor += span.get(kid) || 1;
        }
      };
      place('coordinator', 0);

      const width = Math.max(400, Math.round(padX * 2 + nodeW + maxDepth * pitchX + 44));
      const height = Math.max(250, Math.round(padY * 2 + totalUnits * pitchY));
      const hCubic = (p, c, oy, rev) => {
        const x1 = p.x + nodeW / 2 + 1;
        const x2 = c.x - nodeW / 2 - 1;
        const midX = (x1 + x2) / 2;
        const y1 = p.y + oy;
        const y2 = c.y + oy;
        return rev
          ? `M ${x2} ${y2} C ${midX} ${y2}, ${midX} ${y1}, ${x1} ${y1}`
          : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
      };

      const hierLookup = new Map(hierarchyPairs.map((h) => [h.pairKey, h]));
      const hierPaths = [];
      for (const h of hierarchyPairs) {
        if (commPairKeys.has(h.pairKey)) continue;
        hierPaths.push({ key: h.key, d: hCubic(positions.get(h.parentId), positions.get(h.childId), 0, false) });
      }

      const commPaths = commSpecs.map((ch) => {
        const h = hierLookup.get(ch.key);
        if (h) {
          const p = positions.get(h.parentId);
          const c = positions.get(h.childId);
          const fwdRight = ch.fromId === h.parentId;
          return ch.bidirectional
            ? { key: ch.key, bidirectional: true, forwardD: hCubic(p, c, -2.6, !fwdRight), reverseD: hCubic(p, c, 2.6, fwdRight) }
            : { key: ch.key, bidirectional: false, forwardD: hCubic(p, c, 0, !fwdRight), reverseD: null };
        }
        const a = positions.get(ch.fromId);
        const b = positions.get(ch.toId);
        if (Math.abs(a.x - b.x) < 4) {
          const xEdge = a.x + nodeW / 2 + 1;
          const bow = Math.min(36, 18 + Math.abs(b.y - a.y) * 0.14);
          const ctrl = { x: xEdge + bow, y: (a.y + b.y) / 2 };
          return { key: ch.key, bidirectional: ch.bidirectional, ...buildQuadPaths({ x: xEdge, y: a.y }, ctrl, { x: xEdge, y: b.y }, ch.bidirectional, 2.5) };
        }
        const ctrl = { x: (a.x + b.x) / 2, y: Math.max(8, Math.min(a.y, b.y) - 24) };
        const p0 = clipToRectEdge(ctrl, a, nodeW / 2 + 2, nodeH / 2 + 2);
        const p2 = clipToRectEdge(ctrl, b, nodeW / 2 + 2, nodeH / 2 + 2);
        return { key: ch.key, bidirectional: ch.bidirectional, ...buildQuadPaths(p0, ctrl, p2, ch.bidirectional, 2.5) };
      });

      return { mode: 'horizontal', width, height, nodeW, nodeH, positions, hierPaths, commPaths };
    }

    function computeIndentedGraphLayout(topo) {
      const nodeW = 148;
      const nodeH = 50;
      const pitchY = 62;
      const indentStep = 24;
      const baseLeft = 24;
      const padY = 26;
      const { treeChildren, depthOf, hierarchyPairs, commSpecs, makeNode } = topo;
      const order = [];
      const walk = (id) => {
        order.push(id);
        for (const kid of treeChildren.get(id) ?? []) walk(kid);
      };
      walk('coordinator');

      let maxRight = 0;
      const positions = new Map();
      order.forEach((id, idx) => {
        const depth = depthOf.get(id) || 0;
        const cx = baseLeft + depth * indentStep + nodeW / 2;
        const cy = padY + nodeH / 2 + idx * pitchY;
        if (cx + nodeW / 2 > maxRight) maxRight = cx + nodeW / 2;
        positions.set(id, makeNode(id, cx, cy));
      });

      const railX = maxRight + 12;
      const sortedComms = [...commSpecs].sort((u, v) => {
        const du = Math.abs(positions.get(u.fromId).y - positions.get(u.toId).y);
        const dv = Math.abs(positions.get(v.fromId).y - positions.get(v.toId).y);
        return du - dv;
      });

      const width = Math.max(340, Math.round(railX + 34 + Math.min(110, sortedComms.length * 11)));
      const height = Math.max(250, Math.round(padY * 2 + Math.max(0, order.length - 1) * pitchY + nodeH));

      const hierPaths = hierarchyPairs.map((h) => {
        const p = positions.get(h.parentId);
        const c = positions.get(h.childId);
        const px = p.x - nodeW / 2 + 12;
        const py = p.y + nodeH / 2;
        const cx = c.x - nodeW / 2 - 1;
        const cy = c.y;
        return {
          key: h.key,
          d: `M ${px} ${py} L ${px} ${cy - 6} Q ${px} ${cy} ${px + 6} ${cy} L ${cx} ${cy}`,
        };
      });

      const commPaths = sortedComms.map((ch, idx) => {
        const a = positions.get(ch.fromId);
        const b = positions.get(ch.toId);
        const ax = a.x + nodeW / 2 + 2;
        const bx = b.x + nodeW / 2 + 2;
        const spanNorm = Math.abs(b.y - a.y) / Math.max(1, height);
        const arcOut = railX + 18 + (idx % 6) * 11 + spanNorm * 46;
        const mk = (oy, rev) => {
          const sx = ax;
          const sy = a.y + oy;
          const ex = bx;
          const ey = b.y + oy;
          const c1x = arcOut + oy * 1.4;
          const c2x = arcOut + oy * 1.4;
          return rev
            ? `M ${ex} ${ey} C ${c2x} ${ey}, ${c1x} ${sy}, ${sx} ${sy}`
            : `M ${sx} ${sy} C ${c1x} ${sy}, ${c2x} ${ey}, ${ex} ${ey}`;
        };
        return ch.bidirectional
          ? { key: ch.key, bidirectional: true, forwardD: mk(-2.5, false), reverseD: mk(2.5, true) }
          : { key: ch.key, bidirectional: false, forwardD: mk(0, false), reverseD: null };
      });

      return { mode: 'indented', width, height, nodeW, nodeH, positions, hierPaths, commPaths };
    }

    function computeSwarmGraphLayout(swarm, t, requestedMode = DEFAULT_SWARM_GRAPH_LAYOUT) {
      const mode = SWARM_GRAPH_LAYOUTS.includes(requestedMode) ? requestedMode : DEFAULT_SWARM_GRAPH_LAYOUT;
      const topo = buildSwarmGraphTopology(swarm, t);
      switch (mode) {
        case 'spine': return computeSpineGraphLayout(topo);
        case 'horizontal': return computeHorizontalGraphLayout(topo);
        case 'indented': return computeIndentedGraphLayout(topo);
        case 'radial':
        default:
          return computeRadialGraphLayout(topo);
      }
    }

    function computeSwarmFocusView(layout, stageW, stageH) {
      const safeW = stageW > 40 ? stageW : 360;
      const safeH = stageH > 40 ? stageH : 480;
      const fitScale = Math.min(safeW / layout.width, safeH / layout.height);
      if (!Number.isFinite(fitScale) || fitScale <= 0 || fitScale >= SWARM_MIN_READABLE_SCALE) {
        return { scale: 1, tx: 0, ty: 0 };
      }
      const scale = Math.min(3.5, SWARM_MIN_READABLE_SCALE / fitScale);
      const coord = layout.positions.get('coordinator') ?? { x: layout.width / 2, y: layout.height / 2 };
      const visW = safeW / fitScale;
      const visH = safeH / fitScale;
      const leftU = (layout.width - visW) / 2;
      const topU = (layout.height - visH) / 2;

      if (layout.mode === 'radial') {
        return {
          scale,
          tx: layout.width / 2 - coord.x * scale,
          ty: layout.height / 2 - coord.y * scale,
        };
      }
      if (layout.mode === 'horizontal') {
        const tx = layout.width * scale <= visW
          ? layout.width / 2 - (layout.width / 2) * scale
          : (leftU + 16 / fitScale) - (coord.x - layout.nodeW / 2) * scale;
        const ty = layout.height * scale <= visH
          ? layout.height / 2 - (layout.height / 2) * scale
          : layout.height / 2 - coord.y * scale;
        return { scale, tx, ty };
      }
      // spine / indented: center horizontally and keep coordinator just below top toolbars
      const tx = layout.width / 2 - (layout.width / 2) * scale;
      const ty = layout.height * scale <= visH
        ? layout.height / 2 - (layout.height / 2) * scale
        : (topU + 66 / fitScale) - coord.y * scale;
      return { scale, tx, ty };
    }

    function SwarmGraphCanvas({ swarm, t }) {
      const reactMod = typeof require === 'function' ? require('react') : null;
      const useHookState = typeof reactMod?.useState === 'function' ? reactMod.useState : useState;
      const useHookRef = typeof reactMod?.useRef === 'function' ? reactMod.useRef : (init) => ({ current: init });
      const useHookEffect = typeof reactMod?.useEffect === 'function' ? reactMod.useEffect : () => {};

      const [layoutMode, setLayoutMode] = useHookState(() => readSavedSwarmLayout());
      const [graphFilter, setGraphFilter] = useHookState('default');
      const [stageSize, setStageSize] = useHookState({ width: 360, height: 480 });
      const filterInfo = filterSwarmForGraph(swarm, graphFilter);
      const layout = computeSwarmGraphLayout(filterInfo.filteredSwarm, t, layoutMode);
      const { width, height, nodeW, nodeH, positions, hierPaths, commPaths } = layout;
      const focusView = computeSwarmFocusView(layout, stageSize.width, stageSize.height);

      const [view, setView] = useHookState(() => focusView);
      const [dragging, setDragging] = useHookState(false);
      const stageRef = useHookRef(null);
      const svgRef = useHookRef(null);
      const dragRef = useHookRef(null);
      const userAdjustedRef = useHookRef(false);

      const safeStageW = stageSize.width > 40 ? stageSize.width : 360;
      const safeStageH = stageSize.height > 40 ? stageSize.height : 480;
      const fitScale = Math.min(safeStageW / width, safeStageH / height) || 1;
      const clampScale = (s) => Math.max(0.35, Math.min(Math.max(3.2, focusView.scale * 2.2), s));

      useHookEffect(() => {
        const el = stageRef.current;
        if (!el) return undefined;
        const measure = () => {
          const rect = el.getBoundingClientRect?.();
          if (!rect || rect.width <= 40 || rect.height <= 40) return;
          const w = Math.round(rect.width);
          const hVal = Math.round(rect.height);
          setStageSize((prev) => (prev.width === w && prev.height === hVal ? prev : { width: w, height: hVal }));
        };
        measure();
        let ro = null;
        if (typeof ResizeObserver === 'function') {
          ro = new ResizeObserver(measure);
          ro.observe(el);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('resize', measure);
        }
        return () => {
          ro?.disconnect?.();
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('resize', measure);
          }
        };
      }, []);

      useHookEffect(() => {
        if (!userAdjustedRef.current) {
          setView(focusView);
        }
      }, [layoutMode, graphFilter, width, height, stageSize.width, stageSize.height]);

      const zoomAtSvgPoint = (factor, ux, uy) => {
        userAdjustedRef.current = true;
        setView((prev) => {
          const nextScale = clampScale(prev.scale * factor);
          const ratio = nextScale / prev.scale;
          return {
            scale: nextScale,
            tx: ux - (ux - prev.tx) * ratio,
            ty: uy - (uy - prev.ty) * ratio,
          };
        });
      };

      const zoomBy = (factor) => zoomAtSvgPoint(factor, width / 2, height / 2);
      const resetView = () => {
        userAdjustedRef.current = false;
        setView(focusView);
      };
      const fitAllView = () => {
        userAdjustedRef.current = true;
        setView({ scale: 1, tx: 0, ty: 0 });
      };
      const selectLayout = (nextMode) => {
        if (!SWARM_GRAPH_LAYOUTS.includes(nextMode)) return;
        saveSwarmLayout(nextMode);
        userAdjustedRef.current = false;
        const nextLayout = computeSwarmGraphLayout(filterInfo.filteredSwarm, t, nextMode);
        setLayoutMode(nextMode);
        setView(computeSwarmFocusView(nextLayout, stageSize.width, stageSize.height));
      };
      const selectFilter = (nextFilter) => {
        if (nextFilter !== 'active' && nextFilter !== 'default' && nextFilter !== 'all') return;
        userAdjustedRef.current = false;
        const nextInfo = filterSwarmForGraph(swarm, nextFilter);
        const nextLayout = computeSwarmGraphLayout(nextInfo.filteredSwarm, t, layoutMode);
        setGraphFilter(nextFilter);
        setView(computeSwarmFocusView(nextLayout, stageSize.width, stageSize.height));
      };

      useHookEffect(() => {
        const el = stageRef.current;
        if (!el || typeof el.addEventListener !== 'function') return undefined;
        const onWheel = (e) => {
          e.preventDefault();
          const svgEl = svgRef.current;
          const rect = svgEl && typeof svgEl.getBoundingClientRect === 'function'
            ? svgEl.getBoundingClientRect()
            : { left: 0, top: 0, width, height };
          const renderScale = rect.width > 0 && rect.height > 0
            ? Math.min(rect.width / width, rect.height / height)
            : 1;
          const offsetX = (rect.width - width * renderScale) / 2;
          const offsetY = (rect.height - height * renderScale) / 2;
          const ux = renderScale > 0 ? (e.clientX - rect.left - offsetX) / renderScale : width / 2;
          const uy = renderScale > 0 ? (e.clientY - rect.top - offsetY) / renderScale : height / 2;
          const factor = Math.exp(-e.deltaY * 0.0014);
          zoomAtSvgPoint(factor, ux, uy);
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
      }, [width, height]);

      useHookEffect(() => {
        if (!dragging || typeof window === 'undefined') return undefined;
        const onMouseMove = (e) => {
          const state = dragRef.current;
          if (!state) return;
          const dx = (e.clientX - state.startX) / state.renderScale;
          const dy = (e.clientY - state.startY) / state.renderScale;
          setView((prev) => ({ ...prev, tx: state.startTx + dx, ty: state.startTy + dy }));
        };
        const onMouseUp = () => {
          dragRef.current = null;
          setDragging(false);
        };
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
        return () => {
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('mouseup', onMouseUp);
        };
      }, [dragging]);

      const handleMouseDown = (e) => {
        if (e.button !== 0) return;
        if (e.target && typeof e.target.closest === 'function') {
          if (
            e.target.closest('.local-swarm-graph-tools')
            || e.target.closest('.local-swarm-graph-layouts')
            || e.target.closest('.local-swarm-graph-filters')
          ) {
            return;
          }
        }
        const svgEl = svgRef.current;
        const rect = svgEl && typeof svgEl.getBoundingClientRect === 'function'
          ? svgEl.getBoundingClientRect()
          : { width, height };
        const renderScale = rect.width > 0 && rect.height > 0
          ? Math.min(rect.width / width, rect.height / height)
          : 1;
        userAdjustedRef.current = true;
        dragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          startTx: view.tx,
          startTy: view.ty,
          renderScale: renderScale || 1,
        };
        setDragging(true);
      };

      const stateColors = { working: '#10b981', waiting: '#3b82f6', paused: '#f59e0b', stopped: '#6b7280', killed: '#9ca3af' };
      const layoutChoices = [
        { id: 'radial', labelKey: 'layoutRadial', tipKey: 'layoutRadialTip' },
        { id: 'spine', labelKey: 'layoutSpine', tipKey: 'layoutSpineTip' },
        { id: 'horizontal', labelKey: 'layoutHorizontal', tipKey: 'layoutHorizontalTip' },
        { id: 'indented', labelKey: 'layoutIndented', tipKey: 'layoutIndentedTip' },
      ];
      const filterChoices = filterInfo.killedCount > 0
        ? (filterInfo.silentKilledCount > 0
          ? [
            { id: 'active', label: `${t('filterActive')} (${filterInfo.activeCount})`, tip: t('filterActiveTip'), active: graphFilter === 'active' },
            { id: 'default', label: `${t('filterDefault')} (-${filterInfo.silentKilledCount})`, tip: `${t('filterDefaultTip')} (${filterInfo.silentKilledCount})`, active: graphFilter === 'default' },
            { id: 'all', label: `${t('filterAll')} (${filterInfo.totalMembers})`, tip: t('filterAllTip'), active: graphFilter === 'all' },
          ]
          : [
            { id: 'active', label: `${t('filterActive')} (${filterInfo.activeCount})`, tip: t('filterActiveTip'), active: graphFilter === 'active' },
            { id: 'all', label: `${t('filterAll')} (${filterInfo.totalMembers})`, tip: t('filterAllTip'), active: graphFilter !== 'active' },
          ])
        : [];
      const fitFrameGlyph = h('svg', {
        width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      }, h('path', { d: 'M2.5 5.5v-3h3 M10.5 2.5h3v3 M13.5 10.5v3h-3 M5.5 13.5h-3v-3' }));

      const renderCommLane = (laneKey, d, color) => h('g', { key: laneKey },
        h('path', {
          d,
          fill: 'none',
          stroke: color,
          strokeOpacity: 0.42,
          strokeWidth: 1.35,
          strokeDasharray: '4 4',
        }),
        h('path', {
          d,
          className: 'local-swarm-flow-dots',
          fill: 'none',
          stroke: color,
          strokeOpacity: 0.95,
          strokeWidth: 3.2,
          strokeLinecap: 'round',
          strokeDasharray: '0.1 35.9',
        }));

      return h('div', {
        ref: stageRef,
        className: 'local-swarm-graph-stage',
        'data-layout': layoutMode,
        'data-dragging': dragging ? 'true' : undefined,
        onMouseDown: handleMouseDown,
      },
      h('svg', {
        ref: svgRef,
        viewBox: `0 0 ${width} ${height}`,
        width: '100%',
        height: '100%',
        style: { display: 'block', minHeight: '360px' },
        role: 'img',
        'aria-label': t('graph'),
      },
      h('g', { transform: `translate(${view.tx} ${view.ty}) scale(${view.scale})` },
        hierPaths.map((edge) => h('path', {
          key: edge.key,
          d: edge.d,
          fill: 'none',
          stroke: 'currentColor',
          strokeOpacity: 0.24,
          strokeWidth: 1.5,
        })),
        commPaths.map((ch) => (ch.bidirectional
          ? h('g', { key: ch.key, 'data-comm-mode': 'bidirectional' },
            renderCommLane('fwd', ch.forwardD, '#8b5cf6'),
            renderCommLane('rev', ch.reverseD, '#10b981'))
          : h('g', { key: ch.key, 'data-comm-mode': 'unidirectional' },
            renderCommLane('u', ch.forwardD, '#8b5cf6')))),
        [...positions.entries()].map(([name, node]) => {
          const color = stateColors[node.state] || '#6b7280';
          const dotState = node.isRoot ? (swarm?.enabled ? 'working' : 'stopped') : node.state;
          const dotColor = node.isRoot ? '#8b5cf6' : color;
          const hasPulse = dotState === 'working' || dotState === 'waiting';
          const x = node.x - nodeW / 2;
          const y = node.y - nodeH / 2;
          const labelText = String(node.label || '').slice(0, 18);
          const subText = String(node.sub || '').slice(0, 22);
          return h('g', { key: name, opacity: node.state === 'killed' ? 0.52 : 1 },
            h('rect', {
              x,
              y,
              width: nodeW,
              height: nodeH,
              rx: 10,
              fill: 'var(--dsw-alias-bg-base, #ffffff)',
              stroke: node.isRoot ? '#8b5cf6' : color,
              strokeWidth: node.isRoot ? 1.8 : 1.35,
              strokeDasharray: node.state === 'killed' ? '3 2' : undefined,
            }),
            hasPulse && h('circle', {
              className: 'local-swarm-svg-halo',
              'data-state': dotState,
              cx: x + 13,
              cy: node.y - 7,
              r: 3.8,
              fill: dotColor,
            }),
            h('circle', {
              className: hasPulse ? 'local-swarm-svg-dot' : undefined,
              'data-state': dotState,
              cx: x + 13,
              cy: node.y - 7,
              r: 3.8,
              fill: dotColor,
            }),
            h('text', {
              x: x + 22,
              y: node.y - 3,
              fontSize: 11.5,
              fontWeight: 600,
              fill: 'currentColor',
              textAnchor: 'start',
            }, labelText),
            h('text', {
              x: x + 10,
              y: node.y + 13,
              fontSize: 9.5,
              opacity: 0.65,
              fill: 'currentColor',
              textAnchor: 'start',
            }, subText));
        }))),
      h('div', { className: 'local-swarm-graph-layouts', role: 'group', 'aria-label': t('layoutGroup') },
        layoutChoices.map((choice) => h('button', {
          key: choice.id,
          type: 'button',
          className: 'local-swarm-layout-btn',
          'data-layout': choice.id,
          'data-active': layoutMode === choice.id ? 'true' : undefined,
          'aria-pressed': layoutMode === choice.id ? 'true' : 'false',
          title: t(choice.tipKey),
          onClick: () => selectLayout(choice.id),
        }, t(choice.labelKey)))),
      h('div', { className: 'local-swarm-graph-tools' },
        h('button', {
          type: 'button',
          className: 'local-swarm-graph-btn',
          'aria-label': t('zoomOut'),
          title: t('zoomOut'),
          onClick: () => zoomBy(0.8),
        }, '−'),
        h('button', {
          type: 'button',
          className: 'local-swarm-graph-btn',
          'aria-label': t('resetView'),
          title: t('resetView'),
          onClick: resetView,
        }, `${Math.round(view.scale * fitScale * 100)}%`),
        h('button', {
          type: 'button',
          className: 'local-swarm-graph-btn',
          'aria-label': t('zoomIn'),
          title: t('zoomIn'),
          onClick: () => zoomBy(1.25),
        }, '+'),
        h('button', {
          type: 'button',
          className: 'local-swarm-graph-btn',
          'aria-label': t('fitView'),
          title: t('fitView'),
          onClick: fitAllView,
        }, fitFrameGlyph)),
      filterChoices.length > 0 && h('div', { className: 'local-swarm-graph-filters', role: 'group', 'aria-label': t('filterGroup') },
        filterChoices.map((fc) => h('button', {
          key: fc.id,
          type: 'button',
          className: 'local-swarm-filter-btn',
          'data-filter': fc.id,
          'data-active': fc.active ? 'true' : undefined,
          'aria-pressed': fc.active ? 'true' : 'false',
          title: fc.tip,
          onClick: () => selectFilter(fc.id),
        }, fc.label))),
      h('div', { className: 'local-swarm-graph-legend' },
        h('span', { className: 'local-swarm-legend-item' },
          h('span', { className: 'local-swarm-state-dot', 'data-state': 'working' }),
          t('stateWorking')),
        h('span', { className: 'local-swarm-legend-item' },
          h('span', { className: 'local-swarm-state-dot', 'data-state': 'waiting' }),
          t('stateWaiting')),
        h('span', { className: 'local-swarm-legend-item' },
          h('span', { className: 'local-swarm-state-dot', 'data-state': 'killed' }),
          t('stateKilled')),
        h('span', { className: 'local-swarm-legend-item' },
          h('svg', { width: 18, height: 8, viewBox: '0 0 18 8', 'aria-hidden': true },
            h('line', { x1: 1, y1: 4, x2: 17, y2: 4, stroke: '#8b5cf6', strokeWidth: 1.5, strokeDasharray: '3 2' })),
          t('oneWayEdge')),
        h('span', { className: 'local-swarm-legend-item' },
          h('svg', { width: 18, height: 10, viewBox: '0 0 18 10', 'aria-hidden': true },
            h('line', { x1: 1, y1: 3, x2: 17, y2: 3, stroke: '#8b5cf6', strokeWidth: 1.4, strokeDasharray: '3 2' }),
            h('line', { x1: 1, y1: 7, x2: 17, y2: 7, stroke: '#10b981', strokeWidth: 1.4, strokeDasharray: '3 2' })),
          t('twoWayEdge'))));
    }

    function SwarmTabTitle({ t }) {
      return [
        h('svg', {
          key: 'icon',
          viewBox: '0 0 16 16',
          width: 15,
          height: 15,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: 'false',
          style: { flex: 'none', display: 'block' },
        }, h('path', { d: 'M8 3.2a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 1 0 0-3.4z M3.6 10.2a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2z M12.4 10.2a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2z M7.1 6.4 4.5 10.4 M8.9 6.4 11.5 10.4 M5.2 11.8h5.6' })),
        h('span', { key: 'label', style: { paddingRight: '30px' } }, t('tabTitle')),
      ];
    }

    function createSwarmPanel(getRemoteRunner) {
      return function SwarmPanel({ sessionId, useProjection, t }) {
        const swarm = typeof useProjection === 'function' ? useProjection('localSwarm') : null;

        const [activeTab, setActiveTab] = useState('board');
        const [boardSort, setBoardSort] = useState(() => readSavedBoardSort());
        const [killing, setKilling] = useState(null);
        const [expandedPosts, setExpandedPosts] = useState({});
        const [expandedMembers, setExpandedMembers] = useState({});

        const runRemoteCommand = typeof getRemoteRunner === 'function' ? getRemoteRunner() : null;
        const members = Object.values(swarm?.members ?? {});
        const posts = Array.isArray(swarm?.posts) ? swarm.posts : [];

        const latestLiveByAuthor = new Map();
        for (const [idx, p] of posts.entries()) {
          if (!p || p.kind === 'brief' || p.kind === 'system') continue;
          latestLiveByAuthor.set(p.from, { post: p, seq: (swarm.totalPosts - posts.length) + idx + 1 });
        }

        const orderedMembers = [...members].reverse();
        const indexedPosts = posts.map((post, idx) => ({ post, seq: (swarm.totalPosts - posts.length) + idx + 1 }));
        const orderedPosts = boardSort === 'asc' ? indexedPosts : [...indexedPosts].reverse();

        const toggleBoardSort = () => {
          const next = boardSort === 'asc' ? 'desc' : 'asc';
          saveBoardSort(next);
          setBoardSort(next);
        };

        const handleKill = async (workerName) => {
          if (!runRemoteCommand || !sessionId || killing) return;
          setKilling(workerName);
          try {
            await executeDockCommand(getRemoteRunner, swarmOutputStore, sessionId, `/swarm kill ${workerName}`, true, () => {});
          } finally {
            setKilling(null);
          }
        };

        const togglePost = (postId) => {
          setExpandedPosts((prev) => ({ ...(prev || {}), [postId]: !(prev && prev[postId]) }));
        };

        const allPostsExpanded = posts.length > 0 && posts.every((p) => !!(expandedPosts && expandedPosts[p.id]));
        const toggleAllPosts = () => {
          if (allPostsExpanded) {
            setExpandedPosts({});
            return;
          }
          const next = {};
          for (const p of posts) next[p.id] = true;
          setExpandedPosts(next);
        };

        const toggleMemberLive = (memberName) => {
          setExpandedMembers((prev) => ({ ...(prev || {}), [memberName]: !(prev && prev[memberName]) }));
        };

        const renderLiveDisclosure = (key, liveInfo) => {
          if (!liveInfo) return null;
          const isOpen = !!(expandedMembers && expandedMembers[key]);
          const preview = getPostPreview(liveInfo.post.body);
          return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            h('button', {
              type: 'button',
              className: 'local-swarm-live-btn',
              'aria-expanded': isOpen ? 'true' : 'false',
              onClick: () => toggleMemberLive(key),
            },
            h('span', null, isOpen ? '▾' : '▸'),
            h('span', { style: { fontWeight: 600 } }, `#${liveInfo.seq}`),
            h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              `${t('latestInput')}: ${preview}`)),
            isOpen && h('div', { className: 'local-swarm-live-box' }, liveInfo.post.body));
        };

        const bodyStyle = activeTab === 'graph'
          ? { overflow: 'hidden', padding: '10px 12px', display: 'flex', flexDirection: 'column' }
          : undefined;

        return h('div', { className: 'local-swarm-panel' },
          h('style', null, swarmStyles),
          h('div', { className: 'local-swarm-head' },
            h('div', { className: 'local-swarm-title-row' },
              h('span', { className: 'local-swarm-title', title: swarm?.title || t('panelTitle') }, swarm?.title || t('panelTitle')),
              h('span', { className: 'local-swarm-badge' },
                h('span', { className: 'local-swarm-dot', 'aria-hidden': true }),
                swarm?.enabled ? t('on') : t('off'))),
            swarm?.defaultWorktree && h('div', { className: 'local-swarm-stats' },
              swarm?.defaultWorktree && h('span', { className: 'local-swarm-chip' }, t('worktree')))),
          h('div', { className: 'local-swarm-tabs' },
            h('div', { className: 'local-swarm-tabs-left', role: 'tablist' },
              ['board', 'members', 'graph'].map((tabKey) => h('button', {
                key: tabKey,
                type: 'button',
                role: 'tab',
                className: 'local-swarm-tab',
                'data-active': activeTab === tabKey ? 'true' : undefined,
                onClick: () => setActiveTab(tabKey),
              }, tabKey === 'members' ? t('roster') : t(tabKey)))),
            activeTab === 'board' && h('button', {
              type: 'button',
              className: 'local-swarm-sort-btn',
              'data-sort': boardSort,
              title: boardSort === 'asc' ? t('sortToNewestTip') : t('sortToOldestTip'),
              'aria-label': boardSort === 'asc' ? t('sortToNewestTip') : t('sortToOldestTip'),
              onClick: toggleBoardSort,
            },
            h('svg', {
              width: 12,
              height: 12,
              viewBox: '0 0 16 16',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
              'aria-hidden': true,
              focusable: 'false',
            }, h('path', {
              d: boardSort === 'asc'
                ? 'M5.5 13V3 M5.5 3L3 5.5 M5.5 3L8 5.5 M10.5 3v10 M10.5 13l-2-2 M10.5 13l2-2'
                : 'M5.5 3v10 M5.5 13L3 10.5 M5.5 13L8 10.5 M10.5 13V3 M10.5 3l-2 2 M10.5 3l2 2',
            })),
            h('span', null, boardSort === 'asc' ? t('sortOldest') : t('sortNewest')))),
          h('div', { className: 'local-swarm-body', style: bodyStyle },
            !swarm?.enabled && posts.length === 0 && members.length === 0
              ? h('div', { className: 'local-swarm-empty' }, t('emptySwarm'))
              : activeTab === 'board'
                ? (posts.length === 0
                  ? h('div', { className: 'local-swarm-empty' }, t('emptyBoard'))
                  : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 } },
                    h('div', { className: 'local-swarm-toolbar' },
                      h('span', null, `${posts.length} ${t('posts')}`),
                      h('button', {
                        type: 'button',
                        className: 'local-swarm-link-btn',
                        onClick: toggleAllPosts,
                      }, allPostsExpanded ? t('collapseAll') : t('expandAll'))),
                    h('div', { className: 'local-swarm-feed' },
                      orderedPosts.map(({ post: p, seq }) => {
                        const isExpanded = !!(expandedPosts && expandedPosts[p.id]);
                        const align = getPostAlignment(p);
                        const preview = getPostPreview(p.body);
                        const targetsText = p.to?.length ? `→ ${p.to.map((r) => `@${r}`).join(', ')}` : '';
                        return h('div', {
                          key: p.id,
                          className: 'local-swarm-msg-card',
                          'data-align': align,
                          'data-expanded': isExpanded ? 'true' : undefined,
                        },
                        h('button', {
                          type: 'button',
                          className: 'local-swarm-msg-trigger',
                          'aria-expanded': isExpanded ? 'true' : 'false',
                          onClick: () => togglePost(p.id),
                        },
                        h('div', { className: 'local-swarm-msg-top' },
                          h('span', { className: 'local-swarm-msg-meta' },
                            h('span', { className: 'local-swarm-seq' }, `#${seq}`),
                            h('span', { className: 'local-swarm-kind', 'data-kind': p.kind || 'post' },
                              getPostKindLabel(p.kind, t)),
                            h('span', { className: 'local-swarm-author' }, `@${p.from}`),
                            targetsText && h('span', { className: 'local-swarm-target' }, targetsText)),
                          h('span', { className: 'local-swarm-right-meta' },
                            h('span', { className: 'local-swarm-time' }, formatTimestamp(p.ts)),
                            h('span', { className: 'local-swarm-chevron', 'aria-hidden': true }, '▸'))),
                        !isExpanded && preview && h('div', { className: 'local-swarm-preview' }, preview)),
                        isExpanded && h('div', { className: 'local-swarm-msg-body' },
                          h('div', { className: 'local-swarm-msg' }, p.body)));
                      }))))
                : activeTab === 'members'
                  ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 } },
                    h('div', { className: 'local-swarm-list' },
                      orderedMembers.map((m) => h('div', { key: m.name, className: 'local-swarm-row' },
                        h('div', { className: 'local-swarm-row-main' },
                          h('span', { className: 'local-swarm-row-left' },
                            h('span', { className: 'local-swarm-state-dot', 'data-state': m.state }),
                            h('span', { className: 'local-swarm-author' }, `@${m.name}`),
                            h('span', { className: 'local-swarm-ui-pill' }, getMemberStateLabel(m.state, t)),
                            m.roleName && h('span', { className: 'local-swarm-ui-pill' }, m.roleName),
                            m.role && m.role !== 'worker' && h('span', { className: 'local-swarm-ui-pill' },
                              m.role === 'verifier' ? t('roleVerifier') : t('roleMonitor'))),
                          h('span', { className: 'local-swarm-row-actions' },
                            m.state !== 'killed' && runRemoteCommand && sessionId && h('button', {
                              type: 'button',
                              className: 'local-swarm-kill-btn',
                              disabled: killing === m.name,
                              onClick: () => handleKill(m.name),
                            }, t('kill')))),
                        h('div', { className: 'local-swarm-sub' },
                          `${formatShortRoute(m.model)} · ${m.workspace}${m.worktreeBranch ? ` (${m.worktreeBranch})` : ''} · @${m.parent}`),
                        renderLiveDisclosure(m.name, latestLiveByAuthor.get(m.name)))),
                      h('div', { key: 'coordinator', className: 'local-swarm-row' },
                        h('div', { className: 'local-swarm-row-main' },
                          h('span', { className: 'local-swarm-row-left' },
                            h('span', { className: 'local-swarm-state-dot', 'data-state': 'working' }),
                            h('span', { className: 'local-swarm-author' }, `@${t('coordinator')}`),
                            h('span', { className: 'local-swarm-ui-pill' }, t('rootRole')))),
                        renderLiveDisclosure('coordinator', latestLiveByAuthor.get('coordinator')))))
                  : h(SwarmGraphCanvas, { swarm, t })));
      };
    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        let runRemoteCommand = null;
        ctx.inject(['remote', 'remote.commands'], scope => {
          runRemoteCommand = (id, line) => scope.remote.commands.execute(id, line, []);
          scope.effect(() => () => { runRemoteCommand = null; });
        });
        const getRunner = () => runRemoteCommand;
        let sidebarController = null;
        const openSwarmTab = (sessionId) => {
          if (!sidebarController || !sessionId) return;
          if (typeof sidebarController.openTabIn === 'function') {
            sidebarController.openTabIn(sessionId, SWARM_TAB_KIND);
          } else if (typeof sidebarController.openTab === 'function') {
            sidebarController.openTab(SWARM_TAB_KIND);
          }
          if (typeof sidebarController.isExpanded === 'function' && !sidebarController.isExpanded()) {
            sidebarController.toggleExpanded?.();
          }
        };
        ctx.effect(() => ctx.locale.register(swarmLocale, { en: swarmEn, zh: swarmZh }), 'local-swarm: swarm locale');
        const SwarmDock = createSwarmDock(getRunner, openSwarmTab);
        const SwarmPanel = createSwarmPanel(getRunner);
        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'local-swarm', order: 16, locale: swarmLocale,
        }, SwarmDock));
          ctx.inject(['sidebarRight', 'sidebarRightTabs'], (sCtx) => {
            sidebarController = sCtx.sidebarRight;
            const tSwarm = typeof ctx.locale?.bind === 'function' ? ctx.locale.bind(swarmLocale) : (k) => k;
            const disposeType = sCtx.sidebarRightTabs.register({
              id: SWARM_TAB_ID,
              kind: SWARM_TAB_KIND,
              title: () => tSwarm('tabTitle'),
            });
            const disposeBody = ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab', key: SWARM_TAB_ID, locale: swarmLocale,
            }, SwarmPanel));
            const disposeTitle = ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab.title', key: SWARM_TAB_ID, locale: swarmLocale,
            }, SwarmTabTitle));
            sCtx.effect?.(() => () => {
              if (typeof disposeType === 'function') disposeType();
              if (typeof disposeBody === 'function') disposeBody();
              if (typeof disposeTitle === 'function') disposeTitle();
              sidebarController = null;
            }, 'local-swarm: swarm sidebar tab');
          });
        ctx.effect(() => () => swarmOutputStore.clearAll());
      },
    };
  },
});
