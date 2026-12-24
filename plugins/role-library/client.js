window.__ModuleLoader__.load({
  id: '@local/role-library',
  factory(require) {
    const { createElement: h, useState, useEffect, useSyncExternalStore } = require('react')
    const PANEL = 'local-role-library'
    const labels = {
      title: ['角色库', 'Role Library'], roles: ['角色', 'Roles'], sets: ['技能集', 'Skill sets'],
      add: ['新建角色', 'New role'], newSet: ['添加目录', 'Add directory'], refresh: ['刷新技能', 'Refresh skills'],
      save: ['保存', 'Save'], cancel: ['取消', 'Cancel'], edit: ['编辑角色', 'Edit role'],
      name: ['名称', 'Name'], path: ['技能目录的绝对路径', 'Absolute path to skill directory'],
      hint: ['扫描目录下的 技能名/SKILL.md 和 .md 文件。仅勾选的技能会挂载到会话。', 'Scans skill-name/SKILL.md and flat .md files. Only selected skills are added to a session.'],
      rolePrompt: ['角色提示词', 'Role Prompt'],
      model: ['默认模型', 'Default model'], effort: ['推理强度', 'Reasoning effort'],
      followDefault: ['跟随 DSH 默认模型', 'Use DSH default'], autoEffort: ['跟随模型默认设置', 'Use model default'],
      modelHint: ['仅用于 spec_spawn 新建的会话。已有会话的模型保持不变。', 'Only used for new spec_spawn sessions. Existing sessions keep their model.'],
      partial: ['部分模型未能加载，请稍后重试。', 'Some models could not be loaded. Try again later.'],
      modelUnavailable: ['该模型或推理强度已不可用，请重新选择。', 'The model or reasoning effort is no longer available. Select another option.'],
      promptHint: ['分配角色后，提示词会自动加入会话上下文。可描述角色定位、关注重点、工作方式和协作偏好。',
        'Added to the session context when this role is assigned. Describe responsibilities, priorities, working style and collaboration preferences.'],
      skills: ['挂载技能', 'Skills'], remove: ['移除', 'Remove'],
      empty: ['新建角色，或在规格看板中注册推荐角色。', 'Create a role or register suggested roles from Spec Board.'],
      noSets: ['在「技能集」添加目录，或启用提供技能的插件。', 'Add a skill directory under Skill sets or enable a skill provider.'],
      missing: ['当前不可用', 'Unavailable'], none: ['未发现技能', 'No skills found'],
      disabled: ['已停用', 'Disabled'], enable: ['启用', 'Enable'], disable: ['停用', 'Disable'],
      confirm: ['确认移除', 'Confirm removal'], keepFiles: ['保留目录中的文件，关联技能将不可用。', 'Files remain on disk. Linked skills will be unavailable.'],
      removeRole: ['将解除手动分配。看板中的角色名称保留。', 'Manual assignments will be cleared. Board labels will remain.'],
      assign: ['分配角色…', 'Assign role…'], clear: ['无手动角色', 'No manual role'],
      manual: ['仅调整手动分配的角色。变更内的角色由规格看板管理。', 'Only changes manual assignments. Manage change roles in Spec Board.'],
      loading: ['正在加载…', 'Loading…'], error: ['操作失败，请检查配置并刷新。', 'Request failed. Check the settings and refresh.'],
      directory: ['请填写可访问的本机目录绝对路径。', 'Enter an accessible absolute directory path.'],
      duplicate: ['名称或目录重复，请检查同名技能。', 'Duplicate name or directory. Check selected skills.'],
      conflict: ['其他窗口已更新配置，请取消编辑并刷新。', 'Settings changed. Cancel and refresh before editing.'],
      search: ['搜索技能', 'Search skills'], used: ['关联角色', 'Used by'], unavailable: ['来源不可用', 'Source unavailable'],
    }
    const dict = i => Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[i]]))
    const routeId = selection => selection ? JSON.stringify([selection.provider, selection.model]) : ''
    const modelLabel = item => [item.provider, item.model, item.reasoning_effort].filter(Boolean).join(' · ')
    function Icon({ size = 21 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', 'aria-hidden': true },
      h('circle', { cx: 9, cy: 8, r: 3.5 }), h('path', { d: 'M2 20a7 7 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14q4 1 4 6' }))
    }
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(PANEL, { zh: dict(0), en: dict(1) }))
      const t = ctx.locale.bind(PANEL)
      const listeners = new Set()
      let target = null
      function select(value) {
        target = value
        for (const update of listeners) update()
      }
      const subscribe = cb => { listeners.add(cb); return () => listeners.delete(cb) }
      async function request(body, signal) {
        const response = await fetch('/api/local-role-library/settings', {
          method: body ? 'POST' : 'GET', cache: 'no-store', signal,
          headers: { 'x-role-library': '1', 'Content-Type': 'application/json' },
          body: body && JSON.stringify(body),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        return result
      }
      const button = (key, onClick, props = {}) => h('button', { type: 'button', onClick, ...props }, t(key))
      function Library() {
        const session = useSyncExternalStore(subscribe, () => target)
        const [data, setData] = useState(null)
        const [tab, setTab] = useState('roles')
        const [draft, setDraft] = useState(null)
        const [query, setQuery] = useState('')
        const [busy, setBusy] = useState(false)
        const [error, setError] = useState('')
        const [menu, setMenu] = useState(null)
        function open(value) { setDraft(value); setQuery(''); setError('') }
        async function send(body) {
          if (busy) return
          setBusy(true)
          setError('')
          try {
            const result = await request(body && { ...body, revision: data?.revision })
            setData(result)
            if (body?.action === 'assign') select(null)
            open(null)
          } catch (e) { setError(Object.hasOwn(labels, e.message) ? e.message : 'error') }
          finally { setBusy(false) }
        }
        useEffect(() => { send() }, [])
        useEffect(() => { if (session) { open(null); setTab('roles') } }, [session])
        const patch = delta => setDraft({ ...draft, ...delta })
        const action = draft?.action
        useEffect(() => {
          if (action !== 'saveRole') return
          const controller = new AbortController()
          setMenu(null)
          request({ action: 'models' }, controller.signal)
            .then(result => { if (!controller.signal.aborted) setMenu(result) })
            .catch(() => { if (!controller.signal.aborted) setMenu({ models: [], partial: true }) })
          return () => controller.abort()
        }, [action])
        const removing = action === 'removeRole' || action === 'removeDirectory'
        const field = (label, props) => h('label', null, t(label), h('input', { ...props, required: true }))
        const updateRole = delta => patch({ role: { ...draft.role, ...delta } })
        function modelFields(selection) {
          const models = menu?.models ?? []
          const current = models.find(item => routeId(item) === routeId(selection))
          const efforts = current?.efforts ?? []
          const effort = selection?.reasoning_effort || ''
          const unknownEffort = effort && !efforts.some(item => item.id === effort)
          return h('div', null,
            h('div', { className: 'rl-model' },
              h('label', null, t('model'), h('select', {
                value: routeId(selection), disabled: !menu, title: selection && modelLabel(selection),
                onChange: e => {
                  const item = models.find(entry => routeId(entry) === e.target.value)
                  updateRole({ default_model: item && { provider: item.provider, model: item.model } })
                },
              }, h('option', { value: '' }, t(menu ? 'followDefault' : 'loading')),
              selection && !current && h('option', { value: routeId(selection) }, modelLabel(selection)),
              models.map(item => h('option', { key: routeId(item), value: routeId(item), title: modelLabel(item) },
                item.providerName + ' · ' + item.name)))),
              h('label', null, t('effort'), h('select', {
                value: effort, disabled: !current || !efforts.length && !effort,
                onChange: e => updateRole({ default_model: { ...selection, reasoning_effort: e.target.value || undefined } }),
              }, h('option', { value: '' }, t('autoEffort')),
              unknownEffort && h('option', { value: effort }, effort),
              efforts.map(item => h('option', { key: item.id, value: item.id }, item.name))))),
            h('small', null, t('modelHint')),
            menu?.partial && h('small', { role: 'status' }, t('partial')),
            menu && selection && (!current || unknownEffort) && h('small', { role: 'status' }, t('modelUnavailable')))
        }
        function skillList() {
          const groups = data.collections.map(set => ({ ...set, skills: [...set.skills] }))
          for (const ref of draft.role.skills) {
            let group = groups.find(item => item.id === ref.source)
            if (!group) {
              group = { id: ref.source, label: t('unavailable'), skills: [] }
              groups.push(group)
            }
            if (!group.skills.some(item => item.name === ref.name)) {
              group.skills.push({ name: ref.name, description: t('missing') })
            }
          }
          return groups.length ? groups.map(set => {
            const skills = set.skills.filter(s => (s.name + ' ' + s.description).toLowerCase().includes(query.trim().toLowerCase()))
            if (!skills.length) return null
            return h('section', { key: set.id }, h('h4', null, set.label), skills.map(skill => {
              const selected = draft.role.skills.find(s => s.name === skill.name)
              return h('label', { key: skill.name, className: 'rl-check' },
                h('input', { type: 'checkbox', checked: selected?.source === set.id,
                  disabled: !!selected && selected.source !== set.id,
                  onChange: e => updateRole({ skills: e.target.checked
                    ? [...draft.role.skills, { name: skill.name, source: set.id }]
                    : draft.role.skills.filter(s => s.name !== skill.name) }) }),
                h('span', null, skill.name, h('small', null, skill.description)))
            }))
          }) : h('p', null, t('noSets'))
        }
        function editor() {
          const role = draft.role
          return h('form', { onSubmit: e => { e.preventDefault(); send(draft) } },
            h('header', null, h('h3', null, removing ? draft.id : t(role ? draft.edit ? 'edit' : 'add' : 'newSet')),
              button('cancel', () => open(null)),
              button(removing ? 'confirm' : 'save', undefined, { type: 'submit', className: 'rl-primary' })),
            removing ? h('p', null, t(action === 'removeRole' ? 'removeRole' : 'keepFiles')) :
              role ? h('div', null,
                field('name', { maxLength: 48, value: role.name, disabled: draft.edit, onChange: e => updateRole({ name: e.target.value }) }),
                h('label', null, t('rolePrompt'), h('textarea', { rows: 3, value: role.role_prompt, maxLength: 1000,
                  'aria-describedby': 'rl-prompt-hint',
                  onChange: e => updateRole({ role_prompt: e.target.value }) })),
                h('small', { id: 'rl-prompt-hint' }, t('promptHint')),
                modelFields(role.default_model),
                h('header', null, h('h3', null, t('skills') + ' · ' + role.skills.length),
                  h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), value: query, onChange: e => setQuery(e.target.value) })),
                skillList()) :
              h('div', null, field('name', { value: draft.label, maxLength: 100, onChange: e => patch({ label: e.target.value }) }),
                field('path', { value: draft.path, onChange: e => patch({ path: e.target.value }) }), h('p', null, t('hint'))))
        }
        function cards() {
          if (tab === 'roles') return data.roles.length ? data.roles.map(role =>
            h('article', { key: role.name }, h('header', null, h('h3', null, role.name),
              button('edit', () => open({ action: 'saveRole', role, edit: true })),
              button('remove', () => open({ action: 'removeRole', id: role.name }))),
            h('p', null, role.role_prompt),
            role.default_model && h('small', null, t('model') + ' · ' + modelLabel(role.default_model)),
            role.skills.map(s => h('span', { key: s.name, className: 'rl-tag' }, s.name,
              data.collections.some(c => c.id === s.source && c.skills.some(item => item.name === s.name))
                ? '' : ' · ' + t('missing'))))) : h('p', null, t('empty'))
          return data.collections.length ? data.collections.map(set =>
            h('article', { key: set.id },
              h('header', null, h('h3', null, set.label + ' · ' + set.skills.length),
                set.path && button(set.enabled ? 'disable' : 'enable', () => send({ action: 'toggleDirectory', id: set.id })),
                set.path && button('remove', () => open({ action: 'removeDirectory', id: set.id }))),
              h('small', null, set.path),
              set.skills.length ? h('details', null, h('summary', null, t('skills')), set.skills.map(s => {
                const users = data.roles.filter(role => role.skills.some(ref => ref.source === set.id && ref.name === s.name))
                return h('section', { key: s.name }, s.name, h('small', null, s.description),
                  users.length > 0 && h('small', null, t('used') + ' · ' + users.map(role => role.name).join(', ')))
              })) : h('p', null, t(!set.enabled ? 'disabled' : set.unavailable ? 'missing' : 'none')))) :
            h('p', null, t('noSets'))
        }
        const current = data?.manual.find(entry => entry.id === session?.sessionId)?.role || ''
        return h('section', { className: 'rl-root' }, h('fieldset', { disabled: busy },
          h('header', null, h('h2', null, t('title')),
            !draft && button('refresh', () => send({ action: 'refresh' })),
            data && !draft && (tab === 'roles'
              ? button('add', () => open({ action: 'saveRole', role: { name: '', role_prompt: '', skills: [] } }), { className: 'rl-primary' })
              : button('newSet', () => open({ action: 'addDirectory', label: '', path: '' }), { className: 'rl-primary' }))),
          busy && h('p', { role: 'status' }, t('loading')),
          error && h('p', { role: 'alert' }, t(error)),
          data && (draft ? editor() : h('div', null,
            session && h('article', null, h('header', null, h('h3', null, session.displayTitle || session.sessionId),
              button('cancel', () => select(null))), h('p', null, t('manual')),
              ['', ...data.roles.map(role => role.name)].map(name => h('button', { type: 'button', key: name,
                'aria-pressed': current === name, onClick: () => send({ action: 'assign', id: session.sessionId, role: name }) },
              name || t('clear')))),
            h('nav', null, ['roles', 'sets'].map(key => button(key, () => setTab(key), { key, 'aria-pressed': tab === key }))),
            cards()))))
      }
      const slot = (options, component) => ctx.slots.inject(options.name, () => ctx.slots.register(options, component))
      slot({ name: 'main', key: PANEL, locale: PANEL }, Library)
      slot({ name: 'sidebar.panellist', id: PANEL, order: 31, locale: PANEL, label: () => t('title') }, Icon)
      const key = 'roleLibrary.assign'
      slot({ name: 'contextMenu.icon', key }, () => h(Icon, { size: 14 }))
      ctx.effect(() => ctx.contextMenus.register({
        id: key, target: 'session', order: 591, observe: () => [ctx.locale, ctx.workspaces.list],
        resolve({ sessionId, displayTitle }) {
          if (ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)) return []
          return [{ id: 'assign', label: t('assign'), icon: { key },
            run() { select({ sessionId, displayTitle }); ctx.layout.selectPanel(PANEL) } }]
        },
      }))
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = CSS
        document.head.appendChild(style)
        return () => style.remove()
      })
    }

    const CSS = `
.rl-root {
  --line: var(--dsw-alias-border-l4); --hover: var(--dsw-alias-interactive-bg-hover);
  --accent: var(--dsw-alias-state-business-primary);
  font: 13px/1.55 var(--dsw-font-family, system-ui, sans-serif); color: var(--dsw-alias-label-primary);
  flex: 1; width: 100%; height: 100%; min-height: 0; overflow: auto; padding: 22px;
}
.rl-root, .rl-root * { box-sizing: border-box; min-width: 0; overflow-wrap: anywhere; }
.rl-root fieldset { border: 0; max-width: 900px; margin: 0 auto; padding: 0; }
.rl-root :is(header, nav) { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0 0 12px; }
.rl-root :is(h2, h3, h4) { font-weight: 600; margin: 0 auto 0 0; }
.rl-root h2 { font-size: 19px; } .rl-root h3 { font-size: 15px; }
.rl-root :is(button, input:where(:not([type=checkbox])), textarea, select) { font: inherit; color: inherit; border: 1px solid var(--line); background: transparent; border-radius: 8px; padding: 7px 11px; }
.rl-root .rl-model { display: flex; flex-wrap: wrap; gap: 8px 14px; margin-top: 14px; }
.rl-root .rl-model label { flex: 1 1 165px; margin: 0; }
.rl-root .rl-model label:first-child { flex: 2 1 235px; }
.rl-root .rl-model select { display: block; width: 100%; margin-top: 4px; text-overflow: ellipsis; }
.rl-root .rl-model select:disabled { opacity: .65; }
.rl-root .rl-model option { background: var(--dsw-alias-bg-layer-2, Canvas); color: var(--dsw-alias-label-primary); }
.rl-root :is(button, summary, .rl-check) { cursor: pointer; }
.rl-root :is(button, .rl-check):hover, .rl-root [aria-pressed=true], .rl-root .rl-tag { background: var(--hover); }
.rl-root button.rl-primary { background: var(--dsw-alias-button-primary-fill, var(--accent)); color: var(--dsw-alias-label-primary-foreground); }
.rl-root :focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.rl-root :is(article, form) { padding: 16px; border-radius: 12px; border: 1px solid var(--line); margin: 12px 0; }
.rl-root small, .rl-root p { display: block; font-size: 13px; color: var(--dsw-alias-label-secondary); margin: 6px 0; }
.rl-root :is(section, label, details) { display: block; margin: 12px 0; }
.rl-root label > :is(input:not([type=checkbox]), textarea) { width: 100%; display: block; margin-top: 4px; }
.rl-root label.rl-check { display: flex; gap: 10px; align-items: flex-start; border-radius: 8px; padding: 8px; margin: 0; }
.rl-root .rl-check > input[type=checkbox] {
  appearance: auto; flex: none; width: 18px; height: 18px; margin: 1px 0 0; padding: 0;
  accent-color: var(--accent); cursor: inherit; outline-offset: 2px;
}
.rl-root .rl-check > span { flex: 1; }
.rl-root .rl-tag { display: inline-block; padding: 3px 8px; margin: 4px 6px 0 0; border-radius: 6px; font-size: 12px; }
.rl-root [role=alert] { color: var(--dsw-alias-state-error-primary); }
`
    return { inject: ['locale', 'slots', 'layout', 'workspaces', 'contextMenus'], apply }
  },
})
