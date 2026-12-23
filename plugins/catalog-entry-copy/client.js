window.__ModuleLoader__.load({
  id: '@local/catalog-entry-copy',
  factory(require) {
    const { createElement: h, useEffect, useRef, useState } = require('react')
    const { Button, Menu, IconCopyOutlineRegular, IconCheckOutlineRegular, IconChevronDownOutlineRegular } =
      require('@deepseek-ai/dsh-client-ui-primitives/client')

    const slot = 'plugins.detail.actions'
    const namespace = 'catalogEntryCopy'
    const categories = ['ui', 'context', 'sessions', 'workflow']
    const messages = {
      zh: {
        copy: '复制清单条目', copied: '已复制', category: '选择分类并复制',
        workflow: '工作流', ui: '界面', context: '上下文', sessions: '会话',
        manual: '无法写入剪贴板，请手动复制下方条目。', close: '关闭',
      },
      en: {
        copy: 'Copy catalog entry', copied: 'Copied', category: 'Choose a category to copy',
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

    function CopyAction({ name, t }) {
      const [state, setState] = useState({ status: 'idle' })
      const { status } = state
      useEffect(() => {
        if (status !== 'copied') return
        const timer = setTimeout(() => setState({ status: 'idle' }), 1800)
        return () => clearTimeout(timer)
      }, [status])

      async function copy(category) {
        if (status !== 'open' || !categories.includes(category)) return
        // Construct only the public fields and write during the selection gesture.
        const text = JSON.stringify({ name, category }, null, 2)
        setState({ status: 'pending' })
        try {
          await navigator.clipboard.writeText(text)
          setState({ status: 'copied' })
        } catch {
          setState({ status: 'manual', text })
        }
      }

      const open = status === 'open'
      const copied = status === 'copied'
      const label = t(copied ? 'copied' : 'copy')
      const close = () => setState({ status: 'idle' })
      const anchor = h(Button, {
        size: 'sm', variant: 'outline', disabled: status === 'pending',
        title: label, 'aria-label': label, 'aria-live': 'polite',
        'aria-haspopup': 'menu', 'aria-expanded': open,
        icon: h(copied ? IconCheckOutlineRegular : IconCopyOutlineRegular, { size: 14 }),
        onClick: () => setState({ status: open ? 'idle' : 'open' }),
        onKeyDown(event) {
          if (event.key !== 'ArrowDown' || open) return
          event.preventDefault()
          setState({ status: 'open' })
        },
      }, h('span', { className: 'catalog-entry-copy-label' }, label),
      h(IconChevronDownOutlineRegular, { size: 12, 'aria-hidden': true }))
      return h('div', { className: 'catalog-entry-copy' },
        h(Menu, {
          anchor, open, onClose: close, onSelect: copy, align: 'end', portal: true, autoFocus: true,
          items: [
            { id: 'heading', type: 'label', text: t('category') },
            ...categories.map(id => ({ id, label: t(id) })),
          ],
        }),
        status === 'manual' && h(ManualCopy, { text: state.text, t, onClose: close }),
      )
    }

    function DetailAction({ subject, t }) {
      if (subject?.kind !== 'bundle' || !subject.pkg?.installed || subject.pkg.official) return null
      const { name } = subject.pkg
      if (typeof name !== 'string' || name.length > 214) return null
      const valid = name.startsWith('@local/')
        ? /^@local\/[a-z0-9][a-z0-9-]*$/.test(name)
        : /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/.test(name)
      if (!valid) return null
      // Close the menu and clear feedback when the host reuses the detail page.
      return h(CopyAction, { key: name, name, t })
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, messages), 'catalog-entry-copy: locale')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.textContent = `
            .catalog-entry-copy { display: flex; -webkit-app-region: no-drag }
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
