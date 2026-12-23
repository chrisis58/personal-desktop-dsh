window.__ModuleLoader__.load({
  id: '@local/catalog-entry-copy',
  factory(require) {
    const { createElement: h, useEffect, useRef, useState } = require('react')
    const { Button, IconCopyOutlineRegular, IconCheckOutlineRegular } =
      require('@deepseek-ai/dsh-client-ui-primitives/client')

    const slot = 'plugins.detail.actions'
    const namespace = 'catalogEntryCopy'
    const categories = ['workflow', 'ui', 'context', 'sessions']
    const messages = {
      zh: {
        copy: '复制清单条目', copied: '已复制', category: '清单分类',
        workflow: '工作流', ui: '界面', context: '上下文', sessions: '会话',
        manual: '无法写入剪贴板，请手动复制下方条目。', close: '关闭',
      },
      en: {
        copy: 'Copy catalog entry', copied: 'Copied', category: 'Catalog category',
        workflow: 'Workflow', ui: 'Interface', context: 'Context', sessions: 'Sessions',
        manual: 'Clipboard unavailable. Copy the selected entry manually.', close: 'Close',
      },
    }

    function ManualCopy({ text, t, onClose }) {
      const dialog = useRef(null)
      const field = useRef(null)
      useEffect(() => {
        dialog.current.showModal()
        field.current.select()
      }, [])
      return h('dialog', { ref: dialog, onClose, 'aria-label': t('copy') },
        h('p', null, t('manual')),
        h('textarea', {
          ref: field, readOnly: true, rows: 5, value: text, 'aria-label': t('copy'),
          onFocus: event => event.target.select(),
        }),
        h(Button, { size: 'sm', variant: 'outline', onClick: () => dialog.current.close() }, t('close')),
      )
    }

    function CopyAction({ name, local, t }) {
      const [category, setCategory] = useState(local ? 'local' : 'workflow')
      const [status, setStatus] = useState('idle')
      useEffect(() => {
        if (status !== 'copied') return
        const timer = setTimeout(() => setStatus('idle'), 1800)
        return () => clearTimeout(timer)
      }, [status])

      // The profile can contain private data. Construct the two public fields explicitly.
      const text = JSON.stringify({ name, category }, null, 2)
      async function copy() {
        setStatus('pending')
        try {
          await navigator.clipboard.writeText(text)
          setStatus('copied')
        } catch {
          setStatus('manual')
        }
      }

      const pending = status === 'pending'
      const copied = status === 'copied'
      const label = t(copied ? 'copied' : 'copy')
      return h('div', { className: 'catalog-entry-copy' },
        !local && h('select', {
          'aria-label': t('category'), title: t('category'), value: category, disabled: pending,
          onChange(event) {
            const next = event.target.value
            if (!categories.includes(next)) return
            setCategory(next)
            setStatus('idle')
          },
        }, categories.map(id => h('option', { key: id, value: id }, t(id)))),
        h(Button, {
          size: 'sm', variant: 'outline', onClick: copy, disabled: pending,
          title: label, 'aria-label': label, 'aria-live': 'polite',
          icon: h(copied ? IconCheckOutlineRegular : IconCopyOutlineRegular, { size: 14 }),
        }, h('span', { className: 'catalog-entry-copy-label' }, label)),
        status === 'manual' && h(ManualCopy, { text, t, onClose: () => setStatus('idle') }),
      )
    }

    function DetailAction({ subject, t }) {
      if (subject?.kind !== 'bundle' || !subject.pkg?.installed || subject.pkg.official) return null
      const { name } = subject.pkg
      if (typeof name !== 'string' || name.length > 214) return null
      const local = name.startsWith('@local/')
      const valid = local
        ? /^@local\/[a-z0-9][a-z0-9-]*$/.test(name)
        : /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/.test(name)
      if (!valid) return null
      // Reset feedback and category when the host reuses the detail page.
      return h(CopyAction, { key: name, name, local, t })
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, messages), 'catalog-entry-copy: locale')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.textContent = `
            .catalog-entry-copy { display: flex; align-items: center; gap: 6px; -webkit-app-region: no-drag }
            .catalog-entry-copy select {
              height: 28px; padding-inline: 6px; border-radius: 8px; font: inherit; font-size: 13px;
              color: inherit; background: transparent; border: 1px solid var(--dsw-alias-border-l3, #8886)
            }
            .catalog-entry-copy option { color: CanvasText; background: Canvas }
            .catalog-entry-copy dialog { border: 0; border-radius: 14px; padding: 20px; width: min(380px, 80vw) }
            .catalog-entry-copy dialog::backdrop { background: #0005 }
            .catalog-entry-copy dialog p { margin: 0 }
            .catalog-entry-copy textarea { box-sizing: border-box; width: 100%; margin: 12px 0; font: 13px monospace }
            @media (max-width: 760px) { .catalog-entry-copy-label { display: none } }
          `
          document.head.append(style)
          return () => style.remove()
        }, 'catalog-entry-copy: styles')
        ctx.slots.inject(slot, () => ctx.slots.register({
          name: slot, id: 'catalog-entry-copy', locale: namespace,
        }, DetailAction))
      },
    }
  },
})
