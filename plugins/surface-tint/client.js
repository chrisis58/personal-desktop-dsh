window.__ModuleLoader__.load({
  id: '@local/surface-tint',
  factory(require) {
    const { createElement: h, useState } = require('react')
    const NS = 'surface-tint'
    const STORAGE_KEY = 'dsh.surface-tint.strength.v1'
    const MAX_STRENGTH = 100
    const defaults = { sidebar: 12, main: 7, spread: 'mixed' }
    const fields = ['sidebar', 'main']
    const spreads = ['mixed', 'diagonal', 'corner']
    const locales = {
      zh: {
        title: '渐变强度',
        sidebar: '左侧区域和标题栏',
        main: '主会话区和右侧栏',
        spread: '扩散方式',
        mixed: '分区组合',
        diagonal: '斜向渐变',
        corner: '角落扩散',
      },
      en: {
        title: 'Gradient strength',
        sidebar: 'Left area and title bar',
        main: 'Main conversation and right sidebar',
        spread: 'Gradient direction',
        mixed: 'Mixed by area',
        diagonal: 'Diagonal',
        corner: 'Corner glow',
      },
    }

    const CSS = `
@supports (color: color-mix(in srgb, white, black)) {
  body {
    --dsh-tint-inner: #f8eaea;
    --dsh-tint-mid: #eef5f1;
    --dsh-tint-outer: #d9f5f0;
    --dsh-tint-edge: #e3fff7;
  }

  body[data-ds-dark-theme] {
    --dsh-tint-inner: #2a2c50;
    --dsh-tint-mid: #3a3c70;
    --dsh-tint-outer: #1f2035;
    --dsh-tint-edge: #1d1e20;
  }

  #root,
  #root :has(> [data-shell-overlay])[data-sidebar-collapsed],
  #root :has(> [data-shell-overlay]) > :is(:has(> [data-slot="sidebar"]), :has(> * > [data-slot="main"]), [data-rightbar-col]),
  #root :has(> [data-shell-overlay]) > [data-shell-overlay] [data-sidebar-rail] {
    --dsh-tint-column-stops:
      color-mix(in srgb, var(--dsh-tint-inner) var(--dsh-tint-strength), transparent),
      color-mix(in srgb, var(--dsh-tint-mid) calc(var(--dsh-tint-strength) * 0.65), transparent) 35%,
      color-mix(in srgb, var(--dsh-tint-outer) calc(var(--dsh-tint-strength) * 0.47), transparent) 65%,
      color-mix(in srgb, var(--dsh-tint-edge) calc(var(--dsh-tint-strength) * 0.32), transparent);
    --dsh-tint-diagonal: linear-gradient(var(--dsh-tint-angle), var(--dsh-tint-column-stops));
    --dsh-tint-corner: radial-gradient(
      ellipse farthest-corner at var(--dsh-tint-origin), var(--dsh-tint-column-stops)
    );
    --dsh-tint-column-image: var(--dsh-tint-diagonal);

    html[data-dsh-tint-spread="corner"] & {
      --dsh-tint-column-image: var(--dsh-tint-corner);
    }
  }

  html[data-windows-titlebar] #root {
    --dsh-tint-angle: 145deg;
    --dsh-tint-origin: 6% 18%;
    --dsh-tint-strength: var(--dsh-tint-sidebar-strength, ${defaults.sidebar}%);
    --dsh-tint-left-image: var(--dsh-tint-column-image);
    --dsh-tint-left-size: 100dvw 100dvh;
  }

  #root :has(> [data-shell-overlay]) {
    & > :is(:has(> [data-slot="sidebar"]), :has(> * > [data-slot="main"]), [data-rightbar-col]),
    & > [data-shell-overlay] [data-sidebar-rail] {
      background-image: var(--dsh-tint-column-image);
    }

    & > :has(> [data-slot="sidebar"]),
    &:not([data-sidebar-collapsed]) > [data-shell-overlay] [data-sidebar-rail] {
      --dsh-tint-angle: 145deg;
      --dsh-tint-origin: 14% 18%;
      --dsh-tint-strength: var(--dsh-tint-sidebar-strength, ${defaults.sidebar}%);
    }

    & > :has(> [data-slot="sidebar"]) > [data-slot="sidebar"] > div:only-child {
      background-color: transparent;
    }

    &[data-sidebar-collapsed],
    & > :is(:has(> * > [data-slot="main"]), [data-rightbar-col]),
    &[data-sidebar-collapsed] > [data-shell-overlay] [data-sidebar-rail] {
      --dsh-tint-angle: 114deg;
      --dsh-tint-origin: 86% 24%;
      --dsh-tint-strength: var(--dsh-tint-main-strength, ${defaults.main}%);

      html[data-dsh-tint-spread="mixed"] & {
        --dsh-tint-column-image: var(--dsh-tint-corner);
      }
    }

    & > :has(> * > [data-slot="main"]) [data-slot="main"] :is(
      [data-slot="main.conversation"] > [data-phase],
      [data-file-browser-main],
      [data-testid="task-manager-page"],
      [data-testid="task-manager-page"] > aside,
      [data-testid="task-manager-page"] > aside > footer
    ) {
      background-color: transparent;
    }
  }

  html[data-windows-titlebar] #root :has(> [data-shell-overlay]) {
    --dsh-tint-chrome-height: calc(100dvh - var(--dsh-windows-titlebar-height, 40px));
    --dsh-tint-main-size: calc(100dvw - var(--dsh-windows-sidebar-width, 0px) - var(--dsh-tint-rail-width, 0px))
      var(--dsh-tint-chrome-height);

    /* The conversation's rounded corner reveals the frame's fill. */
    background-image: var(--dsh-tint-left-image);
    background-size: var(--dsh-tint-left-size);
    background-position: calc(0px - var(--dsh-tint-rail-width, 0px)) 0;
    background-repeat: no-repeat;

    & > :is(:has(> * > [data-slot="main"]), [data-rightbar-col]),
    &[data-sidebar-collapsed] > [data-shell-overlay] [data-sidebar-rail] {
      background-size: var(--dsh-tint-main-size);
      background-repeat: no-repeat;
    }

    & > :has(> * > [data-slot="main"]) {
      background-position: var(--dsh-tint-main-offset, 0px) 0;

      /* The sticky header covers scrolling cards with its original opaque fill.
         Paint the same slice of the main gradient over that fill. */
      & [data-plugin-panel] > [data-plugin-body] > [data-plugin-bar][data-natural]::before {
        background-image: var(--dsh-tint-column-image);
        background-size: var(--dsh-tint-main-size);
        background-position: var(--dsh-tint-main-offset, 0px) 0;
        background-repeat: no-repeat;
      }

      /* The sticky composer fades out scrolling messages against the main wash. */
      & [data-slot="main.conversation"] > [data-phase="active"] [data-conversation-scroll] > [data-composer-seat] {
        background-image: none;

        &::before {
          content: '';
          position: absolute;
          inset: 0;
          z-index: -1;
          pointer-events: none;
          background-color: var(--dsw-alias-bg-base);
          background-image: var(--dsh-tint-column-image);
          background-size: var(--dsh-tint-main-size);
          background-position: var(--dsh-tint-main-offset, 0px) bottom;
          background-repeat: no-repeat;
          mask-image: linear-gradient(transparent, black 36px);
        }
      }
    }

    & > [data-rightbar-col] {
      background-color: var(--dsw-alias-bg-base);
      background-position: right top;

      & [data-sidebar-right-panel="push"][data-sidebar-right-open] :is(
        [data-dockkit-host="dock"], [data-dockkit-host="dock"] [data-dockkit-pane], [data-dockkit-empty]
      ) {
        background-color: transparent;
      }
    }

    &[data-sidebar-collapsed] {
      --dsh-tint-main-size: 100dvw var(--dsh-tint-chrome-height);
      --dsh-tint-main-offset: calc(0px - var(--dsh-tint-rail-width, 0px));
      background-image: var(--dsh-tint-column-image);
      background-size: var(--dsh-tint-main-size);
      background-position: var(--dsh-tint-main-offset) var(--dsh-windows-titlebar-height, 40px);

      & > [data-shell-overlay] [data-sidebar-rail] {
        background-color: var(--dsw-alias-bg-base);
        background-position: 0 0;
      }
    }
  }

  html[data-windows-titlebar] #root :has(> [data-shell-overlay] [data-sidebar-rail]) {
    --dsh-tint-rail-width: 56px;
  }

  /* The title bar and left columns clip the same window-sized image. */
  html[data-windows-titlebar] #root :has(> [data-shell-overlay]):not([data-sidebar-collapsed]) {
    --dsh-tint-left-y: calc(0px - var(--dsh-windows-titlebar-height, 40px));

    & > :has(> [data-slot="sidebar"]),
    & > [data-shell-overlay] [data-sidebar-rail] {
      background-image: var(--dsh-tint-left-image);
      background-size: var(--dsh-tint-left-size);
      background-position: 0 var(--dsh-tint-left-y);
      background-repeat: no-repeat;
    }

    & > :has(> [data-slot="sidebar"]) {
      background-position-x: calc(0px - var(--dsh-tint-rail-width, 0px));
    }
  }

  html[data-windows-titlebar] #root {
    /* Leave a clear strip ahead of the native Windows button overlay. */
    --dsh-tint-titlebar-fade-end: clamp(
      0px,
      calc(env(titlebar-area-x, 0px) + env(titlebar-area-width, 100dvw) - 16px),
      calc(100dvw - 168px)
    );
    --dsh-tint-titlebar-fade-start: max(0px, calc(var(--dsh-tint-titlebar-fade-end) - clamp(96px, 18dvw, 260px)));

    &::before,
    & :has(> [data-shell-overlay])::before {
      background-image:
        var(--dsh-tint-settings-caption-mask, none),
        linear-gradient(to right, transparent var(--dsh-tint-titlebar-fade-start), var(--dsw-specific-sidebar-fill) var(--dsh-tint-titlebar-fade-end)),
        linear-gradient(to bottom, color-mix(in srgb, var(--dsw-specific-sidebar-fill) 60%, transparent), transparent 88%),
        var(--dsh-tint-left-image);
      background-size: 100dvw 100%, 100dvw 100%, 100dvw 100%, var(--dsh-tint-left-size);
      background-repeat: no-repeat;
      background-position: 0 0;
    }

    & :has(> [data-shell-overlay])::before {
      background-position-x: calc(0px - var(--dsh-tint-rail-width, 0px));
    }
  }

  /* Match the settings scrim along the caption's lower edge. */
  html[data-windows-titlebar] body:has(> [role="presentation"] > [role="dialog"][data-shortcut-modal="settings"]) #root {
    --dsh-tint-settings-caption-mask: linear-gradient(
      to right,
      var(--dsw-alias-bg-mask-1) var(--dsh-tint-titlebar-fade-start),
      transparent var(--dsh-tint-titlebar-fade-end)
    );
  }
}

.dsh-tint-settings {
  border: 0;
  margin: 0;
  min-inline-size: 0;
  padding: 4px 0 0;
}

.dsh-tint-settings legend {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  padding: 0;
}

.dsh-tint-settings-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px 12px;
  margin-top: 10px;
}

.dsh-tint-settings-row output {
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}

.dsh-tint-settings-row input {
  grid-column: 1 / -1;
  width: 100%;
  margin: 3px 0;
  accent-color: var(--dsw-alias-state-business-primary);
}

.dsh-tint-settings-row select {
  color: inherit;
  font: inherit;
  background-color: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 6px;
  padding: 4px 8px;
}
`

    const readSettings = () => {
      try {
        const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
        const strengths = Object.fromEntries(fields.map((field) => {
          const value = stored?.[field]
          return [field, Number.isInteger(value) && value >= 0 && value <= MAX_STRENGTH ? value : defaults[field]]
        }))
        return { ...strengths, spread: spreads.includes(stored?.spread) ? stored.spread : defaults.spread }
      } catch {
        return defaults
      }
    }

    const variable = (field) => `--dsh-tint-${field}-strength`

    function TintSettings({ t, getSettings, updateSetting, saveSettings }) {
      const [settings, setSettings] = useState(getSettings)
      return h('fieldset', { className: 'dsh-tint-settings' },
        h('legend', null, t('title')),
        h('div', { className: 'dsh-tint-settings-row' },
          h('label', { htmlFor: 'dsh-tint-spread' }, t('spread')),
          h('select', {
            id: 'dsh-tint-spread',
            value: settings.spread,
            onChange: (event) => setSettings(updateSetting('spread', event.currentTarget.value)),
            onBlur: saveSettings,
          }, spreads.map((mode) => h('option', { key: mode, value: mode }, t(mode)))),
        ),
        fields.map((field) => {
          const id = `dsh-tint-strength-${field}`
          return h('div', { key: field, className: 'dsh-tint-settings-row' },
            h('label', { htmlFor: id }, t(field)),
            h('output', { htmlFor: id }, `${settings[field]}%`),
            h('input', {
              id,
              type: 'range',
              min: 0,
              max: MAX_STRENGTH,
              step: 1,
              value: settings[field],
              onChange: (event) => setSettings(updateSetting(field, event.currentTarget.valueAsNumber)),
              onBlur: saveSettings,
            }),
          )
        }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const root = document.documentElement
        let settings = readSettings()
        let saveTimer = 0
        const saveSettings = () => {
          if (!saveTimer) return
          window.clearTimeout(saveTimer)
          saveTimer = 0
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
          } catch {
            // Storage can be disabled for a browser session.
          }
        }
        const updateSetting = (field, value) => {
          settings = { ...settings, [field]: value }
          if (field === 'spread') root.dataset.dshTintSpread = value
          else root.style.setProperty(variable(field), `${value}%`)
          window.clearTimeout(saveTimer)
          saveTimer = window.setTimeout(saveSettings, 180)
          return settings
        }

        ctx.effect(() => ctx.locale.register(NS, locales), 'surface-tint: dictionary')
        ctx.effect(() => {
          for (const stale of document.querySelectorAll('style[data-surface-tint]')) stale.remove()
          const style = document.createElement('style')
          style.setAttribute('data-surface-tint', '')
          style.textContent = CSS
          document.head.append(style)
          for (const field of fields) root.style.setProperty(variable(field), `${settings[field]}%`)
          root.dataset.dshTintSpread = settings.spread
          window.addEventListener('pagehide', saveSettings)
          return () => {
            saveSettings()
            window.removeEventListener('pagehide', saveSettings)
            for (const field of fields) root.style.removeProperty(variable(field))
            delete root.dataset.dshTintSpread
            style.remove()
          }
        }, 'surface-tint: styles')
        ctx.slots.inject('settings.general.item', () => ctx.slots.register({
          name: 'settings.general.item',
          id: NS,
          order: 55,
          locale: NS,
          inject: () => ({ getSettings: () => settings, updateSetting, saveSettings }),
        }, TintSettings))
      },
    }
  },
})
