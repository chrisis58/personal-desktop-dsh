window.__ModuleLoader__.load({
  id: '@local/permission-preferences',
  factory(require) {
    const { createElement: h, useState, useId, useSyncExternalStore } = require('react')
    const ns = 'permission-preferences'
    const settingsSlot = 'settings.general.group.display.item'
    const composerSlot = 'conversation.input.permission'
    const full = 'danger-full-access'
    const defaults = ['remember', 'read-only', 'workspace-write', 'auto', full]
    const messages = {
      zh: {
        title: '会话默认权限', current: '当前会话权限', hint: '选择新会话的默认权限模式',
        remember: '记住上次选择', 'read-only': '仅可查看', 'workspace-write': '工作区内修改',
        auto: '自动审查', 'danger-full-access': '完全访问', custom: '自定义',
        next: '沿用上次手动选择的「{mode}」。',
        first: '尚无手动选择，先使用「自动审查」。',
        unavailable: '「{mode}」不可用，实际使用「{fallback}」。',
        enable: '请启用官方「自动授权审查」。',
        autoRisk: '模型批准的工具会在沙箱外执行，审查会额外消耗 token。',
        fullRisk: '工具可在沙箱外执行，无需审批。',
        saving: '正在保存…', loading: '正在加载…', retry: '重试',
        failed: '保存失败，请重试。', switchFailed: '权限切换失败，请重试。',
        locked: '当前配置只读。', offline: '暂时无法核对可用的权限模式。',
      },
      en: {
        title: 'Default session permissions', current: 'Current session permissions',
        hint: 'Choose the permission mode for new sessions',
        remember: 'Remember last choice', 'read-only': 'Read Only', 'workspace-write': 'Workspace Write',
        auto: 'Auto review', 'danger-full-access': 'Full access', custom: 'Custom',
        next: 'Your last manual choice was {mode}.',
        first: 'No manual choice yet. New sessions will use Auto review.',
        unavailable: '{mode} is unavailable. New sessions will use {fallback}.',
        enable: 'Enable Auto authorization review.',
        autoRisk: 'Approved tools run outside the sandbox. Reviews consume extra tokens.',
        fullRisk: 'Tools can run outside the sandbox without approval.',
        saving: 'Saving…', loading: 'Loading…', retry: 'Retry',
        failed: 'Could not save. Please retry.', switchFailed: 'Could not switch permissions. Please retry.',
        locked: 'These settings are read-only.', offline: 'Could not check available permission modes.',
      },
    }

    // The native picker lives in the top layer, outside the clipped composer.
    // Match the DSH shield family and its medium trigger / regular menu strokes.
    const shield = 'M2 4 6.6 2.15Q8 1.63 9.4 2.15L14 4v3.12C14 11.61 10.56 13.6 8 14.58 5.44 13.6 2 11.61 2 7.12Z'
    const paths = {
      [full]: shield + 'M8 4.5V10M8 11v1',
      'read-only': shield + 'M5.1 8.14 7.33 10.37 11.5 5.61',
      'workspace-write': 'M14 6.7V4L9.4 2.15Q8 1.63 6.6 2.15L2 4v3.12C2 11.61 5.44 13.6 8 14.58L9.27 14.04M5.5 6.5h5M5.5 10h3M10.38 13.48 14.23 8.24M12.5 13h3',
      auto: shield + 'M5.75 10.15 8 4.95 10.25 10.15M6.5 8.5h3',
      remember: 'M2 3v4h4M2 7a6 6 0 1 1 .7 4M8 4.5V8l2.5 1.5',
    }
    const icons = Object.entries(paths).map(([mode, path]) => {
      function mask(stroke) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="none" stroke="black" stroke-linejoin="round" stroke-width="${stroke}" d="${path}"/></svg>`
        return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
      }
      return `.pp-picker[data-icon="${mode}"]{--pp-icon:${mask(1.3)}}.pp-picker option[value="${mode}"]{--pp-icon:${mask(1.14)}}`
    }).join('')
    const css = `
      .pp-pref { display:flex; align-items:center; gap:8px 16px; flex-wrap:wrap; padding:16px 0; border-bottom:.5px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-primary); font-size:14px; line-height:22px; }
      .pp-pref .pp-text { flex:1 1 13em; min-width:0; }
      .pp-pref small { display:block; margin-top:4px; font-size:12px; line-height:18px; color:var(--dsw-alias-label-tertiary); }
      .pp-pref small[role=alert],.pp-error { color:var(--dsw-alias-state-error-primary); font-size:12px; }
      .pp-picker { position:relative; display:inline-flex; align-items:center; min-width:0; max-width:100%; border-radius:var(--dsw-radius-md); background:var(--dsw-alias-bg-module-platform); }
      .pp-pref .pp-picker { margin-inline-start:auto; }
      .pp-face { display:inline-flex; align-items:center; gap:8px; min-width:0; height:36px; padding-inline:14px; }
      .pp-label { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .pp-chevron { flex:none; color:var(--dsw-alias-label-caption); }
      .pp-picker.pp-session,.pp-retry { color:var(--dsw-alias-label-secondary); max-width:220px; font-size:13px; line-height:20px; font-weight:500; }
      .pp-session,.pp-retry { background:transparent; border-radius:var(--dsw-radius-sm); }
      .pp-session .pp-face,.pp-retry { height:28px; gap:4px; padding-inline:12px 4px; }
      .pp-retry { border:0; cursor:pointer; }
      .pp-picker select { position:absolute; inset:0; box-sizing:border-box; width:100%; height:100%; min-width:0; appearance:none; border:0; padding:0; border-radius:inherit; font:inherit; color:transparent; background:transparent; cursor:pointer; }
      .pp-picker:has(select:enabled:hover),.pp-retry:hover { background:var(--dsw-alias-interactive-bg-hover); }
      .pp-picker select:focus-visible,.pp-retry:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .pp-picker select:disabled { cursor:default; color:transparent; }
      .pp-picker:has(select:disabled) .pp-face { opacity:.65; }
      .pp-picker[data-icon] .pp-face::before,.pp-picker option[data-icon]::before { content:""; width:16px; height:16px; flex:none; background:currentColor; mask:var(--pp-icon) center/contain no-repeat; }
      .pp-picker option[data-icon]::before { width:14px; height:14px; }
      .pp-picker option { --pp-icon:none; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1); }
      .pp-picker option[value="danger-full-access"],.pp-picker[data-icon="danger-full-access"] .pp-face { color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-secondary)); }
      ${icons}
      @supports (appearance:base-select) {
        .pp-picker select,.pp-picker select::picker(select) { appearance:base-select; }
        .pp-picker select::picker-icon { display:none; }
        .pp-picker select::picker(select) { min-width:12em; padding:5px; border:1px solid var(--dsw-alias-border-l1); border-radius:var(--dsw-radius-md); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font-family:inherit; font-size:13px; line-height:20px; text-indent:0; }
        .pp-picker option { display:flex; align-items:center; gap:9px; padding:7px 10px; border-radius:var(--dsw-radius-sm); cursor:pointer; font-size:13px; font-weight:400; }
        .pp-picker option::checkmark { order:2; margin-inline-start:auto; }
        .pp-picker option[value="auto"]::after { content:"EXP"; font-size:9px; color:var(--dsw-alias-label-tertiary); }
        .pp-picker option:is(:hover,:focus-visible) { background:var(--dsw-alias-interactive-bg-hover); }
      }
      @container (max-width:460px) {
        .pp-session[data-icon] .pp-label { display:none; }
      }
    `

    function createCatalog(ctx) {
      let snapshot, revision = 0
      const listeners = new Set()
      function publish(value) {
        snapshot = value
        for (const listener of listeners) listener()
      }
      async function refresh() {
        const request = ++revision
        try {
          const result = await ctx.remote.permissionPresets.catalog()
          if (request === revision) publish(result.ok ? result.value : null)
        } catch {
          if (request === revision) publish(null)
        }
      }
      function start() {
        const off = ctx.remote.$on('permission-presets/catalog-changed', refresh)
        const reconnect = ctx.connection.generation.subscribe(() => { publish(undefined); void refresh() })
        void refresh()
        return () => { revision++; off(); reconnect() }
      }
      return {
        start, refresh, getSnapshot: () => snapshot,
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
      }
    }

    function label(t, value, name) {
      if (defaults.includes(value) || value === 'custom') return t(value)
      return name ?? value
    }

    function selectMode(next, { disabled, value, options, onSelect }) {
      if (!disabled && next !== value && options.some(item => item.value === next)) return onSelect(next)
    }

    function Picker(props) {
      const { t, value, options, disabled, id, session, danger, title } = props
      const icon = danger ? full : session && Object.hasOwn(paths, value) ? value : undefined
      const current = options.find(item => item.value === value)
      const text = label(t, value, current?.name)
      return h('span', { className: 'pp-picker' + (session ? ' pp-session' : ''), 'data-icon': icon },
        h('style', null, css),
        // Keep the native select for focus, keyboard handling and its popup.
        // The visible label shares one center line with both glyphs.
        h('span', { className: 'pp-face', 'aria-hidden': true },
          h('span', { className: 'pp-label' }, text),
          h('svg', { className: 'pp-chevron', width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none' },
            h('path', { d: 'M3 4.5 6 7.5 9 4.5', stroke: 'currentColor', strokeWidth: 1.25,
              strokeLinecap: 'round', strokeLinejoin: 'round' }))),
        h('select', {
          id, value, title, disabled,
          'aria-label': session ? t('current') : undefined,
          'aria-describedby': !session ? id + '-hint' : undefined,
          onChange: event => selectMode(event.currentTarget.value, props),
        },
        !current && h('option', { value, disabled: true }, text),
        options.map(item => h('option', {
          key: item.value, value: item.value, 'data-icon': Object.hasOwn(paths, item.value) || undefined,
          title: item.value === full ? t('fullRisk') : item.value === 'auto' ? t('autoRisk') : item.description,
        }, label(t, item.value, item.name)))))
    }

    function rowFor(form, directory) {
      const subscribe = listener => form.subscribe(listener)
      const snapshot = () => form.getSnapshot()
      const options = defaults.map(value => ({ value }))
      return function PermissionRow({ t }) {
        const state = useSyncExternalStore(subscribe, snapshot)
        const catalog = useSyncExternalStore(directory.subscribe, directory.getSnapshot)
        const [status, setStatus] = useState('')
        const id = useId()
        const mode = state.value?.mode ?? 'auto'
        const last = state.value?.last
        const target = mode === 'remember' ? last ?? 'auto' : mode
        const ready = state.status === 'ready'
        const unavailable = catalog && !catalog.options.some(option => option.value === target)
        const effective = unavailable ? catalog.defaultPreset : target
        let hint = t('hint')
        if (mode === 'remember') hint = last ? t('next', { mode: t(last) }) : t('first')
        if (unavailable) {
          hint = t('unavailable', { mode: t(target), fallback: label(t, effective) })
          if (target === 'auto') hint += ' ' + t('enable')
        }
        if (effective === 'auto' || effective === full) {
          const risk = t(effective === 'auto' ? 'autoRisk' : 'fullRisk')
          hint = mode === 'remember' || unavailable ? hint + ' ' + risk : risk
        }
        if (!ready) hint = t('loading')
        else if (!state.writable) hint += ' ' + t('locked')
        else if (catalog === null) hint += ' ' + t('offline')
        async function save(value) {
          setStatus('saving')
          try {
            const ok = await form.mutate([{ op: 'set', path: ['mode'], value }], state.revision)
            setStatus(ok ? '' : 'failed')
          } catch { setStatus('failed') }
        }
        return h('div', { className: 'pp-pref' },
          h('div', { className: 'pp-text' }, h('label', { htmlFor: id }, t('title')),
            h('small', { id: id + '-hint', role: status === 'failed' ? 'alert' : 'status' }, status ? t(status) : hint)),
          h(Picker, { id, t, value: mode, options, onSelect: save, danger: mode === full || effective === full,
            disabled: !ready || !state.writable || status === 'saving' }))
      }
    }

    function composerFor(directory) {
      return function SessionPermissions({ t, locked, useProjection, selectPermission, sessionId }) {
        const value = useProjection('permissions')?.currentValue
        const catalog = useSyncExternalStore(directory.subscribe, directory.getSnapshot)
        const [status, setStatus] = useState(null)
        const active = status?.sessionId === sessionId ? status : null
        if (value === undefined) return null
        const options = catalog?.options ?? []
        const current = options.find(item => item.value === value)
        const detail = value === full ? t('fullRisk') : value === 'auto' ? t('autoRisk') : current?.description
        const title = [label(t, value, current?.name), detail].filter(Boolean).join(' · ')
        async function change(next) {
          setStatus({ sessionId, busy: true })
          let ok = false
          try { ok = await selectPermission(next) } catch { /* retain the projected mode */ }
          setStatus(previous => previous?.sessionId !== sessionId ? previous : ok ? null : { sessionId, failed: true })
        }
        return h('span', { style: { display: 'contents' } },
          h(Picker, { t, session: true, title, value, options, danger: value === full,
            disabled: locked || active?.busy || !options.length, onSelect: change }),
          catalog === null && h('button', { type: 'button', className: 'pp-retry',
            onClick: directory.refresh, title: t('offline') }, t('retry')),
          active?.failed && h('span', { role: 'alert', className: 'pp-error' }, t('switchFailed')))
      }
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'connection', 'remote', 'remote:permissionPresets', 'remote:commands'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, messages))
        const directory = createCatalog(ctx)
        ctx.effect(directory.start)
        const form = ctx.configForms.get(ns)
        // Both original entries have priority 0 and return on disposal.
        ctx.effect(() => ctx.configForms.whileServed([ns], () =>
          ctx.slots.inject(settingsSlot, () => ctx.slots.register({
            name: settingsSlot, id: 'permission', order: 0, priority: -1, locale: ns,
          }, rowFor(form, directory)))))
        ctx.slots.inject(composerSlot, () => ctx.slots.register({
          name: composerSlot, priority: -1, locale: ns,
          inject: sessionId => ({
            async selectPermission(value) {
              if (!directory.getSnapshot()?.options.some(option => option.value === value)) return false
              // Use the command path so successful manual picks remain observable.
              const reply = await ctx.remote.commands.execute(sessionId, '/permission ' + value, [])
              return reply.ok && reply.value?.result.kind === 'success'
            },
          }),
        }, composerFor(directory)))
      },
    }
  },
})
