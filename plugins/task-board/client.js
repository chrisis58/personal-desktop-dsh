window.__ModuleLoader__.load({
  id: '@local/task-board',
  factory(require) {
    // Adapted from dsh-antigravity-preset 0.8.7 and 0.9.3 (MIT). See spec-swarm/LICENSE.
    function specSwarmClient(require) {
      const { createElement: h, useState, useEffect, useSyncExternalStore } = require('react');
      const swarmKey = 'specSwarmV2';
      const swarmStyles = `
.spec-swarm-ui-dock { box-sizing:border-box; width:calc(100% - var(--dsh-composer-side-clearance, 16px) * 2 - var(--dsh-composer-dock-inset, 8px) * 4); max-width:calc(var(--dsh-composer-card-max-width, 780px) - var(--dsh-composer-dock-inset, 8px) * 4); margin:0 auto; display:flex; flex-direction:column; gap:6px; min-width:0; color:var(--dsw-alias-label-primary); font-size:13px; }
.spec-swarm-ui-bar { isolation:isolate; box-sizing:border-box; width:100%; height:36px; border:0; border-radius:var(--dsw-radius-md, 10px); --dsw-elevation-stroke-color:var(--dsw-alias-border-l1); box-shadow:var(--dsw-elevation-panel, 0 1px 3px rgba(0,0,0,.06), 0 0 0 1px var(--dsw-alias-border-l1)); display:flex; align-items:center; justify-content:space-between; gap:10px; padding:4px 5px 4px 10px; position:relative; min-width:0; }
.spec-swarm-ui-bar::before { z-index:-1; border-radius:inherit; background:var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1)); backdrop-filter:var(--dsw-menu-backdrop-filter); content:""; pointer-events:none; position:absolute; inset:0; }
.spec-swarm-ui-meta { display:flex; align-items:center; gap:8px; min-width:0; flex:1; overflow:hidden; container:spec-swarm-meta / inline-size; }
.spec-swarm-ui-bar[data-phase="executing"] .spec-swarm-ui-phase { background:rgba(16,185,129,.10); color:#059669; }
.spec-swarm-ui-bar[data-phase="reviewing"] .spec-swarm-ui-phase { background:rgba(245,158,11,.12); color:#d97706; }
.spec-swarm-ui-bar[data-phase="executing"] .spec-swarm-ui-dot { background:#10b981; }
.spec-swarm-ui-bar[data-phase="reviewing"] .spec-swarm-ui-dot { background:#f59e0b; }
.spec-swarm-ui-actions { display:flex; align-items:center; gap:2px; flex:none; }
.spec-swarm-ui-btn { border:none; border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; height:26px; padding:0 9px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.spec-swarm-ui-btn:hover:not(:disabled) { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); }
.spec-swarm-ui-btn:disabled { opacity:.45; cursor:not-allowed; }
.spec-swarm-ui-stop:hover:not(:disabled) { background:rgba(239,68,68,.10); color:var(--dsw-alias-state-error-primary, #e15050); }
.spec-swarm-ui-stop:focus-visible { outline:2px solid var(--dsw-alias-brand-primary, #5689ec); outline-offset:1px; }
.spec-swarm-ui-icon-btn { width:28px; height:28px; border:none; border-radius:999px; background:transparent; color:var(--dsw-alias-label-tertiary); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; padding:0; transition:background .12s ease, color .12s ease; }
.spec-swarm-ui-icon-btn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-secondary); }
.spec-swarm-ui-icon-btn:disabled { opacity:.45; cursor:not-allowed; }
.spec-swarm-ui-sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.spec-swarm-ui-output { isolation:isolate; box-sizing:border-box; border:0; border-radius:var(--dsw-radius-md, 10px); --dsw-elevation-stroke-color:var(--dsw-alias-border-l1); box-shadow:var(--dsw-elevation-panel, 0 1px 3px rgba(0,0,0,.06), 0 0 0 1px var(--dsw-alias-border-l1)); padding:8px 10px 10px; position:relative; min-width:0; }
.spec-swarm-ui-output::before { z-index:-1; border-radius:inherit; background:var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1)); backdrop-filter:var(--dsw-menu-backdrop-filter); content:""; pointer-events:none; position:absolute; inset:0; }
.spec-swarm-ui-output[data-kind="error"] { --dsw-elevation-stroke-color:color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 45%, transparent); }
.spec-swarm-ui-output-head { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:24px; }
.spec-swarm-ui-output-title { display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:500; color:var(--dsw-alias-label-primary); }
.spec-swarm-ui-pill { font-size:11px; padding:1px 7px; border-radius:999px; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); color:var(--dsw-alias-label-secondary); font-weight:500; }
.spec-swarm-ui-output[data-kind="error"] .spec-swarm-ui-pill { color:var(--dsw-alias-state-error-primary, #e5484d); background:color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 12%, transparent); }
.spec-swarm-ui-output[data-kind="error"] .spec-swarm-ui-pre { color:var(--dsw-alias-state-error-primary, #e5484d); }
.spec-swarm-badge { display:inline-flex; align-items:center; gap:6px; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:500; line-height:18px; white-space:nowrap; flex:none; background:rgba(139,92,246,.12); color:var(--dsw-alias-state-done-primary,#7c3aed); }
.spec-swarm-dock-badge { flex:0 1 auto; min-width:0; max-width:min(380px, 60%); overflow:hidden; }
.spec-swarm-badge-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.spec-swarm-dock-stats { flex:0 0 auto; white-space:nowrap; font-size:12.5px; color:var(--dsw-alias-label-tertiary); }
.spec-swarm-dock-count { display:none; }
@container spec-swarm-meta (max-width:360px) {
  .spec-swarm-dock-badge { max-width:100%; }
  .spec-swarm-dock-detail { display:none; }
  .spec-swarm-dock-count { display:inline; }
}
@container spec-swarm-meta (max-width:145px) {
  .spec-swarm-dock-stats { display:none; }
}
.spec-swarm-dot { width:6px; height:6px; border-radius:50%; flex:none; background:#8b5cf6; }
.spec-swarm-panel { display:flex; flex-direction:column; height:100%; min-height:0; color:var(--dsw-alias-label-primary); font-size:13px; background:var(--dsw-alias-bg-base); }
.spec-swarm-head { container-type:inline-size; padding:10px 14px; border-bottom:1px solid var(--dsw-alias-border-l1); display:flex; flex-direction:column; gap:8px; flex:none; }
.spec-swarm-title-row { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; }
.spec-swarm-title-row > .spec-swarm-title { flex:1; }
.spec-swarm-title-row > .spec-swarm-badge { order:1; }
@container (max-width: 440px) {
  .spec-swarm-title-row > .spec-swarm-stats { order:2; flex-basis:100%; }
}
.spec-swarm-title { font-size:14px; font-weight:600; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.spec-swarm-stats { display:flex; flex-wrap:wrap; align-items:center; gap:6px; font-size:11.5px; color:var(--dsw-alias-label-secondary); }
.spec-swarm-chip { padding:1px 7px; border-radius:999px; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); font-variant-numeric:tabular-nums; }
.spec-swarm-tabs { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 14px; border-bottom:1px solid var(--dsw-alias-border-l1); flex:none; }
.spec-swarm-tabs-left { display:flex; align-items:center; gap:4px; }
.spec-swarm-tab { border:none; border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; font-weight:500; padding:4px 10px; cursor:pointer; }
.spec-swarm-tab[data-active="true"] { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); color:var(--dsw-alias-label-primary); }
.spec-swarm-sort-btn { display:inline-flex; align-items:center; gap:4px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; font-weight:500; line-height:16px; padding:3px 8px; cursor:pointer; white-space:nowrap; transition:background .12s ease, color .12s ease, border-color .12s ease; }
.spec-swarm-sort-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-primary); }
.spec-swarm-body { flex:1; min-height:0; overflow:auto; padding:10px 12px; display:flex; flex-direction:column; gap:8px; }
.spec-swarm-toolbar { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:11.5px; color:var(--dsw-alias-label-secondary); padding:0 2px 2px; flex:none; }
.spec-swarm-link-btn { border:none; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; padding:2px 6px; border-radius:6px; cursor:pointer; }
.spec-swarm-link-btn:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); }
.spec-swarm-feed { display:flex; flex-direction:column; gap:8px; min-width:0; }
.spec-swarm-msg-card { border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-1); min-width:0; max-width:92%; width:fit-content; overflow:hidden; transition:border-color .15s ease, background-color .15s ease; }
.spec-swarm-msg-card[data-align="left"] { align-self:flex-start; border-left:3px solid #8b5cf6; border-top-left-radius:4px; }
.spec-swarm-msg-card[data-align="right"] { align-self:flex-end; border-right:3px solid #10b981; border-top-right-radius:4px; background:rgba(16,185,129,.04); }
.spec-swarm-msg-card[data-align="center"] { align-self:stretch; width:100%; max-width:100%; border-style:dashed; background:transparent; }
.spec-swarm-msg-card[data-expanded="true"] { width:92%; }
.spec-swarm-msg-card[data-align="center"][data-expanded="true"] { width:100%; }
.spec-swarm-msg-trigger { width:100%; border:none; background:transparent; color:inherit; font:inherit; text-align:left; padding:7px 10px; display:flex; flex-direction:column; gap:4px; cursor:pointer; min-width:0; }
.spec-swarm-msg-trigger:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.05)); }
.spec-swarm-msg-top { display:flex; align-items:center; justify-content:space-between; gap:8px; min-width:0; width:100%; }
.spec-swarm-msg-meta { display:flex; align-items:center; gap:5px; min-width:0; flex:1; flex-wrap:wrap; }
.spec-swarm-seq { font-size:10.5px; font-weight:600; font-variant-numeric:tabular-nums; padding:0 5px; border-radius:999px; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-secondary); flex:none; }
.spec-swarm-kind { font-size:10.5px; font-weight:500; padding:0 6px; border-radius:999px; flex:none; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.10)); color:var(--dsw-alias-label-secondary); }
.spec-swarm-kind[data-kind="brief"] { background:rgba(139,92,246,.13); color:#7c3aed; }
.spec-swarm-kind[data-kind="post"] { background:rgba(16,185,129,.13); color:#059669; }
.spec-swarm-kind[data-kind="status"] { background:rgba(59,130,246,.13); color:#2563eb; }
.spec-swarm-kind[data-kind="system"] { background:rgba(107,114,128,.13); color:var(--dsw-alias-label-secondary); }
.spec-swarm-author { display:inline-flex; align-items:center; gap:5px; font-weight:600; font-size:12px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.spec-swarm-target { font-size:11.5px; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:140px; }
.spec-swarm-right-meta { display:inline-flex; align-items:center; gap:5px; flex:none; }
.spec-swarm-time { font-size:10.5px; color:var(--dsw-alias-label-tertiary); flex:none; font-variant-numeric:tabular-nums; }
.spec-swarm-chevron { font-size:10px; color:var(--dsw-alias-label-tertiary); transition:transform .15s ease; display:inline-block; }
.spec-swarm-msg-card[data-expanded="true"] .spec-swarm-chevron { transform:rotate(90deg); }
.spec-swarm-preview { font-size:12px; line-height:1.4; color:var(--dsw-alias-label-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; width:100%; }
.spec-swarm-msg-body { padding:0 10px 9px; border-top:1px solid var(--dsw-alias-border-l1); padding-top:8px; }
.spec-swarm-msg { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; font-family:inherit; font-size:12.5px; line-height:1.55; color:var(--dsw-alias-label-primary); user-select:text; }
.spec-swarm-list { display:flex; flex-direction:column; min-width:0; }
.spec-swarm-row { display:flex; flex-direction:column; gap:5px; padding:9px 4px; border-bottom:1px solid var(--dsw-alias-border-l1); min-width:0; }
.spec-swarm-row:last-child { border-bottom:none; }
.spec-swarm-row-main { display:flex; align-items:center; justify-content:space-between; gap:8px; min-width:0; }
.spec-swarm-row-left { display:flex; flex-wrap:wrap; align-items:center; gap:7px; min-width:0; flex:1; }
.spec-swarm-row-actions { display:inline-flex; align-items:center; gap:6px; flex:none; }
.spec-swarm-sub { font-size:11.5px; color:var(--dsw-alias-label-secondary); overflow-wrap:anywhere; padding-left:14px; }
.spec-swarm-report { display:flex; flex-direction:column; gap:4px; min-width:0; }
.spec-swarm-report-preview { grid-column:1/-1; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; font-size:12px; line-height:1.55; color:var(--dsw-alias-label-primary); }
.spec-swarm-live-btn[aria-expanded=true] .spec-swarm-report-preview { display:none; }
.spec-swarm-updated { font-size:11px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.spec-swarm-live-btn { margin-left:14px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; padding:6px 8px; cursor:pointer; display:grid; grid-template-columns:minmax(0,1fr) auto; gap:4px; text-align:start; }
.spec-swarm-live-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); color:var(--dsw-alias-label-primary); }
.spec-swarm-live-box { margin-left:14px; padding:6px 8px; border-left:2px solid #8b5cf6; background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.05)); border-radius:0 6px 6px 0; font-size:12px; line-height:1.45; white-space:pre-wrap; overflow-wrap:anywhere; color:var(--dsw-alias-label-primary); user-select:text; }
.spec-swarm-kill-btn { border:1px solid transparent; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; padding:2px 7px; cursor:pointer; }
.spec-swarm-kill-btn:hover:not(:disabled) { border-color:rgba(229,72,77,.35); background:rgba(229,72,77,.08); color:#e5484d; }
.spec-swarm-kill-btn:disabled { opacity:.5; cursor:wait; }
.spec-swarm-empty { padding:24px 12px; text-align:center; color:var(--dsw-alias-label-secondary); font-size:12.5px; line-height:1.6; }
.spec-swarm-state-dot { width:7px; height:7px; border-radius:50%; flex:none; background:#6b7280; }
.spec-swarm-state-dot[data-state="working"] { background:#10b981; animation:spec-swarm-breathe-working 1.8s ease-in-out infinite; }
.spec-swarm-state-dot[data-state="waiting"] { background:#3b82f6; animation:spec-swarm-breathe-waiting 2.4s ease-in-out infinite; }
.spec-swarm-state-dot[data-state="paused"] { background:#f59e0b; }
.spec-swarm-state-dot[data-state="killed"] { background:#9ca3af; }
@keyframes spec-swarm-breathe-working {
  0%, 100% { box-shadow:0 0 0 0 rgba(16,185,129,.42); opacity:1; transform:scale(1); }
  50% { box-shadow:0 0 0 4px rgba(16,185,129,.10); opacity:.78; transform:scale(.92); }
}
@keyframes spec-swarm-breathe-waiting {
  0%, 100% { box-shadow:0 0 0 0 rgba(59,130,246,.38); opacity:1; transform:scale(1); }
  50% { box-shadow:0 0 0 4px rgba(59,130,246,.08); opacity:.72; transform:scale(.92); }
}
@keyframes spec-swarm-svg-halo {
  0%, 100% { transform:scale(1); opacity:.58; }
  50% { transform:scale(2.35); opacity:0; }
}
@keyframes spec-swarm-svg-core {
  0%, 100% { transform:scale(1); opacity:1; }
  50% { transform:scale(.88); opacity:.68; }
}
.spec-swarm-svg-halo { transform-box:fill-box; transform-origin:center; pointer-events:none; }
.spec-swarm-svg-halo[data-state="working"] { animation:spec-swarm-svg-halo 1.8s ease-in-out infinite; }
.spec-swarm-svg-halo[data-state="waiting"] { animation:spec-swarm-svg-halo 2.4s ease-in-out infinite; }
.spec-swarm-svg-dot { transform-box:fill-box; transform-origin:center; }
.spec-swarm-svg-dot[data-state="working"] { animation:spec-swarm-svg-core 1.8s ease-in-out infinite; }
.spec-swarm-svg-dot[data-state="waiting"] { animation:spec-swarm-svg-core 2.4s ease-in-out infinite; }
@keyframes spec-swarm-flow {
  from { stroke-dashoffset:36; }
  to { stroke-dashoffset:0; }
}
.spec-swarm-flow-dots { animation:spec-swarm-flow 1.4s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .spec-swarm-state-dot[data-state="working"],
  .spec-swarm-state-dot[data-state="waiting"],
  .spec-swarm-svg-halo,
  .spec-swarm-svg-dot,
  .spec-swarm-flow-dots { animation:none; }
}
.spec-swarm-graph-stage { position:relative; flex:1; min-height:360px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; overflow:hidden; background-color:var(--dsw-alias-bg-layer-1, transparent); background-image:radial-gradient(rgba(127,127,127,.22) 1px, transparent 1px); background-size:16px 16px; cursor:grab; user-select:none; touch-action:none; }
.spec-swarm-graph-stage[data-dragging="true"] { cursor:grabbing; }
.spec-swarm-graph-layouts { position:absolute; top:8px; left:8px; display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); backdrop-filter:blur(6px); z-index:2; }
.spec-swarm-layout-btn { border:none; border-radius:5px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; font-weight:500; height:24px; padding:0 7px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.spec-swarm-layout-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); color:var(--dsw-alias-label-primary); }
.spec-swarm-layout-btn[data-active="true"] { background:rgba(139,92,246,.14); color:#7c3aed; font-weight:600; }
.spec-swarm-graph-tools { position:absolute; top:8px; right:8px; display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); backdrop-filter:blur(6px); z-index:2; }
.spec-swarm-graph-btn { border:none; border-radius:5px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:11.5px; font-weight:500; min-width:24px; height:24px; padding:0 6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; font-variant-numeric:tabular-nums; }
.spec-swarm-graph-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }
.spec-swarm-graph-filters { position:absolute; top:40px; right:8px; display:inline-flex; align-items:center; gap:2px; padding:3px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); backdrop-filter:blur(6px); z-index:2; }
.spec-swarm-filter-btn { border:none; border-radius:5px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; font-weight:500; height:22px; padding:0 6px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; transition:background .12s ease, color .12s ease; }
.spec-swarm-filter-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); color:var(--dsw-alias-label-primary); }
.spec-swarm-filter-btn[data-active="true"] { background:rgba(139,92,246,.14); color:#7c3aed; font-weight:600; }
.spec-swarm-graph-legend { position:absolute; left:8px; bottom:8px; display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:4px 8px; border-radius:7px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base, rgba(255,255,255,.9)); font-size:10.5px; color:var(--dsw-alias-label-secondary); pointer-events:none; }
.spec-swarm-legend-item { display:inline-flex; align-items:center; gap:4px; }
`;
      const swarmLocale = 'spec-swarm';
      const SWARM_TAB_ID = '@local/task-board/spec-swarm';
      const SWARM_TAB_KIND = 'spec-swarm';
      const swarmEn = {
        badge: 'Spec Swarm',
        tabTitle: 'Spec Swarm',
        panelTitle: 'Spec Swarm Cluster',
        on: 'Active',
        off: 'Inactive',
        panel: 'Panel',
        turnOff: 'Stop team',
        dismiss: 'Dismiss',
        ok: 'OK',
        error: 'Error',
        running: 'Running…',
        working: 'working',
        runningCount: 'working', waitingCount: 'waiting', pausedCount: 'paused', stoppedCount: 'stopped',
        members: 'members',
        posts: 'posts',
        board: 'Board',
        roster: 'Members',
        graph: 'Graph',
        kill: 'Kill',
        emptySwarm: 'Spec Swarm starts when your Manager delegates work on a bound Change.',
        emptyBoard: 'No messages posted to the Spec Swarm board yet.',
        coordinator: 'Coordinator',
        worktree: 'worktree',
        orchestratorLabel: 'Orchestrator',
        expandAll: 'Expand all',
        collapseAll: 'Collapse all',
        sortNewest: 'Newest',
        sortOldest: 'Oldest',
        sortToOldestTip: 'Newest first — click to sort oldest first',
        sortToNewestTip: 'Oldest first — click to sort newest first',
        latestInput: 'Latest report',
        noLiveInput: 'No recent report',
        updated: 'Updated', timeLocale: 'en', justNow: 'just now',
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
        cmdLabel: 'Spec Swarm',
        cmdDesc: 'Enable or manage native multi-agent Spec Swarm collaboration',
      };
      const swarmZh = {
        badge: 'Spec Swarm',
        tabTitle: 'Spec Swarm',
        panelTitle: 'Spec Swarm 协作面板',
        on: '运行中',
        off: '未开启',
        panel: '面板',
        turnOff: '停止团队',
        dismiss: '关闭提示',
        ok: '完成',
        error: '错误',
        running: '执行中…',
        working: '执行中',
        runningCount: '人执行中', waitingCount: '人等待', pausedCount: '人暂停', stoppedCount: '人已停止',
        members: '成员',
        posts: '消息',
        board: '消息板',
        roster: '成员',
        graph: '关系图',
        kill: '终止',
        emptySwarm: 'Manager 为已绑定的变更分派工作后，Spec Swarm 将自动启动。',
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
        latestInput: '最近汇报',
        noLiveInput: '暂无近期汇报',
        updated: '更新于', timeLocale: 'zh', justNow: '刚刚',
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
        cmdLabel: 'Spec Swarm',
        cmdDesc: '开启或管理原生多智能体 Spec Swarm 协作',
      };

      // Dock and panel share one in-flight command per team. Reusing a session
      // after /stop or a preset change must not resurrect its old feedback.
      const commands = new Map();
      const listeners = new Set();
      function subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
      function updateCommand(id, entry) {
        if (entry) commands.set(id, entry);
        else if (!commands.delete(id)) return;
        for (const listener of listeners) listener();
      }

      function useSwarmCommand(getRunner, sessionId, swarm, running = false) {
        const epoch = swarm?.teamEpoch;
        const active = !!(swarm?.presetActive && swarm.enabled);
        const entry = useSyncExternalStore(subscribe, () => commands.get(sessionId));
        const current = active && entry?.epoch === epoch ? entry : null;
        useEffect(() => {
          if (!swarm || !entry || commands.get(sessionId) !== entry) return;
          if (!current || (running && !current.busy)) updateCommand(sessionId);
        }, [sessionId, swarm, entry, current, running]);

        const run = async line => {
          const runner = getRunner();
          const previous = commands.get(sessionId);
          if (!active || running || !sessionId || !runner || (previous?.busy && previous.epoch === epoch)) return;
          const request = { busy: true, epoch };
          updateCommand(sessionId, request);
          let error;
          try {
            const res = await runner(sessionId, line);
            if (res?.ok === false) error = res.error?.message || String(res.error?.code || 'Command failed');
            else if (res?.value?.result?.kind === 'error') error = res.value.result.text || 'Command failed';
          } catch (cause) {
            error = cause instanceof Error ? cause.message : String(cause);
          }
          if (commands.get(sessionId) === request) {
            updateCommand(sessionId, error ? { epoch, output: { kind: 'error', text: error } } : null);
          }
        };
        return { run, busy: !!current?.busy, output: current?.output, dismiss: () => updateCommand(sessionId) };
      }

      function renderPowerGlyph() {
        return h('svg', {
          width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
          stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round',
          'aria-hidden': true, focusable: 'false',
        }, h('path', { d: 'M12 2v10 M6 5.8a9 9 0 1 0 12 0' }));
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
        return h('div', { className: 'spec-swarm-ui-output', 'data-kind': output.kind },
          h('div', { className: 'spec-swarm-ui-output-head' },
            h('div', { className: 'spec-swarm-ui-output-title' },
              h('span', null, `>_ /${commandName}`),
              h('span', { className: 'spec-swarm-ui-pill' }, output.kind === 'error' ? t('error') : t('ok'))),
            h('button', {
              type: 'button', className: 'spec-swarm-ui-icon-btn',
              title: t('dismiss'), 'aria-label': t('dismiss'),
              onClick: onDismiss,
            }, renderCloseGlyph(), h('span', { className: 'spec-swarm-ui-sr' }, t('dismiss')))),
          output.text && h('pre', { className: 'spec-swarm-ui-pre' }, output.text));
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
          const state = useProjection?.(swarmKey);
          const running = typeof useSession === 'function' ? Boolean(useSession((s) => s?.running)) : false;
          const { output, busy, run, dismiss } = useSwarmCommand(getRemoteRunner, sessionId, state, running);
          if (!state?.presetActive || !state.enabled) return null;

          const runRemoteCommand = typeof getRemoteRunner === 'function' ? getRemoteRunner() : null;
          const actionDisabled = busy || running;

          const members = Object.values(state?.members ?? {});
          const activeCount = members.filter((m) => m.state !== 'killed').length;
          const workingCount = members.filter((m) => m.state === 'working').length;
          const fullTitle = typeof state?.title === 'string' ? state.title.trim() : '';
          const fullLabel = fullTitle ? `${t('badge')} · ${fullTitle}` : t('badge');
          const displayTitle = fullTitle ? clipDisplayTitle(fullTitle, 35) : '';
          const label = displayTitle ? `${t('badge')} · ${displayTitle}` : t('badge');
          const statsLine = `${workingCount} ${t('working')} · ${activeCount} ${t('members')} · ${state?.totalPosts ?? 0} ${t('posts')}`;

          return h('div', { className: 'spec-swarm-ui-dock' },
            h('style', null, swarmStyles),
            h('div', { className: 'spec-swarm-ui-bar', title: fullLabel },
              h('div', { className: 'spec-swarm-ui-meta' },
                h('span', { className: 'spec-swarm-badge spec-swarm-dock-badge', title: fullLabel },
                  h('span', { className: 'spec-swarm-dot', 'aria-hidden': true }),
                  h('span', { className: 'spec-swarm-badge-text' }, label)),
                h('span', { className: 'spec-swarm-dock-stats', title: statsLine },
                  h('span', { className: 'spec-swarm-dock-detail' }, statsLine),
                  h('span', { className: 'spec-swarm-dock-count', 'aria-label': statsLine }, workingCount + '/' + activeCount))),
              h('div', { className: 'spec-swarm-ui-actions' },
                typeof openSwarmTab === 'function' && sessionId && h('button', {
                  type: 'button', className: 'spec-swarm-ui-btn',
                  onClick: () => openSwarmTab(sessionId),
                }, t('panel')),
                runRemoteCommand && sessionId && h('button', {
                  type: 'button', className: 'spec-swarm-ui-btn spec-swarm-ui-stop', disabled: actionDisabled,
                  title: t('turnOff'), 'aria-label': t('turnOff'),
                  onClick: () => run('/spec-swarm stop'),
                }, renderPowerGlyph(), t('turnOff')))),
            renderCommandOutputBox({
              commandName: 'spec-swarm',
              output,
              onDismiss: dismiss,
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
      const SWARM_LAYOUT_STORAGE_KEY = 'dsh-spec-swarm:swarm-graph-layout';
      const SWARM_BOARD_SORT_STORAGE_KEY = 'dsh-spec-swarm:swarm-board-sort';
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
              e.target.closest('.spec-swarm-graph-tools')
              || e.target.closest('.spec-swarm-graph-layouts')
              || e.target.closest('.spec-swarm-graph-filters')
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
            className: 'spec-swarm-flow-dots',
            fill: 'none',
            stroke: color,
            strokeOpacity: 0.95,
            strokeWidth: 3.2,
            strokeLinecap: 'round',
            strokeDasharray: '0.1 35.9',
          }));

        return h('div', {
          ref: stageRef,
          className: 'spec-swarm-graph-stage',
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
                className: 'spec-swarm-svg-halo',
                'data-state': dotState,
                cx: x + 13,
                cy: node.y - 7,
                r: 3.8,
                fill: dotColor,
              }),
              h('circle', {
                className: hasPulse ? 'spec-swarm-svg-dot' : undefined,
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
        h('div', { className: 'spec-swarm-graph-layouts', role: 'group', 'aria-label': t('layoutGroup') },
          layoutChoices.map((choice) => h('button', {
            key: choice.id,
            type: 'button',
            className: 'spec-swarm-layout-btn',
            'data-layout': choice.id,
            'data-active': layoutMode === choice.id ? 'true' : undefined,
            'aria-pressed': layoutMode === choice.id ? 'true' : 'false',
            title: t(choice.tipKey),
            onClick: () => selectLayout(choice.id),
          }, t(choice.labelKey)))),
        h('div', { className: 'spec-swarm-graph-tools' },
          h('button', {
            type: 'button',
            className: 'spec-swarm-graph-btn',
            'aria-label': t('zoomOut'),
            title: t('zoomOut'),
            onClick: () => zoomBy(0.8),
          }, '−'),
          h('button', {
            type: 'button',
            className: 'spec-swarm-graph-btn',
            'aria-label': t('resetView'),
            title: t('resetView'),
            onClick: resetView,
          }, `${Math.round(view.scale * fitScale * 100)}%`),
          h('button', {
            type: 'button',
            className: 'spec-swarm-graph-btn',
            'aria-label': t('zoomIn'),
            title: t('zoomIn'),
            onClick: () => zoomBy(1.25),
          }, '+'),
          h('button', {
            type: 'button',
            className: 'spec-swarm-graph-btn',
            'aria-label': t('fitView'),
            title: t('fitView'),
            onClick: fitAllView,
          }, fitFrameGlyph)),
        filterChoices.length > 0 && h('div', { className: 'spec-swarm-graph-filters', role: 'group', 'aria-label': t('filterGroup') },
          filterChoices.map((fc) => h('button', {
            key: fc.id,
            type: 'button',
            className: 'spec-swarm-filter-btn',
            'data-filter': fc.id,
            'data-active': fc.active ? 'true' : undefined,
            'aria-pressed': fc.active ? 'true' : 'false',
            title: fc.tip,
            onClick: () => selectFilter(fc.id),
          }, fc.label))),
        h('div', { className: 'spec-swarm-graph-legend' },
          h('span', { className: 'spec-swarm-legend-item' },
            h('span', { className: 'spec-swarm-state-dot', 'data-state': 'working' }),
            t('stateWorking')),
          h('span', { className: 'spec-swarm-legend-item' },
            h('span', { className: 'spec-swarm-state-dot', 'data-state': 'waiting' }),
            t('stateWaiting')),
          h('span', { className: 'spec-swarm-legend-item' },
            h('span', { className: 'spec-swarm-state-dot', 'data-state': 'killed' }),
            t('stateKilled')),
          h('span', { className: 'spec-swarm-legend-item' },
            h('svg', { width: 18, height: 8, viewBox: '0 0 18 8', 'aria-hidden': true },
              h('line', { x1: 1, y1: 4, x2: 17, y2: 4, stroke: '#8b5cf6', strokeWidth: 1.5, strokeDasharray: '3 2' })),
            t('oneWayEdge')),
          h('span', { className: 'spec-swarm-legend-item' },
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
        return function SwarmPanel({ sessionId, useProjection, useTabInfo, t }) {
          const swarm = useProjection?.(swarmKey);
          const actions = useTabInfo?.().tab.actions;
          const inactive = swarm?.presetActive === false;
          useEffect(() => {
            if (inactive) actions?.close?.();
          }, [inactive, actions]);
          const { run, busy } = useSwarmCommand(getRemoteRunner, sessionId, swarm);

          const [activeTab, setActiveTab] = useState('board');
          const [boardSort, setBoardSort] = useState(() => readSavedBoardSort());
          const [expandedPosts, setExpandedPosts] = useState({});
          const [expandedMembers, setExpandedMembers] = useState({});

          const runRemoteCommand = typeof getRemoteRunner === 'function' ? getRemoteRunner() : null;
          const members = Object.values(swarm?.members ?? {});
          const posts = Array.isArray(swarm?.posts) ? swarm.posts : [];

          // Refresh relative times locally, without asking workers for status.
          const [now, setNow] = useState(() => Date.now());
          useEffect(() => {
            if (inactive || activeTab !== 'members') return;
            const tick = () => setNow(Date.now());
            tick();
            const timer = window.setInterval(tick, 30000);
            return () => window.clearInterval(timer);
          }, [activeTab, inactive]);
          if (inactive) return null;
          const latestLiveByAuthor = latestReports(posts, swarm?.totalPosts);
          const orderedMembers = [...members].reverse();
          const indexedPosts = posts.map((post, idx) => ({ post, seq: (swarm.totalPosts - posts.length) + idx + 1 }));
          const orderedPosts = boardSort === 'asc' ? indexedPosts : [...indexedPosts].reverse();

          const toggleBoardSort = () => {
            const next = boardSort === 'asc' ? 'desc' : 'asc';
            saveBoardSort(next);
            setBoardSort(next);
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

          const relative = activeTab === 'members'
            ? new Intl.RelativeTimeFormat(t('timeLocale') === 'zh' ? 'zh' : 'en', { style: 'short' }) : null;
          const time = (ts, updated = false) => {
            const text = relativeAge(ts, now, relative, t('justNow'));
            return text && h('time', { className: 'spec-swarm-updated',
              dateTime: new Date(ts).toISOString(), title: new Date(ts).toLocaleString() },
              updated ? t('updated') + ' ' + text : text);
          };
          const renderLiveDisclosure = (key, liveInfo) => {
            if (!liveInfo) return h('div', { className: 'spec-swarm-sub' }, t('noLiveInput'));
            const isOpen = !!(expandedMembers && expandedMembers[key]);
            const preview = getPostPreview(liveInfo.post.body);
            return h('div', { className: 'spec-swarm-report' },
              h('button', {
                type: 'button',
                className: 'spec-swarm-live-btn',
                'aria-expanded': isOpen ? 'true' : 'false',
                onClick: () => toggleMemberLive(key),
              },
              h('span', null, (isOpen ? '▾ ' : '▸ ') + t('latestInput') + ' #' + liveInfo.seq),
              time(liveInfo.post.ts),
              h('span', { className: 'spec-swarm-report-preview' }, preview)),
              isOpen && h('div', { className: 'spec-swarm-live-box' }, liveInfo.post.body));
          };

          const bodyStyle = activeTab === 'graph'
            ? { overflow: 'hidden', padding: '10px 12px', display: 'flex', flexDirection: 'column' }
            : undefined;

          return h('div', { className: 'spec-swarm-panel' },
            h('style', null, swarmStyles),
            h('div', { className: 'spec-swarm-head' },
              h('div', { className: 'spec-swarm-title-row' },
                h('span', { className: 'spec-swarm-title', title: swarm?.title || t('panelTitle') }, swarm?.title || t('panelTitle')),
                (swarm?.enabled || swarm?.defaultWorktree) && h('div', { className: 'spec-swarm-stats' },
                  swarm.enabled && swarmStats(members, t),
                  swarm.defaultWorktree && h('span', { className: 'spec-swarm-chip' }, t('worktree'))),
                h('span', { className: 'spec-swarm-badge' },
                  h('span', { className: 'spec-swarm-dot', 'aria-hidden': true }),
                  swarm?.enabled ? t('on') : t('off')))),
            h('div', { className: 'spec-swarm-tabs' },
              h('div', { className: 'spec-swarm-tabs-left', role: 'tablist' },
                ['board', 'members', 'graph'].map((tabKey) => h('button', {
                  key: tabKey,
                  type: 'button',
                  role: 'tab',
                  className: 'spec-swarm-tab',
                  'data-active': activeTab === tabKey ? 'true' : undefined,
                  onClick: () => setActiveTab(tabKey),
                }, tabKey === 'members' ? t('roster') : t(tabKey)))),
              activeTab === 'board' && h('button', {
                type: 'button',
                className: 'spec-swarm-sort-btn',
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
            h('div', { className: 'spec-swarm-body', style: bodyStyle },
              !swarm?.enabled && posts.length === 0 && members.length === 0
                ? h('div', { className: 'spec-swarm-empty' }, t('emptySwarm'))
                : activeTab === 'board'
                  ? (posts.length === 0
                    ? h('div', { className: 'spec-swarm-empty' }, t('emptyBoard'))
                    : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 } },
                      h('div', { className: 'spec-swarm-toolbar' },
                        h('span', null, `${posts.length} ${t('posts')}`),
                        h('button', {
                          type: 'button',
                          className: 'spec-swarm-link-btn',
                          onClick: toggleAllPosts,
                        }, allPostsExpanded ? t('collapseAll') : t('expandAll'))),
                      h('div', { className: 'spec-swarm-feed' },
                        orderedPosts.map(({ post: p, seq }) => {
                          const isExpanded = !!(expandedPosts && expandedPosts[p.id]);
                          const align = getPostAlignment(p);
                          const preview = getPostPreview(p.body);
                          const targetsText = p.to?.length ? `→ ${p.to.map((r) => `@${r}`).join(', ')}` : '';
                          return h('div', {
                            key: p.id,
                            className: 'spec-swarm-msg-card',
                            'data-align': align,
                            'data-expanded': isExpanded ? 'true' : undefined,
                          },
                          h('button', {
                            type: 'button',
                            className: 'spec-swarm-msg-trigger',
                            'aria-expanded': isExpanded ? 'true' : 'false',
                            onClick: () => togglePost(p.id),
                          },
                          h('div', { className: 'spec-swarm-msg-top' },
                            h('span', { className: 'spec-swarm-msg-meta' },
                              h('span', { className: 'spec-swarm-seq' }, `#${seq}`),
                              h('span', { className: 'spec-swarm-kind', 'data-kind': p.kind || 'post' },
                                getPostKindLabel(p.kind, t)),
                              h('span', { className: 'spec-swarm-author' }, `@${p.from}`),
                              targetsText && h('span', { className: 'spec-swarm-target' }, targetsText)),
                            h('span', { className: 'spec-swarm-right-meta' },
                              h('span', { className: 'spec-swarm-time' }, formatTimestamp(p.ts)),
                              h('span', { className: 'spec-swarm-chevron', 'aria-hidden': true }, '▸'))),
                          !isExpanded && preview && h('div', { className: 'spec-swarm-preview' }, preview)),
                          isExpanded && h('div', { className: 'spec-swarm-msg-body' },
                            h('div', { className: 'spec-swarm-msg' }, p.body)));
                        }))))
                  : activeTab === 'members'
                    ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 } },
                      h('div', { className: 'spec-swarm-list' },
                        orderedMembers.map((m) => h('div', { key: m.name, className: 'spec-swarm-row' },
                          h('div', { className: 'spec-swarm-row-main' },
                            h('span', { className: 'spec-swarm-row-left' },
                              h('span', { className: 'spec-swarm-state-dot', 'data-state': m.state }),
                              h('span', { className: 'spec-swarm-author' }, `@${m.name}`),
                              m.roleName && h('span', { className: 'spec-swarm-ui-pill' }, m.roleName),
                              m.role && m.role !== 'worker' && h('span', { className: 'spec-swarm-ui-pill' },
                                m.role === 'verifier' ? t('roleVerifier') : t('roleMonitor'))),
                            h('span', { className: 'spec-swarm-row-actions' },
                              m.state !== 'killed' && runRemoteCommand && sessionId && h('button', {
                                type: 'button',
                                className: 'spec-swarm-kill-btn',
                                disabled: busy || !swarm?.enabled,
                                onClick: () => run(`/spec-swarm kill ${m.name}`),
                              }, t('kill')))),
                          h('div', { className: 'spec-swarm-sub' },
                            `${formatShortRoute(m.model)} · ${m.workspace}${m.worktreeBranch ? ` (${m.worktreeBranch})` : ''} · @${m.parent}`),
                          m.brief && h('div', { className: 'spec-swarm-sub', style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, m.brief),
                          h('div', { className: 'spec-swarm-sub spec-swarm-stats' },
                            h('span', { className: 'spec-swarm-ui-pill' }, getMemberStateLabel(m.state, t)),
                            time(m.updatedAt, true)),
                          renderLiveDisclosure(m.name, latestLiveByAuthor.get(m.name)))),
                        h('div', { key: 'coordinator', className: 'spec-swarm-row' },
                          h('div', { className: 'spec-swarm-row-main' },
                            h('span', { className: 'spec-swarm-row-left' },
                              h('span', { className: 'spec-swarm-state-dot', 'data-state': 'working' }),
                              h('span', { className: 'spec-swarm-author' }, `@${t('coordinator')}`),
                              h('span', { className: 'spec-swarm-ui-pill' }, t('rootRole')))),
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
          ctx.effect(() => ctx.locale.register(swarmLocale, { en: swarmEn, zh: swarmZh }), 'spec-swarm: swarm locale');
          const SwarmDock = createSwarmDock(getRunner, openSwarmTab);
          const SwarmPanel = createSwarmPanel(getRunner);
          ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
            name: 'conversation.input.dock', id: 'spec-swarm', order: 16, locale: swarmLocale,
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
              }, 'spec-swarm: swarm sidebar tab');
            });
          ctx.effect(() => () => { commands.clear(); listeners.clear(); });
        },
      };
    }

    // The projection retains a bounded message history. A new brief may reuse
    // the name of a former worker, so don't attribute the former report to it.
    function latestReports(posts, total = posts.length) {
      const reports = new Map()
      for (const [idx, post] of posts.entries()) {
        if (post?.kind === 'brief') {
          for (const name of post.to || []) reports.delete(name)
        } else if (post?.kind === 'post' && post.body?.trim()) {
          reports.set(post.from, { post, seq: total - posts.length + idx + 1 })
        }
      }
      return reports
    }

    function relativeAge(ts, now, formatter, justNow) {
      if (!Number.isFinite(ts) || ts <= 0 || ts > now + 60000) return ''
      const minutes = Math.floor((now - ts) / 60000)
      if (minutes < 1) return justNow
      if (minutes < 60) return formatter.format(-minutes, 'minute')
      if (minutes < 1440) return formatter.format(-Math.floor(minutes / 60), 'hour')
      return formatter.format(-Math.floor(minutes / 1440), 'day')
    }

    const React = require('react')
    const { createElement: h, useEffect, useLayoutEffect, useState, useRef, useSyncExternalStore } = React
    const PANEL = 'local-task-board'
    const lanes = ['planning', 'ready', 'implementing', 'toArchive']
    const labels = {
      title: ['规格看板', 'Spec Board'], all: ['全部工作区', 'All workspaces'],
      roleMissing: ['在「发现」中安装并启用角色库（Role Library），即可按角色为会话挂载技能。', 'Install and enable Role Library in Discover to mount skills by role.'],
      roleOffer: ['将以下角色注册到角色库，保留已有同名角色的配置。注册后可在角色库调整技能。', 'Register these roles in Role Library. Existing definitions are preserved. Edit skills there.'],
      roleRegister: ['注册角色', 'Register roles'], roleLater: ['稍后', 'Later'],
      cliMissing: ['未检测到 OpenSpec CLI。可继续浏览看板，安装后 Manager 可加载官方技能。', 'OpenSpec CLI not found. You can still browse the board. Install it to enable CLI skills.'],
      cliBroken: ['无法运行 openspec --version，请检查已有安装。', 'Could not run openspec --version. Check your installation.'],
      cliFailed: ['安装未完成，请检查网络、文件占用和用户目录写入权限。', 'Installation incomplete. Check your connection, running CLI processes and folder permissions.'],
      cliCheckFailed: ['无法获取 GitHub 发布信息，请稍后重试。', 'Could not retrieve GitHub releases. Try again later.'],
      cliChecksum: ['SHA-256 校验失败，已停止安装。', 'SHA-256 verification failed. Installation stopped.'],
      cliUnsupported: ['此平台暂无可用的官方二进制包。', 'No official binary available for this platform.'],
      cliInstall: ['安装官方独立版', 'Install standalone CLI'],
      cliInstalling: ['正在下载并校验 OpenSpec…', 'Downloading and verifying OpenSpec…'],
      cliInstalled: ['安装完成，已打开的终端可能需要重启。', 'Installed. Restart open terminals if needed.'],
      cliCheck: ['检查更新', 'Check for updates'],
      cliChecking: ['检查更新中…', 'Checking for updates…'],
      cliLatest: ['已是最新版本', 'Up to date'],
      cliUpdate: ['升级至', 'Upgrade to'],
      cliExternal: ['已有新版，请使用原安装方式升级至', 'Update with your original package manager to'],
      cliSkills: ['CLI 未生成官方技能。Manager 仍可使用项目技能和 CLI，下次会话将重试。', 'Could not generate CLI skills. Manager can still use project skills and the CLI, and will retry next session.'],
      cliRetry: ['重新检测', 'Check again'],
      workspace: ['工作区', 'Workspace'], active: ['活跃', 'Active'], working: ['进行中', 'Working'],
      snoozed: ['稍后提醒', 'Snoozed'], settled: ['已收尾', 'Settled'], archived: ['已归档', 'Archived'],
      auto: ['自动收尾', 'Auto-settled'], missing: ['暂不可用', 'Unavailable'],
      new: ['新建变更', 'New change'], edit: ['协作设置', 'Collaboration'], name: ['提案标题', 'Proposal title'],
      description: ['本地备注', 'Private notes'], save: ['保存', 'Save'], cancel: ['取消', 'Cancel'],
      slug: ['变更 ID', 'Change ID'], goal: ['变更原因', 'Why'], change: ['变更', 'Changes'],
      archive: ['归档记录', 'Archives'], legacy: ['待迁移', 'To migrate'], bind: ['绑定变更', 'Bind change'],
      creationMode: ['选择工作区或手动创建', 'Choose a workspace or create manually'],
      discuss: ['用 Spec Manager 新建变更', 'New change with Spec Manager'],
      selectProject: ['选择工作区，开始对话', 'Choose a workspace to start a conversation'],
      findProject: ['搜索工作区名称或路径', 'Search workspace names or paths'],
      manual: ['手动创建', 'Create manually'], opening: ['正在打开…', 'Opening…'],
      createAndBind: ['新建并绑定', 'Create and bind'],
      openDraft: ['打开 Spec Manager', 'Open Spec Manager'], manager: ['新建 Spec Manager', 'New manager session'],
      exploreHelp: ['先讨论需求，确认后由 Spec Manager 创建变更并绑定会话。', 'Discuss your idea first. After approval, Spec Manager creates and links the change.'],
      draftError: ['未能打开 Spec Manager 草稿。请检查会话列表，已有输入会保留。', 'Could not open the Spec Manager draft. Check your sessions. Existing input is preserved.'],
      proposeChange: ['直接创建提案', 'Create proposal'],
      proposeHelp: ['发送时附上已确认的需求，由 Manager 创建变更并绑定会话。', 'Send your agreed requirements to create the change and link this session.'],
      slugHint: ['以小写字母开头，用短横线分词，如 add-excel-import', 'Lowercase kebab-case, e.g. add-excel-import'],
      writes: ['仅新建 spec-driven 变更目录、.openspec.yaml 和 proposal.md 草稿。缺少的 OpenSpec 基础目录会一并创建。', 'Creates a spec-driven change with .openspec.yaml and a proposal.md draft, including missing OpenSpec directories.'],
      selectChange: ['选择此工作区中尚未绑定协作信息的变更。原有会话保留在历史记录中。', 'Pick a change in this workspace without an existing binding. Earlier sessions remain in history.'],
      unavailableChange: ['原变更未找到，已保留协作记录。请检查目录或重新绑定。', 'Change not found. Its settings are retained. Check the folder or rebind.'],
      duplicate: ['变更目录已存在，请使用其他 ID 或刷新看板。', 'Change directory exists. Choose another ID or refresh.'],
      invalidChange: ['请检查变更 ID 和提案标题。', 'Check the change ID and proposal title.'],
      unsafe: ['无法安全访问该 OpenSpec 路径，请检查目录链接。', 'Cannot use this OpenSpec path. Check directory links.'],
      oversize: ['文档过大，请在项目中查看。', 'Documents too large. Open them in the project.'],
      scanError: ['部分 OpenSpec 目录无法读取，请检查权限、文件大小或目录链接。', 'Some OpenSpec folders could not be read. Check permissions, file sizes and links.'],
      initialize: ['这里还没有 OpenSpec 项目。可以先和 Spec Manager 讨论需求，确认方案后再初始化。', 'No OpenSpec project here yet. Discuss the idea with Spec Manager before setting it up.'],
      files: ['变更文档', 'Documents'], noFiles: ['暂无标准文档', 'No standard documents yet'],
      preview: ['预览', 'Preview'], showSource: ['显示 Markdown 原文', 'Show Markdown source'],
      showPreview: ['显示 Markdown 预览', 'Show Markdown preview'],
      readOnly: ['只读', 'Read only'], emptyFile: ['文档内容为空', 'This document is empty'],
      swarmRunning: ['执行中', 'working'],
      remainingCount: ['项未完成', 'remaining'],
      staleProgress: ['进度刷新失败，暂时显示上次结果。', 'Could not refresh. Showing the last known progress.'],
      openChecklist: ['查看未完成清单', 'View outstanding tasks'],
      allChecked: ['查看清单', 'View checklist'],
      planning: ['规划中', 'Planning'], ready: ['待实施', 'Ready to start'],
      unbound: ['待绑定', 'Not linked'], bindExisting: ['绑定已有变更', 'Link existing change'],
      bindCurrent: ['绑定到当前会话', 'Link to this session'],
      bindHelp: ['选择本工作区中还没有 Manager 的变更，沿用当前对话。', 'Continue this conversation with an unassigned change from this workspace.'],
      noUnbound: ['暂无可绑定的变更。可以回到对话继续讨论。', 'No unassigned changes here. Continue in this conversation.'],
      bindBusy: ['会话正忙，请在本轮结束后绑定。', 'Wait until this turn is finished to link a change.'],
      unboundHint: ['确认方案后，Spec Manager 会创建变更并绑定此会话。', 'After approval, Spec Manager creates the change and links this session.'],
      implementing: ['实施中', 'Implementing'], toArchive: ['待归档', 'Ready to archive'],
      specs: ['规格', 'Specs'], items: ['任务', 'Tasks'], left: ['剩余', 'Left'], complete: ['清单已完成', 'Checklist complete'],
      proposal: ['提案', 'Proposal'], design: ['设计', 'Design'], tasks: ['清单', 'Checklist'],
      pendingOnly: ['只看未完成', 'Outstanding only'], noPending: ['没有未完成项', 'No outstanding items'],
      workflow: ['OpenSpec 工作流', 'OpenSpec workflow'], prepare: ['填入草稿', 'Prepare draft'],
      newDraft: ['新建 Manager 并填入草稿', 'Create manager with draft'],
      draftHelp: ['只填入空白草稿，发送前可编辑。', 'Only fills an empty draft. Review before sending.'],
      busyManager: ['Manager 正忙或不可用，稍后可填入命令。', 'Manager busy or unavailable. Try again when idle.'],
      kept: ['已保留原有输入，可手动复制下方命令。', 'Input unchanged. Copy the command below to use it manually.'],
      updatePlan: ['完善规划', 'Refine plan'], startWork: ['开始实施', 'Start implementation'],
      continueWork: ['继续实施', 'Continue implementation'], verifyWork: ['验证实现', 'Verify implementation'],
      strictCheck: ['校验规范', 'Validate spec'], syncSpecs: ['同步规格', 'Sync specs'], archiveChange: ['归档变更', 'Archive change'],
      exploreChange: ['讨论变更', 'Explore change'],
      statusChange: ['查看变更状态', 'Show change status'],
      directHelp: ['发送后直接返回结果，不调用模型。', 'Send to see the result without a model call.'],
      archiveHelp: ['发送即授权归档。Manager 会先检查完成情况和规格同步状态。', 'Sending authorizes archiving after completion and spec sync checks.'],
      'hint.explore': ['描述你想探索的需求或问题…', 'Describe the idea or question you want to explore…'],
      'hint.propose': ['描述已确认的需求或方案…', 'Describe the agreed requirements or solution…'],
      'hint.update': ['描述需要调整的内容…', 'Describe what you want to change…'],
      'hint.apply': ['补充实施范围或执行方式（可选）…', 'Add scope or execution preferences (optional)…'],
      'hint.verify': ['指定重点验证的内容（可选）…', 'Specify what to verify (optional)…'],
      'hint.sync': ['补充规格同步要求（可选）…', 'Add spec sync requirements (optional)…'],
      'hint.archive': ['补充归档要求（可选）…', 'Add archive instructions (optional)…'],
      checklist: ['实现进度', 'Implementation'], pending: ['暂无清单', 'No checklist'],
      activity: ['会话动态', 'Sessions'], waiting: ['等待处理', 'Waiting for you'],
      attention: ['需要关注', 'Needs attention'], executing: ['执行中', 'Running'],
      reviewing: ['审查中', 'In review'], paused: ['已暂停', 'Paused'], stalled: ['无人推进', 'No one working'],
      history: ['已归档，仅供查阅。', 'Archived. Read only.'], refresh: ['刷新变更', 'Refresh changes'],
      close: ['关闭', 'Close'], remove: ['删除任务', 'Delete task'], confirm: ['确认删除', 'Confirm deletion'],
      keep: ['只删除任务和关联，所有会话都会保留。', 'Only the task and links will be deleted. All sessions will be kept.'],
      empty: ['暂无 OpenSpec 变更', 'No OpenSpec changes'],
      shared: ['共享提示词', 'Shared prompt'], sharedHint: ['仅向当前 Manager 和 Spec Swarm 成员提供。', 'For the current Manager and Spec Swarm workers.'],
      previous: ['历史会话', 'Session history'], oldPrompt: ['旧共享提示词（仅供回看）', 'Previous shared prompt (reference only)'],
      finish: ['移入历史', 'Move to history'], finishHelp: ['当前 Manager 将停止接收此变更的上下文。原会话仍可打开。', 'The current Manager will stop receiving this Change’s context. Its session remains accessible.'],
      stopTeam: ['请先在当前 Manager 中执行 /spec-swarm stop，停止团队后再交接。', 'Run /spec-swarm stop in the current Manager before handover.'],
      untitled: ['未命名会话', 'Untitled session'], none: ['尚无 Manager', 'No Manager yet'], find: ['搜索变更', 'Search changes'],
      noMatches: ['没有匹配项', 'No matches'], back: ['返回', 'Back'],
      noChoices: ['暂无可关联的变更，可在此新建。', 'No eligible changes. Create one here.'],
      loading: ['正在加载…', 'Loading…'], saving: ['正在保存…', 'Saving…'],
      discussion: ['提案讨论', 'Proposal discussion'], resumeDiscussion: ['继续讨论', 'Resume discussion'],
      error: ['未能读取或保存看板数据，请重试。', 'Could not load or save board data. Please retry.'],
      createError: ['无法创建会话，请检查工作区。', 'Could not create a session. Check the workspace.'],
      linkError: ['已创建会话，但未绑定变更。请刷新看板后核对当前 Manager。', 'Session created without a binding. Refresh and check the current Manager.'],
      conflict: ['协作信息已更新，请刷新后重试。', 'Collaboration settings have changed. Refresh and try again.'],
      reload: ['刷新', 'Refresh'], settle: ['收尾', 'Settle'], wake: ['唤醒', 'Wake'], unsettle: ['重新激活', 'Reactivate'],
      discard: ['放弃更改并刷新', 'Discard changes and refresh'],
      unavailable: ['会话或工作区暂不可用，已有记录会保留。', 'Session or workspace unavailable. Existing records are kept.'],
    }
    const dictionary = index => Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[index]]))
    // OpenSpec prose only. Keep document text as data, never HTML or resource URLs.
    function inlineParts(text) {
      const parts = []
      const pattern = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*/g
      let start = 0
      for (const match of text.matchAll(pattern)) {
        if (match.index > start) parts.push(text.slice(start, match.index))
        const index = match.slice(1).findIndex(value => value !== undefined)
        parts.push({ tag: ['code', 'strong', 'del', 'em'][index], text: match[index + 1] })
        start = match.index + match[0].length
      }
      if (start < text.length) parts.push(text.slice(start))
      return parts
    }

    function documentBlocks(text) {
      const lines = text.split(/\r\n?|\n/)
      const blocks = []
      const cells = line => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/)
        .map(cell => cell.trim().replace(/\\\|/g, '|'))
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim()
        if (!line) continue
        const fence = /^(`{3,}|~{3,})/.exec(line)
        if (fence) {
          const start = ++i
          while (i < lines.length) {
            const end = lines[i].trim()
            if (end.startsWith(fence[1]) && /^(`+|~+)$/.test(end)) break
            i++
          }
          blocks.push({ tag: 'pre', text: lines.slice(start, i).join('\n') })
          continue
        }
        const heading = /^(#{1,6})\s+(.+)/.exec(line)
        if (heading) {
          blocks.push({ tag: 'h' + heading[1].length, text: heading[2] })
          continue
        }
        if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
          blocks.push({ tag: 'hr' })
          continue
        }
        if (line.includes('|') && lines[i + 1]?.includes('|')) {
          const separator = cells(lines[i + 1])
          const headers = cells(line)
          if (headers.length === separator.length && separator.every(cell => /^:?-+:?$/.test(cell))) {
            const rows = []
            i++
            while (lines[i + 1]?.includes('|')) rows.push(cells(lines[++i]))
            blocks.push({ tag: 'table', headers, rows })
            continue
          }
        }
        const item = /^([-*+]|(\d{1,9})[.)])(?:\s+|(?=\[))(.+)/.exec(line)
        const previous = blocks.at(-1)
        const adjacent = i > 0 && lines[i - 1].trim()
        if (item) {
          const tag = item[2] ? 'ol' : 'ul'
          // Match the checklist syntax accepted by openspec.js, excluding Markdown links.
          const check = /^\[\s*([^\]\s]?)\s*\](?![([])\s*/.exec(item[3])
          const indent = Math.min(6, lines[i].search(/\S/) / 2)
          if (!adjacent || previous?.tag !== tag) blocks.push({ tag, start: item[2] && Number(item[2]), items: [] })
          const checked = check ? /^x$/i.test(check[1]) : undefined
          blocks.at(-1).items.push({ indent, checked,
            text: check && (!check[1] || checked) ? item[3].slice(check[0].length) : item[3] })
          continue
        }
        const quote = line.startsWith('>')
        const tag = quote ? 'blockquote' : 'p'
        const content = quote ? line.slice(1).trim() : line
        if (adjacent && previous?.tag === tag) previous.text += '\n' + content
        else if (adjacent && previous?.items && !quote && /^\s/.test(lines[i])) previous.items.at(-1).text += '\n' + content
        else blocks.push({ tag, text: content })
      }
      return blocks
    }

    // Keep the original Markdown intact. Only the rendered tasks view is filtered.
    function taskSections(blocks, pendingOnly) {
      const sections = []
      let section
      for (const block of blocks) {
        const heading = /^h[1-6]$/.test(block.tag)
        if (!section || heading) {
          section = { heading: heading ? block : null, blocks: [], done: 0, total: 0, index: sections.length }
          sections.push(section)
        }
        if (heading) continue
        for (const item of block.items || []) {
          if (item.checked === undefined) continue
          section.total++
          if (item.checked) section.done++
        }
        if (!pendingOnly) section.blocks.push(block)
        else if (block.items) {
          const items = block.items.filter(item => item.checked === false)
          if (items.length) section.blocks.push({ ...block, items })
        }
      }
      return pendingOnly ? sections.filter(s => s.total > s.done) : sections
    }

    function markdownBlock(block, key) {
      const inline = text => inlineParts(text).map((part, i) =>
        typeof part === 'string' ? part : h(part.tag, { key: i }, part.text))
      if (block.tag === 'hr') return h('hr', { key })
      if (block.tag === 'pre') return h('pre', { key }, h('code', null, block.text))
      if (block.tag === 'table') {
        const cells = (tag, row) => row.map((cell, i) => h(tag, { key: i }, inline(cell)))
        return h('div', { className: 'tb-table', key }, h('table', null,
          h('thead', null, h('tr', null, cells('th', block.headers))),
          h('tbody', null, block.rows.map((row, i) => h('tr', { key: i }, cells('td', row))))))
      }
      if (block.items) return h(block.tag, { key, start: block.start }, block.items.map((item, i) =>
        h('li', { key: i, style: { marginInlineStart: item.indent + 'em' }, 'data-checked': item.checked },
          item.checked !== undefined && h('input', { type: 'checkbox', checked: item.checked, disabled: true, 'aria-label': item.text }),
          inline(item.text))))
      return h(block.tag, { key }, inline(block.text))
    }

    // Only the Change checklist determines its lane. Archiving is a separate OpenSpec operation.
    function phaseOf({ done, total }) {
      if (!total) return 'planning'
      if (!done) return 'ready'
      return done === total ? 'toArchive' : 'implementing'
    }

    const workflows = {
      exploreChange: 'explore', proposeChange: 'propose', updatePlan: 'update',
      startWork: 'apply', continueWork: 'apply', verifyWork: 'verify',
      statusChange: 'status', strictCheck: 'validate', syncSpecs: 'sync', archiveChange: 'archive',
    }
    function recommended(progress) {
      return { planning: 'updatePlan', ready: 'startWork', implementing: 'continueWork',
        toArchive: 'verifyWork' }[phaseOf(progress)]
    }
    function workflowPrompt(key) {
      return '/opsx-' + workflows[key]
    }
    function workflowHint({ phase, draft }, translate) {
      if (phase !== 'plain' || !draft.startsWith('/opsx-')) return
      const match = /^\/opsx-([a-z]+)([ \t\u00a0]*)$/.exec(draft)
      if (!match) return
      const key = 'hint.' + match[1]
      if (Object.hasOwn(labels, key)) return (match[2] ? '' : ' ') + translate(key)
    }
    function canDraft(task, rows) {
      if (!task.managerId) return true
      const row = localRow(task, rows, task.managerId)
      return !!row && row.canSettle === true && ['active', 'snoozed', 'settled'].includes(row.state)
    }

    function localRow(task, rows, id) {
      const row = rows.get(id)
      return row?.workspaceId === task.workspaceId ? row : undefined
    }

    function displayState(row) {
      if (!row) return 'missing'
      // Snoozing a running session leaves the agent working in the background.
      if (row.state === 'snoozed' && row.canSettle === false) return 'working'
      // Thread Shelves keeps a pending interaction in Active and blocks settling it.
      if (row.state === 'active' && row.canSettle === false) return 'waiting'
      return row.autoSettled && row.state === 'settled' ? 'auto' : row.state
    }

    const priority = ['waiting', 'working', 'active', 'snoozed', 'missing', 'settled', 'auto', 'archived']
    function activityOf(task, rows) {
      const sessions = task.sessionIds.map(id => {
        const row = localRow(task, rows, id)
        return { id, role: 'Manager', title: row?.title || '', state: displayState(row) }
      })
      sessions.sort((a, b) => priority.indexOf(a.state) - priority.indexOf(b.state))
      const first = sessions[0]?.state
      let hint
      if (first === 'waiting') hint = 'attention'
      else if (first === 'working') hint = 'executing'
      else if (!sessions.some(item => item.state === 'missing')) {
        if (first === 'snoozed') hint = 'paused'
        if ((first === 'settled' || first === 'auto') && task.progress.done < task.progress.total) hint = 'stalled'
      }
      return { sessions, hint }
    }

    function inTab(task, tab) {
      return task.kind === tab || (tab === 'legacy' && task.kind === 'missing')
        || (tab === 'change' && task.kind === 'discussion')
    }

    // Discussions are a view of DSH sessions. Never turn them into saved Changes.
    function boardItems(tasks, rows, byId) {
      const linked = new Set()
      for (const task of tasks) {
        if (task.managerId) linked.add(task.managerId)
        for (const id of task.sessionIds || []) linked.add(id)
        for (const entry of task.history || []) linked.add(entry.sessionId)
      }
      const discussions = []
      for (const row of rows.values()) {
        const session = byId[row.id]
        if (session?.projectionValues?.agentPreset !== 'spec-manager' || session.blank || session.origin === 'subagent'
          || linked.has(row.id) || row.state === 'archived' || row.state === 'settled') continue
        discussions.push({ kind: 'discussion', id: 'discussion:' + row.id, sessionId: row.id,
          workspaceId: row.workspaceId, title: session.displayTitle, updatedAt: session.updatedAt })
      }
      return tasks.concat(discussions.sort((a, b) => b.updatedAt - a.updatedAt))
    }

    const archiveKey = item => JSON.stringify([item.workspaceId, item.changeId])
    function archiveInfo(task) {
      const id = task.changeId || task.title
      const match = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(id)
      const slug = match?.[2] || id
      const title = task.title && task.title !== id && !/^(?:proposal|change proposal|提案|变更提案)$/i.test(task.title)
        ? task.title : slug
      return { title, slug, date: match?.[1] }
    }

    function workspaceName(item) {
      return item.workspaceLabel || item.title || item.displayTitle || item.path?.split(/[\\/]/).filter(Boolean).at(-1) || item.workspaceId
    }

    function createView() {
      let state = { workspace: '', tasks: [], projects: [], tab: 'change', loaded: false, error: '', busy: false }
      const listeners = new Set()
      function set(delta) {
        state = { ...state, ...delta }
        for (const fn of listeners) fn()
      }
      return { set, get: () => state, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) } }
    }

    async function request(input) {
      const response = await fetch('/api/local-task-board/tasks', {
        method: input ? 'POST' : 'GET', cache: 'no-store',
        headers: { 'x-task-board': '1', 'Content-Type': 'application/json' },
        body: input && JSON.stringify(input),
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}))
        throw new Error(problem.error || (response.status === 409 ? 'conflict' : 'error'))
      }
      return response.json()
    }

    // Sidebar rows share one read. Only mounted Manager panels request a disk refresh.
    function sessionMetaStore() {
      const listeners = new Set(), panels = new Set()
      let index = new Map(), pending, timer, again = false
      function invalidate() {
        if (pending) again = true
        else refresh()
      }
      function watch(sessionId, workspaceId) {
        const panel = { sessionId, workspaceId }
        panels.add(panel)
        invalidate()
        return () => { panels.delete(panel) }
      }
      async function refresh() {
        if (pending || !listeners.size || window.document.hidden) return
        const token = pending = {}
        try {
          const { links, unbound = [] } = await request({ action: 'sessionMeta',
            ...(panels.size && { watch: [...panels] }) })
          if (pending !== token || again) return
          const next = new Map()
          for (const link of links) {
            if (!next.has(link.sessionId)) next.set(link.sessionId, { links: [] })
            next.get(link.sessionId).links.push(link)
          }
          for (const { sessionId, workspaceId } of unbound) {
            if (!next.has(sessionId)) next.set(sessionId, { availableIn: workspaceId })
          }
          for (const [id, rows] of next) {
            const previous = index.get(id)
            if (previous && JSON.stringify(previous) === JSON.stringify(rows)) next.set(id, previous)
          }
          index = next
          for (const notify of listeners) notify()
        } catch {
          // An older or restarting Host may not expose this optional read yet.
        } finally {
          if (pending === token) {
            pending = undefined
            if (again) { again = false; refresh() }
          }
        }
      }
      function subscribe(notify) {
        listeners.add(notify)
        if (listeners.size === 1) {
          queueMicrotask(refresh)
          timer = window.setInterval(refresh, 10000)
          window.addEventListener('focus', refresh)
          window.document.addEventListener('visibilitychange', refresh)
        }
        return () => {
          listeners.delete(notify)
          if (listeners.size) return
          pending = undefined
          again = false
          index = new Map()
          window.clearInterval(timer)
          window.removeEventListener('focus', refresh)
          window.document.removeEventListener('visibilitychange', refresh)
        }
      }
      return { subscribe, get: id => index.get(id), watch, invalidate }
    }

    function swarmStats(members, t) {
      const counts = { working: 0, waiting: 0, paused: 0, stopped: 0 }
      for (const member of members) {
        if (Object.hasOwn(counts, member.state)) counts[member.state]++
      }
      return Object.entries({ working: 'runningCount', waiting: 'waitingCount',
        paused: 'pausedCount', stopped: 'stoppedCount' })
        .filter(([state]) => counts[state] || state === 'working' || state === 'waiting')
        .map(([state, label]) => counts[state] + ' ' + t(label)).join(' · ')
    }

    function sessionChange(links, workspaceId) {
      const link = links?.length === 1 ? links[0] : undefined
      if (!workspaceId || link?.workspaceId !== workspaceId || !link.changeId || link.role !== 'Manager') return
      const { done, total } = link.progress || {}
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(done) || done < 0 || done > total) return
      return { link, phase: link.archiveName ? 'archived' : phaseOf(link.progress), remaining: total - done,
        percent: total ? Math.min(done === total ? 100 : 99, Math.round(done * 100 / total)) : null }
    }

    function controller(ctx, send = request) {
      const view = createView()
      let generation = 0, scanning = false
      async function refresh() {
        if (view.get().busy || scanning) return
        scanning = true
        const n = ++generation
        try {
          const { tasks, projects = [], managers = [], roleLibrary } = await send()
          if (generation === n) view.set({ tasks, projects, managers, roleLibrary, loaded: true, error: '' })
        } catch {
          if (generation === n) view.set({ error: 'error' })
        } finally {
          scanning = false
        }
      }
      function fillDraft(id, prompt) {
        const input = ctx.get('conversation')?.input
        if (!input) throw new Error('Conversation input unavailable')
        const ref = ctx.sessions.retain(id, { source: 'controllerOperation', facets: { conversation: true } })
        try {
          if (input.requestDraftInitialization(ref.binding, { prompt, whenDraftExists: 'keep' }) !== 'applied') {
            throw new Error('Draft not applied')
          }
          ctx.uiWorkspace.openSession(id)
        } finally { ref.release() }
      }
      async function save(action, task, after, createSession = false, prompt) {
        if (view.get().busy) return
        generation++
        view.set({ busy: true, error: '' })
        let id
        try {
          if (createSession) {
            id = await ctx.sessions.create({ workspaceId: task.workspaceId, agentPreset: 'spec-manager' })
            task = { ...task, managerId: id }
          }
          const result = await send({ action, task })
          view.set({ tasks: result.tasks, projects: result.projects || [], managers: result.managers || [], roleLibrary: result.roleLibrary, loaded: true, busy: false })
          if (prompt && id) {
            try { fillDraft(id, prompt) } catch {
              after(result.id, true)
              view.set({ error: 'kept' })
              return
            }
          }
          after(result.id)
        } catch (error) {
          view.set({ busy: false, error: createSession ? (id ? 'linkError' : 'createError') :
            Object.hasOwn(labels, error.message) ? error.message : 'error' })
          return
        }
        if (id && !prompt) ctx.uiWorkspace.openSession(id)
      }
      async function explore(workspaceId, prompt, close) {
        if (view.get().busy) return
        generation++
        view.set({ busy: true, error: '' })
        try {
          // startSession can reuse a blank session already bound to another change.
          const id = await ctx.sessions.create({ workspaceId, agentPreset: 'spec-manager' })
          fillDraft(id, prompt)
          view.set({ busy: false, tab: 'change', workspace: workspaceId })
          close()
        } catch {
          view.set({ busy: false, error: 'draftError' })
        }
      }
      function prepare(task, rows, prompt, after) {
        if (view.get().busy || !canDraft(task, rows)) return
        if (!task.managerId) return save('manage', task, after, true, prompt)
        try {
          fillDraft(task.managerId, prompt)
          after(task.id)
        } catch {
          view.set({ error: 'kept' })
        }
      }
      return { view, refresh, save, explore, prepare }
    }

    function install(ctx) {
      ctx.effect(() => ctx.locale.register(PANEL, { zh: dictionary(0), en: dictionary(1) }), 'task-board: labels')
      const t = ctx.locale.bind(PANEL)
      const { view, refresh, save, prepare, explore: openManager } = controller(ctx)
      const useView = () => useSyncExternalStore(view.subscribe, view.get)
      const button = (label, onClick, className = '', disabled = false) =>
        h('button', { type: 'button', className, onClick, disabled }, label)

      function BoardIcon({ size = 21 }) {
        return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
          strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
          h('path', { d: 'M8 8v8m4-8v5m4-5v3' }))
      }

      function WorkflowHint({ sessionId, useSessions, useInput }) {
        const manager = useSessions(s => s.byId[sessionId]?.projectionValues?.agentPreset === 'spec-manager')
        const hint = useInput(input => manager ? workflowHint(input, t) : undefined)
        const anchor = useRef(null)
        // DSH draws this inherited variable after the last paragraph and suppresses
        // it during IME composition. Keep all text out of the editor and its history.
        useLayoutEffect(() => {
          const style = anchor.current?.closest('[data-composer-card]')?.style
          if (!style || !hint) return
          const property = '--dsh-composer-hint'
          if (style.getPropertyValue(property)) return
          const value = JSON.stringify(hint)
          style.setProperty(property, value)
          return () => {
            if (style.getPropertyValue(property) === value) style.removeProperty(property)
          }
        }, [sessionId, hint])
        return hint ? h('span', { hidden: true, ref: anchor }) : null
      }

      const metadata = sessionMetaStore()
      if (ctx.inject) specSwarmClient(require).apply(ctx)

      // Both the heading and body use the same read as Thread Shelves. The
      // current session's workspace must agree with the saved Manager binding.
      function useSessionChange({ sessionId, useWorkspaces, useSessions }) {
        const meta = useSyncExternalStore(metadata.subscribe, () => metadata.get(sessionId))
        const preset = useSessions?.(s => s.byId[sessionId]?.projectionValues?.agentPreset)
        const workspaceId = useWorkspaces(snapshot => snapshot.archivedSessionIds?.includes(sessionId)
          ? undefined : snapshot.items.find(item => item.sessionIds.includes(sessionId))?.workspaceId)
        const change = sessionChange(meta?.links, workspaceId)
        const manager = preset === 'spec-manager' || (!preset && !!change)
        const available = manager && workspaceId && meta?.availableIn === workspaceId
        return { workspaceId, manager, change: manager && change, available }
      }

      function ChangePhase(props) {
        const { change, available } = useSessionChange(props)
        const phase = change?.phase || (available && 'unbound')
        return phase ? h('span', { className: 'tb-context-phase' }, t(phase)) : null
      }

      function ChangeSection(props) {
        const { sessionId, useSessionStatus } = props
        const { workspaceId, manager, change, available } = useSessionChange(props)
        const busy = useSessionStatus?.(s => {
          const status = s.get(sessionId)
          return !!(status?.running || status?.pendingInteraction)
        })
        // Turn completion can follow the final task edit without another pre-step.
        useEffect(() => {
          if (manager && workspaceId) return metadata.watch(sessionId, workspaceId)
        }, [manager, sessionId, workspaceId, busy])
        if (available) return h(UnboundManager, { key: JSON.stringify([sessionId, workspaceId]), sessionId, workspaceId, busy })
        if (!change) return null
        return h(ChangeContext, { key: JSON.stringify([sessionId, workspaceId, change.link.changeId, change.link.archiveName]), ...change })
      }

      function UnboundManager({ sessionId, workspaceId, busy }) {
        const [open, setOpen] = useState(false)
        return h('div', { className: 'tb-context tb-unbound' },
          h('div', { className: 'tb-context-caption' }, t('unboundHint')),
          h('button', { type: 'button', disabled: busy, 'aria-haspopup': 'dialog',
            title: t(busy ? 'bindBusy' : 'bindExisting'), onClick: () => setOpen(true) }, t('bindExisting')),
          open && h('div', { className: 'tb-root' },
            h(BindDialog, { sessionId, workspaceId, busy, close: () => setOpen(false) })))
      }

      function BindDialog({ sessionId, workspaceId, busy, close }) {
        const [choices, setChoices] = useState(null)
        const [choice, select] = useState(null)
        const [saving, setSaving] = useState(false)
        const [error, setError] = useState('')
        const [revision, reload] = useState(0)
        useEffect(() => {
          let live = true
          setChoices(null)
          select(null)
          setError('')
          request({ action: 'managerChoices', sessionId, workspaceId }).then(result => {
            if (live) setChoices(result.choices)
          }).catch(e => { if (live) setError(e.message) })
          return () => { live = false }
        }, [sessionId, workspaceId, revision])
        async function bind() {
          if (!choice || busy || saving || error) return
          setSaving(true)
          try {
            await request({ action: 'manage', fromPanel: true, task: { ...choice, managerId: sessionId } })
            close()
          } catch (e) {
            setSaving(false)
            setError(e.message)
          } finally { metadata.invalidate() }
        }
        return h(Modal, { title: t('bindExisting'), close: () => { if (!saving) close() } },
          h('div', { className: 'tb-picker' },
            h('p', null, t('bindHelp')),
            error || busy ? h('p', { role: 'alert' }, t(busy ? 'bindBusy' : Object.hasOwn(labels, error) ? error : 'error')) :
              !choices?.length ? h('p', { role: 'status' }, t(choices ? 'noUnbound' : 'loading')) :
                h('div', { className: 'tb-picker-list' }, choices.map(item =>
                  h('button', { key: item.id, type: 'button', 'data-first': '', title: changeLabel(item), 'aria-pressed': item === choice,
                    disabled: saving, onClick: () => select(item) },
                    h('span', null, h('strong', null, changeLabel(item)), h('small', null,
                      t(phaseOf(item.progress)) + (item.progress.total ? ' · ' + item.progress.done + '/' + item.progress.total : ''))),
                    h('span', { 'aria-hidden': true }, item === choice ? '✓' : '')))),
            h('footer', null,
              button(t('reload'), () => reload(n => n + 1), 'tb-manual', saving),
              button(t('cancel'), close, '', saving),
              button(t(saving ? 'saving' : 'bindCurrent'), bind, 'tb-primary', !choice || busy || saving || !!error))))
      }

      function ChangeContext({ link, remaining, percent }) {
        const [file, setFile] = useState(null)
        const close = () => setFile(null)
        const { done, total } = link.progress
        const pending = remaining > 0 && !link.archiveName
        const caption = pending ? t('openChecklist') : t('allChecked')
        const task = link.archiveName ? { ...link, kind: 'archive', changeId: link.archiveName } : link
        const note = link.archiveName ? [archiveInfo(task).date, t('readOnly')].filter(Boolean).join(' · ')
          : remaining ? remaining + ' ' + t('remainingCount') : t('complete')
        return h('div', { className: 'tb-context' },
          h('button', { type: 'button', className: 'tb-context-name', title: task.changeId,
            'aria-label': t('files') + ' · ' + link.changeId, 'aria-haspopup': 'dialog',
            onClick: () => setFile('proposal.md') },
            h('span', { dir: 'ltr' }, link.changeId),
            h('span', { 'aria-hidden': true }, '›')),
          percent !== null && h('button', { type: 'button', className: 'tb-context-meter',
            title: caption, 'aria-haspopup': 'dialog', 'aria-label': caption + ' · ' + done + '/' + total,
            onClick: () => setFile('tasks.md') },
            h('progress', { value: done, max: total, 'aria-label': t('checklist') }),
            h('span', null, done + '/' + total + ' · ' + percent + '%'),
            h('span', { className: 'tb-context-caption' }, note)),
          link.archiveName && percent === null && h('span', { className: 'tb-context-caption' }, note),
          link.stale && h('span', { className: 'tb-context-caption', role: 'status' }, t('staleProgress')),
          file && h('div', { className: 'tb-root' },
            h(Modal, { title: t('files') + ' · ' + task.changeId, close },
              h('div', { className: 'tb-reader' },
                h(Documents, { task, back: close, initialFile: file, initialPending: file === 'tasks.md' && pending })))))
      }

      function SessionMeta({ sessionId, workspaceId }) {
        const links = useSyncExternalStore(metadata.subscribe, () => metadata.get(sessionId)?.links)
        const matches = links?.filter(link => link.workspaceId === workspaceId)
        if (!matches?.length) return null
        const { changeId, role, progress, archiveName } = matches[0]
        const count = p => p?.total ? p.done + '/' + p.total : ''
        const title = matches.map(link => [link.archiveName || link.changeId, !link.archiveName && link.title !== link.changeId && link.title,
          link.role, count(link.progress), link.archiveName && t('archived')]
          .filter(Boolean).join(' · ')).join('\n')
        return h('span', { className: 'tb-session-meta', title },
          h(BoardIcon, { size: 12 }),
          h('span', { className: 'tb-session-change', dir: 'ltr' }, changeId),
          matches.length > 1 && h('span', { className: 'tb-session-more' }, '+' + (matches.length - 1)),
          role && h('span', { className: 'tb-session-role' }, archiveName ? t('archived') : count(progress) || role))
      }

      let shelves = null
      const listeners = new Set()
      function setShelves(api) {
        shelves = api
        for (const notify of listeners) notify()
      }
      const subscribeShelves = fn => { listeners.add(fn); return () => listeners.delete(fn) }
      const glyph = item => shelves?.WorkspaceIcon && h(shelves.WorkspaceIcon, { identity: item?.workspaceStyle, size: 16 })
      function useSource(store) {
        const subscribe = React.useCallback(fn => store.subscribe(fn), [store])
        return useSyncExternalStore(subscribe, () => store.getSnapshot())
      }

      function NativeCatalog({ View, sessions }) {
        const workspace = useSource(ctx.workspaces.list)
        const statuses = useSource(ctx.get('uiSession.sessionStatus'))
        const archived = new Set(workspace.archivedSessionIds)
        const rows = new Map()
        for (const item of workspace.items) {
          for (const id of item.sessionIds) {
            const session = sessions.byId[id]
            if (!session || session.origin === 'subagent') continue
            const status = statuses.get(id) ?? session
            const working = status.running && !status.pendingInteraction
            rows.set(id, { id, workspaceId: item.workspaceId, title: session.displayTitle, blank: session.blank,
              state: archived.has(id) ? 'archived' : working ? 'working' : 'active',
              canSettle: !status.running && !status.pendingInteraction })
          }
        }
        const model = { rows, workspaces: workspace.items, open: id => ctx.uiWorkspace.openSession(id),
          ready: sessions.phase === 'ready' && workspace.phase === 'ready' }
        return h(View, { model, spaces: workspace.items, byId: sessions.byId })
      }

      function ShelfCatalog({ View, sessions, api }) {
        const model = api.useCatalog()
        const spaces = api.useWorkspaceNavigation ? api.useWorkspaceNavigation(model.workspaces) : model.workspaces
        return h(View, { model, spaces, byId: sessions.byId })
      }

      // Keep the two providers' different hook sequences in separate components.
      const connect = View => function Connected() {
        const api = useSyncExternalStore(subscribeShelves, () => shelves)
        const sessions = useSource(ctx.sessions.list)
        return h(api ? ShelfCatalog : NativeCatalog, { View, sessions, api })
      }

      function Sidebar({ model, spaces, byId }) {
        const { workspace, tasks: allTasks, tab } = useView()
        const tasks = boardItems(allTasks, model.rows, byId).filter(task => inTab(task, tab))
        const scope = spaces.some(item => item.workspaceId === workspace) ? workspace : ''
        const counts = new Map()
        for (const task of tasks) counts.set(task.workspaceId, (counts.get(task.workspaceId) || 0) + 1)
        function row(item) {
          const id = item?.workspaceId || ''
          const name = item ? workspaceName(item) : t('all')
          return h('button', { type: 'button', key: id, title: item?.path || name, 'aria-pressed': scope === id,
            onClick: () => view.set({ workspace: id }) }, glyph(item),
            h('span', { className: 'tb-name' }, name), h('small', null, id ? counts.get(id) || 0 : tasks.length))
        }
        return h('nav', { className: 'tb-root tb-side', 'aria-label': t('workspace') },
          row(null), h('h4', null, t('workspace')), spaces.map(row))
      }

      function WorkspaceSelect({ items, value, onChange, disabled, filter }) {
        const selected = items.find(item => item.workspaceId === value)
        return h('span', { className: 'tb-select' }, glyph(selected),
          h('select', { value, disabled, title: selected?.path, 'aria-label': t('workspace'),
            onChange: event => onChange(event.target.value) },
            filter && h('option', { value: '' }, t('all')),
            !filter && !selected && h('option', { value }, t('missing')),
            items.map(item => h('option', { key: item.workspaceId, value: item.workspaceId, title: item.path },
              workspaceName(item)))),
          h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
            strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
            h('path', { d: 'M3 6l5 5 5-5' })))
      }

      function Modal({ title, close, children }) {
        const ref = useRef(null)
        useLayoutEffect(() => {
          const dialog = ref.current
          dialog.showModal()
          dialog.querySelector('input, textarea, [data-first]')?.focus()
          return () => dialog.close()
        }, [])
        return h('dialog', { className: 'tb-modal', ref, 'aria-label': title,
          onCancel: event => { event.preventDefault(); close() } },
          h('header', null, h('h3', null, title), h('button', { type: 'button', 'aria-label': t('close'),
            onClick: close, className: 'tb-cross' },
            h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
              strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': true }, h('path', { d: 'M3 3l10 10M13 3L3 13' })))), children)
      }

      function Editor({ draft, submit, close }) {
        const [description, setDescription] = useState(draft.description)
        const [sharedPrompt, setSharedPrompt] = useState(draft.sharedPrompt || '')
        return h('form', { onSubmit: event => {
          event.preventDefault()
          submit({ ...draft, description, sharedPrompt })
        } },
        h('strong', null, draft.changeId),
        h('label', null, t('description'), h('textarea', { rows: 3, maxLength: 8000, value: description,
          onChange: e => setDescription(e.target.value) })),
        h('label', null, t('shared'), h('textarea', { rows: 4, maxLength: 4000, value: sharedPrompt,
          onChange: e => setSharedPrompt(e.target.value) }),
          h('small', null, t('sharedHint'))),
        h('footer', null, button(t('cancel'), close),
          h('button', { className: 'tb-primary', type: 'submit' }, t('save'))))
      }

      function changeLabel(item) {
        return item.title === item.changeId ? item.title : item.title + ' · ' + item.changeId
      }

      function DiscussionPicker({ items, start, manual, close }) {
        const [query, setQuery] = useState('')
        const [mode, setMode] = useState('exploreChange')
        const needle = query.trim().toLowerCase()
        const matches = items.filter(item => [workspaceName(item), item.path].join(' ').toLowerCase().includes(needle))
        return h('div', { className: 'tb-picker' },
          h('select', { value: mode, 'aria-label': t('workflow'), onChange: e => setMode(e.target.value) },
            ['exploreChange', 'proposeChange'].map(key => h('option', { key, value: key },
              t(key) + ' · ' + workflowPrompt(key)))),
          h('p', null, t(mode === 'proposeChange' ? 'proposeHelp' : 'exploreHelp')),
          h('h4', null, t('selectProject')),
          items.length > 5 && h('input', { type: 'search', value: query, 'aria-label': t('findProject'),
            placeholder: t('findProject'), onChange: event => setQuery(event.target.value),
            onKeyDown: event => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing || matches.length !== 1) return
              event.preventDefault()
              start(matches[0].workspaceId, mode)
            } }),
          h('div', { className: 'tb-picker-list' },
            !matches.length && h('p', null, t('noMatches')),
            matches.map(item => h('button', { type: 'button', key: item.workspaceId,
              title: item.path, 'data-first': '', onClick: () => start(item.workspaceId, mode) },
              glyph(item), h('span', null, h('strong', null, workspaceName(item)),
                item.path && h('small', { dir: 'ltr' }, item.path)),
              h('span', { 'aria-hidden': true }, '›')))),
          h('footer', null, button(t('manual'), manual, 'tb-manual'), button(t('cancel'), close)))
      }

      function ManualChange({ draft, items, submit, close }) {
        const [workspaceId, setWorkspace] = useState(draft.workspaceId)
        const [title, setTitle] = useState(draft.title)
        const [changeId, setId] = useState('')
        const [goal, setGoal] = useState('')
        const valid = items.some(item => item.workspaceId === workspaceId) && title.trim()
          && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(changeId)
        return h('form', { onSubmit: event => {
          event.preventDefault()
          if (valid) submit({ ...draft, workspaceId, changeId, title, goal })
        } },
        h('label', null, t('workspace'), h(WorkspaceSelect, { items, value: workspaceId, disabled: !!draft.id, onChange: setWorkspace })),
        h('label', null, t('slug'), h('input', { required: true, maxLength: 120, value: changeId,
          placeholder: 'add-excel-import', onChange: e => setId(e.target.value) }), h('small', null, t('slugHint'))),
        h('label', null, t('name'), h('input', { required: true, maxLength: 160, value: title,
          onChange: e => setTitle(e.target.value) })),
        h('label', null, t('goal'), h('textarea', { rows: 3, maxLength: 8000, value: goal,
          onChange: e => setGoal(e.target.value) })),
        h('p', null, t('writes')),
        h('footer', null, button(t('cancel'), close),
          h('button', { className: 'tb-primary', type: 'submit', disabled: !valid }, t(draft.id ? 'createAndBind' : 'new'))))
      }

      function TaskPreview({ blocks, pendingOnly }) {
        const sections = taskSections(blocks, pendingOnly)
        if (!sections.length) return h('p', null, t('noPending'))
        return sections.map(({ heading, blocks, done, total, index }) => {
          const body = blocks.map(markdownBlock)
          if (!total || !heading) return h(React.Fragment, { key: index }, heading && markdownBlock(heading, 'title'), body)
          return h('details', { key: index, open: true, className: 'tb-task-section' },
            h('summary', null, heading.text, h('small', null, done + ' / ' + total)), body)
        })
      }

      function Documents({ task, back, initialFile = '', initialPending = false }) {
        const [files, setFiles] = useState(null)
        const [name, setName] = useState(initialFile)
        const [problem, setProblem] = useState('')
        useEffect(() => {
          let live = true
          request({ action: 'documents', workspaceId: task.workspaceId, changeId: task.changeId,
            archived: task.kind === 'archive' }).then(result => {
            if (live) setFiles(result.files)
          }).catch(error => { if (live) setProblem(error.message) })
          return () => { live = false }
        }, [task.workspaceId, task.changeId, task.kind])
        const selected = files?.find(file => file.name === name) || files?.[0]
        const [raw, setRaw] = useState(false)
        const reader = useRef(null)
        const [pending, setPending] = useState(initialPending)
        const positions = useRef(new Map())
        const isTasks = selected?.name === 'tasks.md'
        const pendingOnly = !raw && isTasks && pending
        const positionKey = JSON.stringify([selected?.name, pendingOnly])
        useLayoutEffect(() => {
          const el = reader.current
          if (!el) return
          el.scrollTop = (positions.current.get(positionKey) || 0) * (el.scrollHeight - el.clientHeight)
        }, [positionKey, raw])
        function remember() {
          const el = reader.current
          positions.current.set(positionKey, el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight))
        }
        function switchFile(file) { remember(); setName(file) }
        function togglePreview() { remember(); setRaw(value => !value) }
        const preview = React.useMemo(() => {
          if (!selected || raw) return null
          const blocks = documentBlocks(selected.text)
          return isTasks ? h(TaskPreview, { key: String(pendingOnly), blocks, pendingOnly }) : blocks.map(markdownBlock)
        }, [selected, raw, pendingOnly, isTasks])
        const navItem = file => h('button', { type: 'button', key: file.name, title: file.name,
          'aria-current': selected === file ? 'page' : undefined, onClick: () => switchFile(file.name) },
          file.name.replace(/^specs\/(.+)\/spec\.md$/, '$1'))
        const specs = files?.filter(file => file.name.startsWith('specs/')) || []
        return h(React.Fragment, null,
          selected ? h(React.Fragment, null,
            h('div', { className: 'tb-doc-tools' },
              h('strong', { title: selected.name }, selected.name),
              h('select', { value: selected.name, 'aria-label': t('files'), onChange: e => switchFile(e.target.value) },
                files.map(file => h('option', { key: file.name, value: file.name }, file.name))),
              isTasks && !raw && h('button', { type: 'button', 'aria-pressed': pending,
                onClick: () => { remember(); setPending(value => !value) } }, t('pendingOnly')),
              h('button', { type: 'button', 'aria-pressed': !raw, onClick: togglePreview,
                title: t(raw ? 'showPreview' : 'showSource') },
                h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                  h('path', { d: 'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12Z' }),
                  h('circle', { cx: 12, cy: 12, r: 3 }),
                  raw && h('path', { d: 'M3 3L21 21' })),
                t('preview'))),
            h('div', { className: 'tb-doc-layout' },
              h('nav', { 'aria-label': t('files') },
                files.filter(file => !file.name.startsWith('specs/')).map(navItem),
                specs.length > 0 && h('small', null, t('specs') + ' · ' + specs.length),
                specs.map(navItem)),
              h('div', { className: 'tb-doc', tabIndex: 0, role: 'region', 'aria-label': selected.name,
                key: selected.name, ref: reader },
                !selected.text.trim() ? h('p', null, t('emptyFile')) :
                  raw ? h('pre', { className: 'tb-source' }, selected.text) :
                    h('article', { className: 'tb-markdown' }, preview))))
            : h('p', null, t(problem ? (Object.hasOwn(labels, problem) ? problem : 'error') : files ? 'noFiles' : 'loading')),
          h('footer', null, selected && h('small', { className: 'tb-readonly' }, t('readOnly')), button(t('back'), back)))
      }

      function Progress({ task }) {
        const { done, total } = task.progress
        const { artifacts } = task
        const phase = phaseOf(task.progress)
        const specs = artifacts?.specs != null ? t('specs') + ' ' + artifacts.specs : ''
        if (phase === 'planning') {
          if (!artifacts) return h('small', null, t('pending'))
          return h('span', { className: 'tb-artifacts' },
            ['proposal', 'design', 'tasks'].map(key => h('small', { key, 'data-present': artifacts[key] },
              (artifacts[key] ? '✓ ' : '– ') + t(key))),
            specs && h('small', null, specs))
        }
        if (phase === 'ready') return h('small', null, [t('items') + ' ' + total, specs].filter(Boolean).join(' · '))
        if (phase === 'toArchive') return h('small', null,
          [t('complete') + ' ' + done + '/' + total, specs].filter(Boolean).join(' · '))
        return h('span', { className: 'tb-progress' },
          h('progress', { max: total, value: done, 'aria-label': t('checklist') }),
          h('small', null, done + '/' + total + ' · ' + t('left') + ' ' + (total - done)))
      }

      function Workflow({ task, rows, close, detail }) {
        const [choice, setChoice] = useState('')
        const key = choice || recommended(task.progress)
        const prompt = workflowPrompt(key)
        const enabled = canDraft(task, rows)
        const hint = key === 'archiveChange' ? 'archiveHelp'
          : ['strictCheck', 'statusChange'].includes(key) ? 'directHelp' : 'draftHelp'
        return h('section', { className: 'tb-workflow' },
          h('h4', null, t('workflow')),
          h('div', null,
            h('select', { value: key, 'aria-label': t('workflow'), onChange: e => setChoice(e.target.value) },
              Object.keys(workflows).filter(k => k !== 'proposeChange' && k !== (task.progress.done ? 'startWork' : 'continueWork'))
                .map(k => h('option', { value: k, key: k }, t(k)))),
            button(t(task.managerId ? 'prepare' : 'newDraft'), () =>
              prepare(task, rows, prompt, (id, failed) => failed ? detail(id) : close()), 'tb-primary', !enabled)),
          h('p', null, h('code', null, prompt), ' · ', t(enabled ? hint : 'busyManager')))
      }

      function History({ task, model, close }) {
        const entries = [...(task.history || [])]
        if (task.kind !== 'change' && task.managerId) entries.push({ sessionId: task.managerId, role: 'Manager' })
        if (!entries.length && !task.previousPrompt) return null
        return h('details', { className: 'tb-shared', open: task.kind === 'archive' },
          h('summary', null, t('previous') + ' · ' + entries.length),
          h('div', { className: 'tb-list' }, entries.reverse().map(({ sessionId, role, instructions }) => {
            const row = localRow(task, model.rows, sessionId)
            return h('div', { key: sessionId },
              h('button', { type: 'button', title: sessionId, disabled: !row || row.state === 'archived',
                onClick: () => { close(); model.open(sessionId) } },
                h('span', null, row?.title || sessionId), h('small', null, role || t(displayState(row)))),
              instructions && h('p', { className: 'tb-notes' }, instructions))
          })),
          task.previousPrompt && h('details', null, h('summary', null, t('oldPrompt')),
            h('p', { className: 'tb-notes' }, task.previousPrompt)))
      }

      function Details({ task, model, go, close, detail }) {
        const available = model.workspaces.some(w => w.workspaceId === task.workspaceId)
        return h(React.Fragment, null,
          h('div', { className: 'tb-change-meta' }, h('small', null, task.changeId),
            h('small', null, t(phaseOf(task.progress))), button(t('files'), () => go('files'))),
          h(Progress, { task }),
          available && h(Workflow, { key: phaseOf(task.progress), task, rows: model.rows, close, detail }),
          task.summary && h('p', { className: 'tb-notes' }, task.summary),
          task.description && h('p', { className: 'tb-notes' }, task.description),
          task.sharedPrompt?.trim() && h('details', { className: 'tb-shared' },
            h('summary', null, t('shared')), h('p', { className: 'tb-notes' }, task.sharedPrompt)),
          h('h4', null, 'Spec Manager'),
          !available && h('p', null, t('unavailable')),
          h('div', { className: 'tb-list' }, !task.sessionIds.length && h('p', null, t('none')),
            task.sessionIds.map(id => {
              const row = localRow(task, model.rows, id)
              const state = row?.state ?? 'missing'
              const action = { active: 'settle', settled: 'unsettle', snoozed: 'wake' }[state]
              return h('div', { key: id, className: 'tb-line' },
                h('button', { type: 'button', title: id, disabled: ['missing', 'archived'].includes(state),
                  onClick: () => { close(); model.open(id) } },
                  h('span', null, row?.title || (row ? t('untitled') + ' · ' + id.slice(-6) : id)),
                  h('small', null, t(displayState(row)))),
                h('div', { className: 'tb-member-actions' },
                  model.change && action && !(action === 'settle' && !row.canSettle) && button(t(action), () => model.change(id, action)),
                  button(t('finish'), () => go('finish'))))
            })),
          h(History, { task, model, close }),
          h('footer', null, button(t('edit'), () => go('edit')),
            !task.managerId && button(t('manager'), () => save('manage', task, close, true), 'tb-primary', !available)))
      }

      function Activity({ task, rows }) {
        const { sessions, hint } = activityOf(task, rows)
        if (!sessions.length) return h('small', { className: 'tb-activity' }, t('none'))
        return h('span', { className: 'tb-activity' },
          h('span', { className: 'tb-activity-head' },
            h('span', null, t('activity') + ' · ' + sessions.length),
            hint && h('strong', { 'data-hint': hint }, t(hint))),
          sessions.slice(0, 3).map(({ id, title, role, state }) =>
            h('span', { className: 'tb-session', key: id, 'data-state': state },
              h('i'), h('span', { title: title || id }, role || title || t('untitled') + ' · ' + id.slice(-6)),
              h('span', null, t(state)))),
          sessions.length > 3 && h('span', null, '+ ' + (sessions.length - 3)))
      }

      function SwarmStatus({ teams, changeId }) {
        if (!teams.length) return null
        const members = teams.flatMap(team => team.members).filter(m => !changeId || m.changeId === changeId)
        const working = members.filter(m => m.state === 'working').length
        return h('small', { className: 'tb-swarm', title: members.map(m =>
          '@' + m.name + ' · ' + m.role + ' · ' + m.state).join('\n') },
          'Spec Swarm · ' + working + '/' + members.length + ' ' + t('swarmRunning'))
      }

      function Card({ task, rows, name, open, files, openManager, teams = [] }) {
        const manager = localRow(task, rows, task.managerId)
        return h('article', { className: 'tb-card' },
          h('button', { className: 'tb-card-body', type: 'button', onClick: open },
            h('small', null, name), h('strong', null, task.title),
            task.changeId !== task.title && h('small', { title: task.changeId }, task.changeId),
            (task.summary || task.description) && h('span', { className: 'tb-excerpt' }, task.summary || task.description),
            h(Progress, { task }),
            h(Activity, { task, rows }), h(SwarmStatus, { teams, changeId: task.changeId })),
          h('footer', null, button(t('files'), files),
            manager && manager.state !== 'archived' && button(t('openDraft'), openManager)))
      }

      function ArchiveCard({ task, name, open, files }) {
        const { title, date, slug } = archiveInfo(task)
        const { done, total } = task.progress || {}
        const specs = task.artifacts?.specs
        const sessions = (task.history?.length || 0) + (task.managerId ? 1 : 0)
        return h('article', { className: 'tb-archive' },
          h('button', { type: 'button', className: 'tb-archive-body', onClick: open },
            h('small', null, h('span', { title: name }, name), date && h('time', { dateTime: date }, date)),
            h('strong', null, title),
            title !== slug && h('small', { title: slug }, slug),
            task.summary && h('span', { className: 'tb-excerpt', title: task.summary }, task.summary)),
          h('footer', null,
            total > 0 && h('span', null,
              done === total && h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
                stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true },
                h('circle', { cx: 8, cy: 8, r: 6.5 }), h('path', { d: 'M5 8l2 2 4-4' })),
              t('items') + ' ' + done + '/' + total),
            specs > 0 && h('span', null, t('specs') + ' ' + specs),
            sessions > 0 && button(t('previous') + ' ' + sessions, open),
            button(t('files'), files, 'tb-archive-files')))
      }

      function CliNotice() {
        const [status, setStatus] = useState(null)
        const pending = useRef(false)
        async function check(action = 'checkCli') {
          if (pending.current) return
          pending.current = true
          const installing = action === 'installCli' || action === 'updateCli'
          if (action !== 'checkCli') setStatus({ busy: installing ? 'cliInstalling' : 'cliChecking' })
          try {
            setStatus(await request({ action, version: action === 'updateCli' ? status.latest : undefined }))
          } catch {
            setStatus({ ...status, message: installing ? 'cliFailed' : 'cliCheckFailed' })
          } finally { pending.current = false }
        }
        useEffect(() => { check() }, [])
        if (!status) return null
        if (status.busy) return h('small', { role: 'status', className: 'tb-cli-status' }, t(status.busy))
        const { state, version, latest, managed, message } = status
        if (state === 'ready' && !latest && !message && !status.skillError) {
          return button('OpenSpec ' + version + ' · ' + t('cliCheck'), () => check('checkCliUpdate'), 'tb-cli-status')
        }
        const info = message || (status.skillError ? 'cliSkills' : state === 'missing' ? 'cliMissing' :
          state === 'broken' ? 'cliBroken' : '')
        return h('div', { className: 'tb-cli', role: 'status' },
          h('span', null, version && 'OpenSpec ' + version + (info || !managed ? ' · ' : ''), info && t(info),
            latest && !managed && t('cliExternal') + ' ' + latest),
          state === 'missing' && button(t('cliInstall'), () => check('installCli'), 'tb-primary'),
          latest && managed && button(t('cliUpdate') + ' ' + latest, () => check('updateCli'), 'tb-primary'),
          button(t(state === 'ready' && !status.skillError ? 'close' : 'cliRetry'), () => check()))
      }

      function Board({ model, spaces, byId }) {
        const { loaded, tasks, projects, managers = [], tab, workspace, busy, error, roleLibrary } = useView()
        const [later, setLater] = useState(null)
        const [page, setPage] = useState(null)
        const [query, setQuery] = useState('')
        const names = new Map(spaces.map(w => [w.workspaceId, workspaceName(w)]))
        const scope = names.has(workspace) ? workspace : ''
        const [summaries, setSummaries] = useState(() => new Map())
        const [revision, reloadArchives] = useState(0)
        // A normal 20s poll replaces task objects even when the archive list hasn't changed.
        const archives = tab === 'archive' ? tasks.filter(item => item.kind === 'archive'
          && (!scope || item.workspaceId === scope)).map(archiveKey).join('\n') : ''
        useEffect(() => {
          if (!archives) return
          let current = true
          request({ action: 'archiveSummaries', workspaceId: scope }).then(({ entries }) => {
            if (current) setSummaries(new Map(entries.map(item => [archiveKey(item), item])))
          }).catch(() => { /* Keep directory-only records usable with older hosts. */ })
          return () => { current = false }
        }, [archives, scope, revision])
        useEffect(() => {
          refresh()
          const onFocus = () => { if (!view.get().error && !document.hidden) refresh() }
          const timer = window.setInterval(onFocus, 20000)
          window.addEventListener('focus', onFocus)
          return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
        }, [])
        const close = () => {
          if (view.get().busy) return
          if (view.get().loaded) view.set({ error: '' })
          setPage(null)
        }
        const detail = id => setPage({ mode: 'detail', id })
        const task = tasks.find(item => item.id === page?.id)
        const update = next => save('save', next, detail)
        const direct = scope || (spaces.length === 1 ? spaces[0].workspaceId : '')
        const choose = () => setPage({ mode: 'discuss' })
        const start = (workspaceId, mode = 'exploreChange') =>
          openManager(workspaceId, workflowPrompt(mode) + ' ', () => { setQuery(''); close() })
        const create = () => direct ? start(direct) : choose()
        const manual = () => setPage({ mode: 'manual', draft: {
          workspaceId: scope || spaces[0]?.workspaceId || '', title: '', description: '', sessionIds: [],
        } })
        const reveal = (next, id) => {
          if (scope && scope !== next.workspaceId) view.set({ workspace: next.workspaceId })
          view.set({ tab: 'change' })
          setQuery('')
          detail(id)
        }
        const ready = loaded && model.ready
        const alert = error && h('div', { className: 'tb-alert', role: 'alert' }, t(error),
          button(t(page?.draft ? 'discard' : 'reload'), () => { setPage(null); refresh() }))
        function content() {
          // Preserve draft text while the Host refreshes either catalog.
          if (page.mode === 'discuss') return h(DiscussionPicker, { items: spaces, start, manual, close })
          if (page.mode === 'manual') return h(ManualChange, { draft: page.draft, items: spaces, close,
            submit: next => save('scaffold', next, id => reveal(next, id)) })
          if (page.draft) return h(Editor, { draft: page.draft, close, submit: update })
          if (!ready) return !error && h('p', null, t('loading'))
          if (!task) return h('p', null, t('unavailable'))
          if (page.mode === 'files' && ['change', 'archive'].includes(task.kind)) {
            return h(Documents, { key: task.changeId, task, back: () => detail(task.id) })
          }
          if (task.kind === 'archive') return h(React.Fragment, null, h('p', null, t('history')),
            h('p', null, 'openspec/changes/archive/' + task.changeId),
            h(History, { task, model, close }),
            h('footer', null, button(t('files'), () => setPage({ mode: 'files', id: task.id }), 'tb-primary')))
          if (page.mode === 'finish') return h(React.Fragment, null, h('p', null, t('finishHelp')),
            h('footer', null, button(t('cancel'), () => detail(task.id)),
              button(t('finish'), () => save('manage', { ...page.original, managerId: null }, detail), 'tb-primary')))
          if (page.mode === 'remove') return h(React.Fragment, null, h('strong', null, task.title), h('p', null, t('keep')),
            h('footer', null, button(t('cancel'), () => detail(task.id)),
              button(t('confirm'), () => save('delete', page.original, () => setPage(null)), 'tb-remove')))
          if (task.kind !== 'change') {
            const available = names.has(task.workspaceId)
            const choices = tasks.filter(item => item.kind === 'change' && item.workspaceId === task.workspaceId && item.revision === null)
            return h(React.Fragment, null,
              h(History, { task, model, close }),
              task.description && h('p', { className: 'tb-notes' }, task.description),
              task.kind === 'missing' && h('p', null, t('unavailableChange')),
              h('p', null, t(!available ? 'unavailable' : choices.length ? 'selectChange' : 'noChoices')),
              choices.length > 0 && h('div', { className: 'tb-list' }, choices.map(item =>
                h('button', { key: item.id, type: 'button', onClick: () =>
                  save('bind', { ...task, changeId: item.changeId }, id => reveal(task, id)) },
                h('span', null, changeLabel(item)), h('small', null, t('bind'))))),
              h('footer', null, task.kind === 'legacy' && button(t('remove'), () =>
                setPage({ mode: 'remove', id: task.id, original: task }), 'tb-remove'),
              button(t('createAndBind'), () => setPage({ mode: 'manual', draft: task }), 'tb-primary', !available)))
          }
          return h(Details, { task, model, close, detail,
            go: mode => setPage({ mode, id: task.id, original: task,
              draft: mode === 'edit' ? task : undefined }) })
        }
        const groups = Object.fromEntries(lanes.map(key => [key, []]))
        const needle = query.trim().toLowerCase()
        const scoped = boardItems(tasks, model.rows, byId).filter(item => !scope || item.workspaceId === scope)
        const sources = projects.filter(item => !scope || item.workspaceId === scope)
        const problems = sources.filter(item => item.error || item.warnings?.length)
        const uninitialized = sources.length && sources.every(item => !item.initialized && !item.error)
        const visible = scoped.filter(item => inTab(item, tab))
          .map(item => tab === 'archive' ? { ...item, ...summaries.get(archiveKey(item)) } : item)
          .filter(item => [item.title, item.changeId, item.summary, item.description].join(' ').toLowerCase().includes(needle))
        if (tab === 'change') {
          const teams = new Map()
          for (const { id, workspaceId, swarm } of managers) {
            const row = model.rows.get(id)
            if (!row || row.workspaceId !== workspaceId || (scope && scope !== workspaceId)) continue
            if (swarm) teams.set(id, swarm)
          }
          for (const item of visible) {
            if (item.kind === 'discussion') {
              const resume = () => model.open(item.sessionId)
              groups.planning.push(h('article', { key: item.id, className: 'tb-card' },
                h('button', { className: 'tb-card-body', type: 'button', onClick: resume },
                  h('small', null, names.get(item.workspaceId) || t('missing')),
                  h('strong', null, item.title || t('untitled'))),
                h('footer', null, h('small', null, t('discussion')), button(t('resumeDiscussion'), resume))))
              continue
            }
            groups[phaseOf(item.progress)].push(h(Card, { key: item.id, task: item, rows: model.rows,
              teams: item.sessionIds.map(id => teams.get(id)).filter(Boolean),
              files: () => setPage({ mode: 'files', id: item.id }), openManager: () => model.open(item.managerId),
              name: names.get(item.workspaceId) || t('missing'), open: () => detail(item.id) }))
          }
        }
        return h('section', { className: 'tb-root tb-board', 'aria-label': t('title') },
          h('header', { className: 'tb-tools' },
            h('h2', null, t('title')),
            h(WorkspaceSelect, { items: spaces, value: scope, filter: true, onChange: workspace => view.set({ workspace }) }),
            h('input', { type: 'search', value: query, placeholder: t('find'), 'aria-label': t('find'),
              onChange: e => setQuery(e.target.value) }),
            h('div', { className: 'tb-create' },
              h('button', { type: 'button', className: 'tb-primary', onClick: create,
                'aria-haspopup': direct ? undefined : 'dialog',
                title: t('discuss') + (direct ? ' · ' + names.get(direct) : ''),
                disabled: busy || !ready || !spaces.length }, busy && !page ? t('opening') : '＋ ' + t('new')),
              direct && h('button', { type: 'button', className: 'tb-primary', 'aria-label': t('creationMode'),
                title: t('creationMode'), 'aria-haspopup': 'dialog', onClick: choose, disabled: busy || !ready },
                h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', stroke: 'currentColor',
                  fill: 'none', strokeWidth: 1.5, 'aria-hidden': true }, h('path', { d: 'M3 6l5 5 5-5' }))))),
          h('div', { className: 'tb-switch' },
            ['change', 'archive', 'legacy'].map(key => {
              const count = scoped.filter(item => inTab(item, key)).length
              return (key !== 'legacy' || count || tab === key) ? h('button', { type: 'button', key,
                'aria-pressed': tab === key, onClick: () => { setQuery(''); view.set({ tab: key }) } },
                t(key) + ' · ' + count) : null
            }),
            h(CliNotice), button(t('refresh'), () => {
              if (tab === 'archive') reloadArchives(n => n + 1)
              refresh()
            }, 'tb-refresh', busy)),
          roleLibrary && !roleLibrary.registered && later !== roleLibrary.available &&
            h('div', { className: 'tb-alert', role: 'status' },
              h('span', null, roleLibrary.available ? t('roleOffer') + ' ' + roleLibrary.suggested.join(' · ') : t('roleMissing')),
              roleLibrary.available && button(t('roleRegister'), () => save('registerRoles', undefined, () => {}), 'tb-primary', busy),
              button(t('roleLater'), () => setLater(roleLibrary.available))),
          problems.length > 0 && h('div', { className: 'tb-alert', role: 'status' }, t('scanError'),
            problems.map(item => names.get(item.workspaceId)).join('、')),
          !page && alert,
          !ready ? !error && h('p', null, t('loading')) :
            !visible.length ? h('div', { className: 'tb-empty' }, h('h3', null, t(needle || tab !== 'change' ? 'noMatches' : 'empty')),
              !needle && tab === 'change' && h('p', null, t(!spaces.length ? 'unavailable' : uninitialized ? 'initialize' : 'exploreHelp')),
              !needle && tab === 'change' && !!spaces.length && button(t('discuss'), create, 'tb-primary', busy)) :
              tab !== 'change' ? h('div', { className: 'tb-records', 'data-tab': tab }, visible.map(item =>
                tab === 'archive' ? h(ArchiveCard, { key: item.id, task: item,
                  name: names.get(item.workspaceId) || t('missing'), open: () => detail(item.id),
                  files: () => setPage({ mode: 'files', id: item.id }) }) :
                h('button', { type: 'button', key: item.id, onClick: () => detail(item.id) },
                  h('small', null, names.get(item.workspaceId) || t('missing')), h('strong', null, item.title),
                  h('span', null, t('bind'))))) :
              h('div', { className: 'tb-lanes' }, lanes.map(key =>
                h('section', { key, 'data-phase': key }, h('h3', null, h('i'), t(key), h('small', null, groups[key].length)),
                  h('div', { className: 'tb-cards' }, groups[key])))),
          page && h(Modal, { key: page.mode, close, title: page.mode === 'detail' ? task?.title || t('missing') :
            page.mode === 'files' && task ? t('files') + ' · ' + task.changeId : t(page.mode) },
            alert, busy && h('p', { role: 'status' }, t(page.mode === 'discuss' ? 'opening' : 'saving')),
            page.mode === 'files' && ['change', 'archive'].includes(task?.kind)
              ? h('div', { className: 'tb-reader' }, content())
              : h('fieldset', { disabled: busy || !ready }, content())))
      }

      const slot = (options, component) => ctx.slots.inject(options.name, () => ctx.slots.register(options, component))
      slot({ name: 'conversation.input.overlay', id: 'spec-board-opsx-hint', locale: PANEL }, WorkflowHint)
      // DSH orders Subagents at 200 and sidechat at 220. User reordering wins.
      slot({ name: 'conversation.session.panel.section', id: 'spec-board', order: 210, label: () => 'OpenSpec' }, ChangeSection)
      slot({ name: 'conversation.session.panel.section.actions', key: 'spec-board' }, ChangePhase)
      slot({ name: 'main', key: PANEL, locale: PANEL }, connect(Board))
      slot({ name: 'sidebarCompact.page', id: PANEL }, () => null)
      slot({ name: 'sidebarCompact.column', key: PANEL }, connect(Sidebar))
      ctx.inject?.(['threadShelves'], scope => {
        const api = scope.threadShelves
        if (typeof api?.useCatalog !== 'function' || typeof api.useWorkspaceList !== 'function') return
        setShelves(api)
        scope.effect(() => () => { if (shelves === api) setShelves(null) })
        const meta = { id: 'spec-board', row: 10, order: 10 }
        scope.slots.inject('threadShelves.sessionMeta', () => {
          const register = api.registerSessionMeta
          return register ? register(scope.slots, meta, SessionMeta)
            : scope.slots.register({ name: 'threadShelves.sessionMeta', id: meta.id, order: meta.order }, SessionMeta)
        })
      })
      // Both sidebar-compact and the standard shell render this entry.
      slot({ name: 'sidebar.panellist', id: PANEL, order: 30, locale: PANEL, label: () => t('title') }, BoardIcon)
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = CSS
        document.head.appendChild(style)
        return () => style.remove()
      }, 'task-board: styles')
    }

    const CSS = `
.tb-session-meta {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  gap: 4px;
}
.tb-session-meta > svg, .tb-session-more { flex: none; }
.tb-session-change, .tb-session-role {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tb-session-role {
  flex: 0 0 auto;
  box-sizing: border-box;
  max-width: 45%;
  margin-inline-start: auto;
  padding-inline: 5px;
  line-height: 16px;
  border-radius: 4px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12));
  color: var(--dsw-alias-label-secondary, inherit);
}
.tb-context-phase, .tb-context-caption { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.tb-context { min-width: 0; font-variant-numeric: tabular-nums; }
.tb-context > button {
  display: flex; align-items: center; gap: 4px 8px; width: 100%; box-sizing: border-box;
  padding: 4px 6px; background: transparent; border: 0; color: inherit; font: inherit;
  text-align: start; cursor: pointer; border-radius: var(--dsw-radius-sm, 6px);
}
.tb-context > button:is(:hover,:focus-visible) { background: var(--dsw-alias-interactive-bg-hover); }
.tb-context > button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); }
.tb-context-name span:first-child { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; }
.tb-context-name span:last-child { color: var(--dsw-alias-label-secondary); }
.tb-context > .tb-context-meter { display: grid; grid-template-columns: minmax(0,1fr) auto; font-size: 12px; }
.tb-context-caption { grid-column: 1 / -1; }
.tb-unbound .tb-context-caption { padding: 4px 6px 2px; line-height: 1.55; }
.tb-unbound > button { color: var(--dsw-alias-state-business-primary); font-size: 12px; }
.tb-unbound > button:disabled { opacity: .55; cursor: default; }
.tb-context-meter progress { width: 100%; min-width: 0; height: 6px; appearance: none; border: none; }
.tb-context-meter progress::-webkit-progress-bar { border-radius: 6px; background: var(--dsw-alias-interactive-bg-hover, #8883); }
.tb-context-meter progress::-webkit-progress-value { border-radius: 6px; background: var(--dsw-alias-state-business-primary, #4585ee); }
.tb-root {
  --tb-text: var(--dsw-alias-label-primary);
  --tb-sub: var(--dsw-alias-label-secondary);
  --tb-line: var(--dsw-alias-border-l4);
  --tb-accent: var(--dsw-alias-state-business-primary);
  --tb-hover: var(--dsw-alias-interactive-bg-hover);
  --tb-surface: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, Canvas));
  font-family: var(--dsw-font-family, system-ui, sans-serif);
  color: var(--tb-text); font-size: 13px; line-height: 1.5; min-width: 0; min-height: 0;
}
.tb-root, .tb-root * { box-sizing: border-box; }
.tb-root :is(h2,h3,h4,p,fieldset) { margin: 0; padding: 0; border: 0; min-width: 0; overflow-wrap: anywhere; }
.tb-root :is(h2,h3,h4,strong) { font-weight: 600; }
.tb-root h2 { font-size: 19px; margin-right: auto; }
.tb-root h3 { font-size: 15px; }
.tb-root h4, .tb-root small { font-size: 12px; font-weight: 500; color: var(--tb-sub); }
.tb-root :is(button,input,select,textarea) {
  font: inherit; color: inherit; background: transparent; border: 1px solid var(--tb-line);
  border-radius: 8px; padding: 7px 10px; min-width: 0;
}
.tb-root button { cursor: pointer; }
.tb-root button:enabled:hover:where(:not(.tb-card, .tb-archive-body)) { background: var(--tb-hover); }
.tb-root :disabled { opacity: .56; cursor: default; }
.tb-root :focus-visible { outline: 2px solid var(--tb-accent); outline-offset: -2px; }
.tb-root button.tb-primary {
  background: var(--dsw-alias-button-primary-fill, var(--tb-accent));
  color: var(--dsw-alias-label-primary-foreground); border-color: transparent;
}
.tb-root button.tb-primary:enabled:hover { background: var(--dsw-alias-button-primary-hover, var(--tb-accent)); }
.tb-root button.tb-primary:disabled { opacity: .4; }
.tb-root button.tb-primary:focus-visible { outline-color: currentColor; outline-offset: -4px; }
.tb-root .tb-remove { color: var(--dsw-alias-state-error-primary, var(--tb-text)); margin-right: auto; }
.tb-root :is(header,footer), .tb-side button, .tb-line, .tb-list button, .tb-activity-head, .tb-session, .tb-lanes h3 {
  display: flex; align-items: center; gap: 8px;
}
.tb-root header, .tb-side button, .tb-list button { justify-content: space-between; }
.tb-side, .tb-board { height: 100%; width: 100%; flex: 1; }
.tb-side { padding: 8px 10px; overflow: auto; }
.tb-side h4 { padding: 16px 10px 6px; }
.tb-side button { border: 0; width: 100%; height: 36px; text-align: start; font-size: 14px; }
.tb-side .tb-name { flex: 1; min-width: 0; }
.tb-side small { flex: none; font-variant-numeric: tabular-nums; }
.tb-side button[aria-pressed=true] { background: var(--tb-hover); font-weight: 600; }
.tb-side .tb-name, .tb-list button span, .tb-card small {
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.tb-board { display: flex; flex-direction: column; overflow: hidden; gap: 18px; padding: 22px 22px 14px; }
.tb-tools { flex-wrap: wrap; }
.tb-create { display: inline-flex; align-items: stretch; }
.tb-tools .tb-create button:first-child:not(:only-child) {
  padding-right: 10px; border-top-right-radius: 0; border-bottom-right-radius: 0;
}
.tb-tools .tb-create button + button {
  display: grid; place-items: center; padding: 0 9px; border-top-left-radius: 0; border-bottom-left-radius: 0;
  border-left: 1px solid color-mix(in srgb, currentColor 25%, transparent);
}
.tb-tools input { width: 160px; max-width: 100%; }
.tb-tools .tb-select { max-width: min(220px,100%); }
.tb-tools select { width: 100%; height: 36px; }
/* Keep a filter when the column is collapsed, unmounted or unavailable. */
:has(> [data-shell-overlay]):has(.tb-side):not([data-sidebar-collapsed]) .tb-tools .tb-select { display: none; }
.tb-empty { margin: auto; text-align: center; padding: 24px; max-width: 440px; }
.tb-empty p { margin-top: 8px; color: var(--tb-sub); }
.tb-empty button { margin-top: 18px; }
.tb-lanes { flex: 1; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(212px,1fr); gap: 14px; overflow-x: auto; min-height: 0; }
.tb-card .tb-swarm { color: var(--tb-accent); }
.tb-lanes section { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.tb-lanes h3 { padding: 4px 5px 12px; font-size: 13px; }
.tb-root [data-phase=planning], .tb-root :is([data-state=settled],[data-state=auto],[data-state=archived],[data-state=missing]) {
  --dot: var(--dsw-alias-label-caption, var(--tb-sub));
}
.tb-root [data-phase=implementing], .tb-root [data-state=active] { --dot: var(--tb-accent); }
.tb-root [data-phase=toArchive], .tb-root [data-state=working] { --dot: var(--dsw-alias-state-success-primary, var(--tb-accent)); }
.tb-root [data-phase=ready], .tb-root :is([data-state=snoozed],[data-state=waiting]) {
  --dot: var(--dsw-alias-state-warn-primary, var(--tb-sub));
}
.tb-root i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--dot); }
.tb-cards { flex: 1; overflow-y: auto; border-radius: 12px; padding: 7px; background: color-mix(in srgb,var(--tb-text) 4%,transparent); }
.tb-root .tb-card {
  display: flex; flex-direction: column; align-items: stretch; text-align: start; gap: 6px;
  width: 100%; background: var(--tb-surface); padding: 12px; border-radius: 10px; margin-bottom: 8px;
}
.tb-card { box-sizing: border-box; border: 1px solid var(--tb-line); }
.tb-root .tb-card:is(:hover,:focus-within) { border-color: var(--tb-accent); }
.tb-root .tb-card > button.tb-card-body {
  display: flex; flex-direction: column; gap: 6px; text-align: start; padding: 0; border: 0; background: transparent;
}
.tb-card footer, .tb-artifacts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.tb-card footer { justify-content: space-between; }
.tb-root .tb-card footer button { padding: 3px 6px; font-size: 12px; color: var(--tb-sub); }
.tb-artifacts small { padding: 1px 5px; background: var(--tb-hover); border-radius: 5px; }
.tb-artifacts small[data-present=true] { color: var(--tb-text); }
.tb-modal:has(.tb-workflow) { width: min(640px, calc(100vw - 48px)); }
.tb-workflow { margin: 14px 0; padding: 12px; border-radius: 12px; background: var(--tb-hover); }
.tb-workflow > div { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
.tb-workflow select { flex: 1 1 160px; }
.tb-workflow p { user-select: text; font-size: 12px; color: var(--tb-sub); }
.tb-workflow code { color: var(--tb-text); user-select: all; }
.tb-card strong { font-size: 14px; overflow-wrap: anywhere; }
.tb-excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; color: var(--tb-sub); }
.tb-card .tb-activity {
  display: flex; flex-direction: column; gap: 5px; margin-top: 4px; padding-top: 8px;
  border-top: 1px solid var(--tb-line); font-size: 12px; color: var(--tb-sub);
}
.tb-activity-head { justify-content: space-between; flex-wrap: wrap; gap: 4px; }
.tb-activity-head strong { font-size: inherit; font-weight: 500; color: var(--tb-accent); }
.tb-activity-head :is([data-hint=attention],[data-hint=stalled]) { color: var(--dsw-alias-state-warn-primary, var(--tb-text)); }
.tb-session { gap: 6px; }
.tb-session i { width: 6px; height: 6px; }
.tb-session span:first-of-type { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--tb-text); }
.tb-session span:last-child { flex: none; }
/* Match the DSH dialog surface while keeping native focus containment and Escape. */
.tb-modal {
  width: min(480px, calc(100vw - 48px)); max-height: calc(100dvh - 2 * max(24px, var(--dsh-frame-overlay-top, 24px)));
  padding: 22px 24px 24px; margin: auto; border: 0; overflow: auto;
  border-radius: var(--dsw-radius-panel, 28px); box-shadow: var(--dsw-elevation-prominent);
  background: var(--tb-surface); color: var(--tb-text); font: inherit; font-size: 14px; line-height: 22px;
}
.tb-modal::backdrop {
  inset: var(--dsh-frame-chrome-top, 0px) 0 0;
  background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur);
}
.tb-modal header { margin-bottom: 12px; }
.tb-modal > header { margin-bottom: 20px; }
.tb-modal > header h3 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; font-weight: 500; line-height: 24px; }
.tb-modal .tb-cross {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  width: 28px; height: 28px; padding: 0; border: 0; color: var(--tb-sub); border-radius: var(--dsw-radius-sm, 8px);
}
.tb-modal form { margin: 0; }
.tb-modal label { display: flex; flex-direction: column; gap: 6px; color: var(--tb-sub); }
.tb-modal label + label { margin-top: 16px; }
.tb-modal :is(input,textarea,select) {
  display: block; width: 100%; color: var(--tb-text); background: var(--dsw-alias-bg-layer-1, var(--tb-surface));
  border: .5px solid var(--tb-line); border-radius: var(--dsw-radius-md, 12px); padding: 0 8px;
}
.tb-modal :is(input,select) { height: 32px; }
.tb-modal :is(input,textarea,select):focus { border-color: var(--tb-accent); outline: none; }
.tb-modal textarea { padding: 8px; min-height: 76px; resize: vertical; }
.tb-select { position: relative; min-width: 0; color: var(--tb-text); }
.tb-select select { appearance: none; padding-right: 32px; text-overflow: ellipsis; }
.tb-select > span + select { padding-left: 34px; }
.tb-select > span, .tb-select > svg { position: absolute; top: 50%; transform: translateY(-50%); pointer-events: none; }
.tb-select > span { left: 10px; }
.tb-select > svg { right: 10px; color: var(--tb-sub); }
.tb-modal footer { justify-content: flex-end; flex-wrap: wrap; margin-top: 20px; }
.tb-modal footer button, .tb-tools button {
  height: 36px; border-radius: var(--dsw-radius-md, 12px); padding: 0 14px; font-size: 14px; line-height: 22px;
}
.tb-picker > select { width: 100%; margin-bottom: 8px; }
.tb-picker h4 { margin: 18px 0 8px; }
.tb-picker-list { display: grid; gap: 3px; overflow: auto; max-height: 42dvh; margin-top: 8px; }
.tb-picker-list button {
  display: flex; align-items: center; gap: 12px; width: 100%; text-align: start; padding: 9px 10px;
  border: 0; border-radius: var(--dsw-radius-md, 12px);
}
.tb-picker-list button > span:last-child { font-size: 18px; color: var(--tb-sub); }
.tb-picker-list button[aria-pressed=true] { background: var(--tb-hover); }
.tb-picker-list button[aria-pressed=true] > span:last-child { color: var(--tb-accent); }
.tb-picker-list button > span:has(> strong) { display: grid; flex: 1; min-width: 0; gap: 2px; }
.tb-picker-list :is(strong,small) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tb-picker footer .tb-manual { margin-inline-end: auto; color: var(--tb-sub); border: 0; padding: 0 6px; }
.tb-modal p { margin: 10px 0; color: var(--tb-sub); }
.tb-modal .tb-notes { white-space: pre-wrap; max-height: 22vh; overflow: auto; }
.tb-list { max-height: 38vh; overflow: auto; margin-top: 8px; }
.tb-line { border-bottom: 1px solid var(--tb-line); flex-direction: column; gap: 0; padding: 4px 0 6px; }
.tb-shared { margin-bottom: 16px; background: var(--dsw-alias-bg-layer-1); border-radius: 12px; padding: 8px 10px; }
.tb-shared summary { cursor: pointer; font-weight: 500; }
.tb-member-actions, .tb-roles { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.tb-member-actions { width: 100%; padding-left: 10px; }
.tb-member-actions button, .tb-roles button { font-size: 12px; line-height: 18px; padding: 5px 8px; }
.tb-member-actions button:first-of-type { color: var(--tb-accent); }
.tb-identity { margin-bottom: 14px; overflow-wrap: anywhere; }
.tb-identity small { display: block; }
.tb-roles { margin-top: 8px; gap: 6px; }
.tb-roles button[aria-pressed=true] { border-color: var(--tb-accent); color: var(--tb-accent); }
.tb-modal .tb-directory { margin: 16px 0; }
.tb-directory legend { padding: 0; color: var(--tb-sub); }
.tb-modal small { line-height: 18px; }
.tb-options { max-height: 21vh; overflow-y: auto; margin-top: 6px; }
.tb-options label { flex-direction: row; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; cursor: pointer; }
.tb-options label + label { margin-top: 0; }
.tb-options label:hover { background: var(--tb-hover); }
.tb-options input[type=checkbox] {
  appearance: auto; flex: none; margin: 0; width: 15px; height: 15px; padding: 0; accent-color: var(--tb-accent);
}
.tb-options input[type=checkbox]:focus-visible { outline: 2px solid var(--tb-accent); outline-offset: 2px; }
.tb-options span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tb-text); }
.tb-options small { max-width: 50%; overflow-wrap: anywhere; }
.tb-list button { border: none; text-align: start; }
.tb-list > button, .tb-line > button { width: 100%; }
.tb-list small { flex: none; }
.tb-list > button span, .tb-change-meta small { min-width: 0; overflow-wrap: anywhere; white-space: normal; }
.tb-member-actions > small { flex: 1 1 90px; overflow-wrap: anywhere; }
.tb-alert { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: 8px 0; }
.tb-cli {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px;
  background: var(--tb-hover); border-radius: 10px; color: var(--tb-sub); order: 1; flex: 1 0 100%;
}
.tb-cli span { flex: 1 1 240px; overflow-wrap: anywhere; }
.tb-switch, .tb-change-meta, .tb-progress { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tb-switch button { border: 0; color: var(--tb-sub); padding: 6px 10px; }
.tb-switch button[aria-pressed=true] { color: var(--tb-text); background: var(--tb-hover); font-weight: 600; }
.tb-switch .tb-refresh { margin-left: auto; }
.tb-switch .tb-cli-status { margin-left: auto; font-size: 12px; }
.tb-switch .tb-cli-status + .tb-refresh { margin-left: 0; }
.tb-modal .tb-switch, .tb-change-meta { margin-bottom: 12px; }
.tb-change-meta { justify-content: space-between; }
.tb-progress { width: 100%; padding: 6px 0; }
.tb-progress progress { flex: 1; min-width: 60px; height: 6px; border: 0; appearance: none; }
.tb-progress progress::-webkit-progress-bar { background: var(--tb-hover); border-radius: 6px; }
.tb-progress progress::-webkit-progress-value { background: var(--tb-accent); border-radius: 6px; }
/* The dialog owns the height budget. Only the middle row scrolls. */
.tb-modal[open]:has(> .tb-reader) {
  display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box;
  width: min(1080px, calc(100vw - 48px)); height: min(88dvh, 960px);
}
.tb-modal:has(> .tb-reader) > header { flex: none; margin-bottom: 14px; }
.tb-reader {
  flex: 1 1 auto; min-height: 0; min-width: 0; display: grid;
  grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto;
}
.tb-doc-tools { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; }
.tb-modal .tb-doc-tools select { display: none; flex: 1 1 0; min-width: 0; }
.tb-doc-tools strong { flex: 1; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.tb-doc-layout { min-height: 0; display: grid; grid-template-columns: 190px minmax(0,1fr); gap: 18px; }
.tb-doc-layout nav {
  display: flex; flex-direction: column; gap: 4px; border-inline-end: 1px solid var(--tb-line);
  overflow: auto; padding-inline-end: 10px;
}
.tb-doc-layout nav small { padding: 12px 8px 2px; }
.tb-doc-layout nav button { text-align: start; overflow-wrap: anywhere; border: 0; flex: none; font-size: 13px; }
.tb-doc-layout nav button[aria-current] { background: var(--tb-hover); font-weight: 600; }
.tb-task-section summary { cursor: pointer; font-size: 16px; font-weight: 600; padding: 8px 0; }
.tb-task-section summary small { margin-inline-start: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
@media (max-width: 760px) {
  .tb-doc-layout { grid-template-columns: minmax(0,1fr); }
  .tb-doc-layout nav, .tb-doc-tools strong { display: none; }
  .tb-modal .tb-doc-tools select { display: block; }
  .tb-doc-tools { flex-wrap: wrap; }
}
.tb-doc-tools button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none;
  height: 32px; padding: 0 10px; font-size: 13px; color: var(--tb-sub);
}
.tb-doc-tools button[aria-pressed=true] {
  background: color-mix(in srgb, var(--tb-accent) 10%, transparent);
  border-color: color-mix(in srgb, var(--tb-accent) 45%, transparent); color: var(--tb-accent);
}
.tb-reader > p { grid-row: 2; align-self: center; text-align: center; }
.tb-reader footer { grid-row: 3; margin-top: 12px; }
@media (max-height: 420px) {
  .tb-modal[open]:has(> .tb-reader) { padding: 10px 16px; }
  .tb-modal:has(> .tb-reader) > header, .tb-doc-tools { margin-bottom: 6px; }
  .tb-reader footer { margin-top: 6px; }
}
.tb-readonly { margin-inline-end: auto; }
.tb-doc {
  min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable;
  padding: 8px 12px 8px 4px; user-select: text; cursor: text; overflow-wrap: anywhere; line-height: 1.75;
}
.tb-doc :is(code,pre) { font: 13px/1.65 ui-monospace, Consolas, monospace; tab-size: 4; }
.tb-doc .tb-source { margin: 0; white-space: pre-wrap; }
.tb-markdown > * { margin: 0 0 12px; }
.tb-markdown :is(h1,h2,h3,h4,h5,h6) { color: var(--tb-text); font-size: 15px; font-weight: 600; margin: 22px 0 10px; line-height: 1.45; }
.tb-markdown h1 { font-size: 22px; }
.tb-markdown h2 { font-size: 17px; border-bottom: 1px solid var(--tb-line); padding-bottom: 6px; }
.tb-markdown > :first-child { margin-top: 0; }
.tb-markdown p { color: inherit; white-space: pre-line; }
.tb-markdown blockquote { border-inline-start: 3px solid var(--tb-line); padding-inline-start: 12px; color: var(--tb-sub); white-space: pre-line; }
.tb-markdown hr { border: 0; border-top: 1px solid var(--tb-line); }
.tb-markdown :is(ul,ol) { padding-inline-start: 1.5em; }
.tb-markdown ul { list-style: disc; }
.tb-markdown ol { list-style: decimal; }
.tb-markdown li { margin: 7px 0; white-space: pre-line; }
.tb-markdown li[data-checked] { position: relative; list-style: none; }
.tb-markdown li[data-checked=true] { color: var(--tb-sub); }
.tb-markdown li input[type=checkbox] {
  position: absolute; inset-inline-start: -1.5em; top: .33em; margin: 0; padding: 0; width: 14px; height: 14px;
  appearance: auto; accent-color: var(--tb-accent); opacity: 1;
}
.tb-markdown :not(pre) > code { border-radius: 5px; background: var(--tb-hover); padding: 2px 4px; }
.tb-markdown pre { background: var(--tb-hover); padding: 12px; border-radius: 10px; overflow: auto; white-space: pre; }
.tb-table { overflow: auto; }
.tb-table table { width: 100%; border-collapse: collapse; font-size: 13px; }
.tb-table :is(th,td) { min-width: 6em; border: 1px solid var(--tb-line); padding: 5px 10px; text-align: start; }
.tb-table th { background: var(--tb-hover); }
.tb-records { overflow: auto; display: flex; flex-direction: column; gap: 6px; }
.tb-records > button { display: flex; gap: 12px; text-align: start; flex-wrap: wrap; overflow-wrap: anywhere; }
.tb-records > button span { margin-left: auto; color: var(--tb-accent); }
.tb-records[data-tab=archive] {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr));
  align-content: start; gap: 14px; min-height: 0;
}
.tb-archive {
  display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--tb-line);
  border-radius: 12px; background: var(--tb-surface); font-variant-numeric: tabular-nums;
}
.tb-archive:is(:hover, :has(:focus-visible)) {
  background-color: color-mix(in srgb, var(--tb-accent) 4%, var(--tb-surface));
  border-color: color-mix(in srgb, var(--tb-accent) 25%, var(--tb-line));
}
@media (prefers-reduced-motion: no-preference) {
  .tb-archive { transition: background-color 120ms ease, border-color 120ms ease; }
}
.tb-archive button.tb-archive-body {
  flex: 1; display: flex; flex-direction: column; align-items: stretch; gap: 6px; border: 0;
  padding: 14px 16px; text-align: start; overflow-wrap: anywhere; border-radius: 11px 11px 0 0;
}
.tb-archive-body small { display: flex; justify-content: space-between; gap: 12px; }
.tb-archive-body small span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tb-archive-body time { flex: none; }
.tb-archive-body strong { font-size: 16px; }
.tb-archive-body .tb-excerpt { -webkit-line-clamp: 2; line-height: 1.65; }
.tb-archive footer {
  flex-wrap: wrap; gap: 4px 14px; padding: 8px 0; margin: 0 16px;
  border-top: 1px solid color-mix(in srgb, var(--tb-line) 60%, transparent);
  font-size: 12px; color: var(--tb-sub);
}
.tb-archive footer span { display: inline-flex; align-items: center; gap: 5px; }
.tb-archive footer svg { color: var(--dsw-alias-state-success-primary, var(--tb-accent)); }
.tb-archive footer button { border: 0; padding: 4px 6px; margin: 0 -6px; }
.tb-archive footer .tb-archive-files { color: var(--tb-accent); margin-left: auto; }
`
    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'workspaces', 'uiWorkspace', 'uiSession.sessionStatus'],
      apply: install,
      __test: { specSwarmClient, swarmStats, sessionChange, latestReports, relativeAge, documentBlocks, taskSections, inlineParts, phaseOf, recommended, workflowPrompt, dictionary, canDraft, activityOf, controller, CSS },
    }
  },
})
