window.__ModuleLoader__.load({
  id: '@local/auto-review-model',
  factory(require) {
    const { createElement: h, useId, useState, useEffect, useSyncExternalStore } = require('react')
    const name = 'plugins.bundle.config'
    const key = '@local/auto-review-model'
    const id = 'auto-review-model'
    const routeKey = route => JSON.stringify([route.provider, route.model])
    const field = {
      font: 'inherit', color: 'inherit', borderRadius: 8, padding: '7px 12px',
      border: '1px solid var(--dsw-alias-border-l4)', background: 'var(--dsw-alias-bg-layer-2)',
    }
    const subtle = { color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.6, margin: 0 }
    return {
      inject: ['slots', 'locale', 'configForms', 'remote', 'remote.models'],
      apply(ctx) {
        const form = ctx.configForms.get(id)
        const subscribe = fn => form.subscribe(fn)
        const current = () => form.getSnapshot()
        const subscribeLocale = fn => ctx.locale.subscribe(fn)
        const language = () => ctx.locale.getSnapshot().active

        function ReviewSettings({ view }) {
          const locale = useSyncExternalStore(subscribeLocale, language)
          const t = (zh, en) => locale.startsWith('zh') ? zh : en
          const source = useSyncExternalStore(subscribe, current)
          const [catalog, setCatalog] = useState(null)
          const [refresh, setRefresh] = useState(0)
          const [draft, setDraft] = useState(null)
          const [saving, setSaving] = useState(false)
          const [result, setResult] = useState('')
          const selectId = useId()
          useEffect(() => {
            if (view !== 'page') return
            let active = true
            setCatalog(null)
            const load = async () => {
              const response = await ctx.remote.models.catalog()
              if (!active) return
              if (!response.ok) throw new Error('catalog')
              setCatalog({ groups: response.value.groups, partial: response.value.failures.length > 0 })
            }
            load().catch(() => { if (active) setCatalog({ groups: [], partial: true }) })
            return () => { active = false }
          }, [refresh, view])

          if (source.status !== 'ready' || !source.value) {
            return h('span', { role: 'status' }, source.status === 'loading'
              ? t('正在读取设置…', 'Loading settings…')
              : t('请启用插件并重新连接 DSH。', 'Enable the plugin and reconnect to DSH.'))
          }
          const saved = source.value
          if (view !== 'page') return saved.provider + ' / ' + saved.model
          const value = draft?.value ?? saved
          const groups = catalog?.groups ?? []
          const listed = groups.some(g => g.id === value.provider && g.models.some(m => m.id === value.model))
          const stale = draft && draft.revision !== source.revision
          const edit = change => {
            setResult('')
            setDraft({ revision: draft?.revision ?? source.revision, value: { ...value, ...change } })
          }
          const reset = () => { setDraft(null); setResult('') }
          const save = async () => {
            if (saving || !draft || stale || !listed || !source.writable) return
            setSaving(true)
            try {
              const ok = await form.mutate(['provider', 'model', 'allProviders'].map(k => ({
                op: 'set', path: [k], value: value[k],
              })), draft.revision)
              if (ok) setDraft(null)
              setResult(ok ? 'saved' : 'failed')
            } catch { setResult('failed') }
            finally { setSaving(false) }
          }
          const disabled = saving || !source.writable
          const button = (label, action, locked, primary = false) => h('button', {
            type: 'button', onClick: action, disabled: locked,
            style: { ...field, cursor: locked ? 'default' : 'pointer', opacity: locked ? 0.5 : 1,
              ...(primary ? { background: 'var(--dsw-alias-button-primary-fill)',
                color: 'var(--dsw-alias-label-primary-foreground)' } : {}) },
          }, label)
          return h('section', { style: { display: 'grid', gap: 12, minWidth: 0, padding: '12px 0' } },
            h('label', { htmlFor: selectId, style: { fontWeight: 600 } },
              t('自动审查模型', 'Auto-review model')),
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
              h('select', { id: selectId, style: { ...field, flex: '1 1 230px', minWidth: 0, maxWidth: '100%' },
                value: routeKey(value), disabled: disabled || !catalog,
                onChange: e => {
                  const [provider, model] = JSON.parse(e.target.value)
                  edit({ provider, model })
                } },
              !listed && h('option', { value: routeKey(value), disabled: true }, value.provider + ' / ' + value.model),
              groups.filter(g => g.models.length).map(g => h('optgroup', { key: g.id, label: g.name || g.id },
                g.models.map(m => h('option', { key: m.id, value: routeKey({ provider: g.id, model: m.id }) },
                  (g.name || g.id) + ' / ' + (m.name || m.id)))))),
              button(t('刷新列表', 'Refresh'), () => setRefresh(n => n + 1), saving || !catalog)),
            h('label', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
              h('input', { type: 'checkbox', checked: value.allProviders, disabled,
                onChange: e => edit({ allProviders: e.target.checked }) }),
              t('也审查其他提供商的会话', 'Also review sessions from other providers')),
            h('p', { style: subtle }, draft && !saving && t('未保存 · ', 'Unsaved · '), value.allProviders
              ? t('适用于所有已启用自动授权审查的会话。', 'Applies to all sessions using Auto review. ')
              : t('仅适用于启用自动授权审查的 openai-codex 会话。', 'Only openai-codex sessions using Auto review are affected. '),
            t('主模型不变。审查服务商会收到相关指令、工作目录和工具参数，并消耗其额度。放行后工具可获完整主机访问权限，请只选可信模型。审查失败时不会执行工具。',
              'The main model stays unchanged. The reviewer receives instructions, the working directory and tool arguments, and uses its own quota. Only choose a trusted reviewer. Approved tools may get full host access. Failed reviews block execution.')),
            !catalog ? h('span', { role: 'status' }, t('正在读取模型…', 'Loading models…'))
              : !listed || catalog.partial ? h('p', { role: 'alert', style: subtle }, !listed
                ? t('列表中没有此模型。请检查账号登录和模型设置，再刷新列表。', 'Model unavailable. Check sign-in and model settings, then refresh.')
                : t('部分提供商未能加载。', 'Some providers could not be loaded.')) : null,
            h('div', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 } },
              h('span', { role: 'status', style: { ...subtle, flex: '1 1 140px', overflowWrap: 'anywhere' } },
                !source.writable ? t('设置为只读', 'Read-only settings')
                  : stale && !saving ? t('配置已更改，请撤销编辑后重选。', 'Settings changed. Discard edits and select again.')
                  : result === 'failed' ? t('未能保存，请重新检查设置。', 'Save failed. Check settings and retry.')
                  : (result === 'saved' ? t('已保存 · ', 'Saved · ') : t('生效中 · ', 'Active · ')) +
                    (saved.allProviders ? t('所有提供商', 'All providers') : 'openai-codex') + ' → ' + saved.provider + ' / ' + saved.model),
              draft && button(t('撤销编辑', 'Discard'), reset, saving),
              button(saving ? t('保存中…', 'Saving…') : t('保存', 'Save'), save,
                disabled || !draft || stale || !listed, true)))
        }

        ctx.slots.inject(name, () => ctx.slots.register({ name, key }, ReviewSettings))
      },
    }
  },
})
