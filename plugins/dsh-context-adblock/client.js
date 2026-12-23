window.__ModuleLoader__.load({
  id: '@local/dsh-context-adblock',
  factory(require) {
    const { createElement: h } = require('react')

    // dsh-context renders the sponsored recommendation as an anchor carrying
    // .lc-recom. Keep its footprint in the layout, hide its link and children,
    // and paint the reserved slot as a plain frosted-glass cover instead. The
    // plugin info card above keeps its normal size and row spacing, and the
    // cover intentionally carries no text or emblem.
    const CSS = `
.lc-recom {
  visibility: hidden !important;
  pointer-events: none !important;
  cursor: default !important;
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}

.lc-recom::before {
  content: "";
  visibility: visible;
  pointer-events: none;
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l2));
  border-radius: inherit;
  background:
    radial-gradient(120% 150% at 8% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent) 0%, transparent 58%),
    radial-gradient(100% 130% at 100% 100%, color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent) 0%, transparent 62%),
    linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 76%, transparent), color-mix(in srgb, var(--dsw-alias-bg-layer-2) 60%, transparent));
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent),
    inset 0 -1px 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  backdrop-filter: blur(18px) saturate(140%);
}
`

    function AdBlockStyle() {
      return h('style', { 'data-plugin': 'dsh-context-adblock' }, CSS)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-context-adblock.style',
          order: -1000,
        }, AdBlockStyle))
      },
    }
  },
})
