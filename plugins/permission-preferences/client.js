window.__ModuleLoader__.load({
  id: '@local/permission-preferences',
  factory(require) {
    const { createElement: h, useState, useEffect, useRef, useId, useSyncExternalStore } = require('react')
    const ns = 'permission-preferences'
    const slot = 'settings.general.group.display.item'
    const choices = ['remember', 'read-only', 'workspace-write', 'auto', 'danger-full-access']
    const messages = {
      zh: {
        title: '会话默认权限', hint: '选择新会话的默认权限模式',
        remember: '记住上次选择', 'read-only': '仅可查看', 'workspace-write': '工作区内修改',
        auto: '自动审查', 'danger-full-access': '完全权限',
        next: '沿用上次手动选择的模式，下次新建会话将使用「{mode}」。',
        first: '尚无手动选择，先使用「自动审查」。',
        unavailable: '「{mode}」不可用，实际使用「{fallback}」。',
        enable: '请启用官方「自动授权审查」。',
        autoRisk: '模型批准的工具会在沙箱外执行，审查会额外消耗 token。',
        fullRisk: '新会话中的工具可在沙箱外执行，无需审批。',
        rememberRisk: '之后手动选择的权限也会用于新会话，包括完全权限。',
        confirm: '确认使用', cancel: '取消', saving: '正在保存…', loading: '正在加载…',
        failed: '保存失败，请重试。', locked: '当前配置只读。', offline: '暂时无法核对可用的权限模式。',
      },
      en: {
        title: 'Default session permissions', hint: 'Choose the permission mode for new sessions',
        remember: 'Remember last choice', 'read-only': 'Read Only', 'workspace-write': 'Workspace Write',
        auto: 'Auto review', 'danger-full-access': 'Full access',
        next: 'New sessions will use your last manual choice, {mode}.',
        first: 'No manual choice yet. New sessions will use Auto review.',
        unavailable: '{mode} is unavailable. New sessions will use {fallback}.',
        enable: 'Enable Auto authorization review.',
        autoRisk: 'Approved tools run outside the sandbox. Reviews consume extra tokens.',
        fullRisk: 'New sessions can run tools outside the sandbox without approval.',
        rememberRisk: 'Future choices will carry over to new sessions, including Full access.',
        confirm: 'Confirm', cancel: 'Cancel', saving: 'Saving…', loading: 'Loading…',
        failed: 'Could not save. Please retry.', locked: 'These settings are read-only.',
        offline: 'Could not check available permission modes.',
      },
    }

    const css = `
      .pp-pref { padding:16px 0; border-bottom:.5px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-primary); font:inherit; font-size:14px; line-height:22px; }
      .pp-pref .pp-line { display:flex; align-items:center; gap:8px 16px; flex-wrap:wrap; }
      .pp-pref .pp-text { flex:1 1 13em; min-width:0; }
      .pp-pref small { display:block; margin-top:4px; font-size:12px; line-height:18px; color:var(--dsw-alias-label-tertiary); }
      .pp-pref small[role=alert] { color:var(--dsw-alias-state-error-primary); }
      .pp-pref .pp-picker { position:relative; max-width:100%; margin-inline-start:auto; }
      .pp-pref select,.pp-pref button { font:inherit; color:inherit; border:0; border-radius:var(--dsw-radius-md); background:var(--dsw-alias-bg-module-platform); min-height:36px; padding:0 14px; cursor:pointer; }
      .pp-pref select { appearance:none; padding-inline-end:35px; max-width:100%; }
      .pp-pref select option { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1); }
      .pp-pref .pp-picker::after { content:""; position:absolute; top:calc(50% - 5px); inset-inline-end:15px; width:6px; height:6px; transform:rotate(45deg); border:solid currentColor; border-width:0 1.4px 1.4px 0; pointer-events:none; }
      .pp-pref :is(select,button):hover:enabled { background:var(--dsw-alias-interactive-bg-hover); }
      .pp-pref :is(select,button):focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .pp-pref :disabled { cursor:default; opacity:.6; }
      .pp-pref .pp-actions { display:flex; gap:8px; justify-content:flex-end; margin-top:10px; }
      .pp-pref .pp-actions button:last-child { font-weight:600; }
    `

    function watchCatalog(ctx, update) {
      let revision = 0
      async function refresh() {
        const request = ++revision
        try {
          const result = await ctx.remote.permissionPresets.catalog()
          if (request === revision) update(result.ok ? result.value : null)
        } catch {
          if (request === revision) update(null)
        }
      }
      const off = ctx.remote.$on('permission-presets/catalog-changed', refresh)
      const reconnect = ctx.connection.generation.subscribe(refresh)
      refresh()
      return () => { revision++; off(); reconnect() }
    }

    function rowFor(ctx, form) {
      const subscribe = listener => form.subscribe(listener)
      const snapshot = () => form.getSnapshot()
      return function PermissionRow({ t }) {
        const state = useSyncExternalStore(subscribe, snapshot)
        const [catalog, setCatalog] = useState()
        const [draft, setDraft] = useState(null)
        const [status, setStatus] = useState('')
        const picker = useRef(null)
        const id = useId()
        useEffect(() => watchCatalog(ctx, setCatalog), [])
        const mode = state.value?.mode ?? 'auto'
        const choice = draft?.revision === state.revision && state.writable ? draft?.value : undefined
        const selected = choice ?? mode
        const last = state.value?.last
        const target = selected === 'remember' ? last ?? 'auto' : selected
        const busy = status === 'saving'
        const ready = state.status === 'ready'
        const unavailable = catalog && !catalog.options.some(option => option.value === target)
        let hint = t('hint')
        if (selected === 'remember') hint = last ? t('next', { mode: t(last) }) : t('first')
        if (target === 'auto' || target === 'danger-full-access') {
          const risk = t(target === 'auto' ? 'autoRisk' : 'fullRisk')
          hint = selected === 'remember' ? hint + ' ' + risk : risk
        }
        if (unavailable) {
          const fallback = catalog.defaultPreset
          hint = t('unavailable', { mode: t(target), fallback: choices.includes(fallback) ? t(fallback) : fallback })
          if (target === 'auto') hint += ' ' + t('enable')
        }
        if (choice === 'remember') hint += ' ' + t('rememberRisk')
        if (!ready) hint = t('loading')
        else if (!state.writable) hint = t('locked')
        else if (catalog === null) hint += ' ' + t('offline')
        function cancel() {
          setDraft(null)
          picker.current?.focus()
        }
        async function save(value) {
          setDraft(null)
          setStatus('saving')
          try {
            const ok = await form.mutate([{ op: 'set', path: ['mode'], value }], state.revision)
            setStatus(ok ? '' : 'failed')
          } catch { setStatus('failed') }
        }
        function change(event) {
          const value = event.currentTarget.value
          setStatus('')
          if (value === mode) return cancel()
          if (['auto', 'danger-full-access', 'remember'].includes(value)) {
            setDraft({ value, revision: state.revision })
          } else void save(value)
        }
        return h('div', { className: 'pp-pref', onKeyDown: e => {
          if (choice && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cancel() }
        } }, h('style', null, css),
        h('div', { className: 'pp-line' },
          h('div', { className: 'pp-text' }, h('label', { htmlFor: id }, t('title')),
            h('small', { id: id + '-hint', role: status === 'failed' ? 'alert' : 'status' }, status ? t(status) : hint)),
          h('div', { className: 'pp-picker' },
            h('select', { ref: picker, id, value: selected, 'aria-describedby': id + '-hint',
              disabled: !ready || !state.writable || busy, onChange: change },
            choices.map(value => h('option', { key: value, value }, t(value)))))),
        choice && h('div', { className: 'pp-actions' },
          h('button', { type: 'button', onClick: cancel }, t('cancel')),
          h('button', { type: 'button', onClick: () => save(choice) }, t('confirm'))))
      }
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'connection', 'remote', 'remote:permissionPresets'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, messages))
        const form = ctx.configForms.get(ns)
        // The original entry has priority 0. Removing our entry reveals it again.
        ctx.effect(() => ctx.configForms.whileServed([ns], () =>
          ctx.slots.inject(slot, () => ctx.slots.register({
            name: slot, id: 'permission', order: 0, priority: -1, locale: ns,
          }, rowFor(ctx, form)))))
      },
    }
  },
})
