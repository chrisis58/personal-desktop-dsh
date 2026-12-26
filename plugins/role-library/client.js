window.__ModuleLoader__.load({
  id: '@local/role-library',
  factory(require) {
    const { createElement: h, useId, useState, useEffect, useLayoutEffect, useRef, useSyncExternalStore } = require('react')
    const { SegmentedTabs } = require('@deepseek-ai/dsh-client-ui-primitives/client')
    const PANEL = 'local-role-library'
    const labels = {
      title: ['角色库', 'Role Library'], roles: ['角色', 'Roles'], sets: ['技能集', 'Skill sets'],
      intro: ['管理角色提示词、默认模型和按需挂载的技能。', 'Manage role prompts, model defaults and optional skills.'],
      findRole: ['搜索角色或技能', 'Search roles or skills'], findSet: ['搜索技能集或目录', 'Search skill sets or directories'],
      noResults: ['没有匹配的结果', 'No matching results'], selected: ['只看已选', 'Selected only'],
      provided: ['插件提供', 'Plugin source'], show: ['展开说明', 'Show description'], hide: ['收起说明', 'Collapse description'],
      noPrompt: ['未设置角色提示词', 'No role prompt'], noSkills: ['未挂载技能', 'No skills assigned'],
      details: ['技能详情', 'Skill details'], temporary: ['临时目录，重新生成后路径可能变化', 'Temporary folder. Its path may change on regeneration.'],
      noPath: ['未提供本地路径', 'No local path provided'], separate: ['各技能的文件路径见下方详情', 'See individual file paths below'],
      copyPath: ['复制路径', 'Copy path'], copied: ['已复制', 'Copied'], copyFailed: ['请选中路径手动复制', 'Select the path to copy it manually'],
      add: ['新建角色', 'New role'], newSet: ['添加目录', 'Add directory'], refresh: ['刷新技能', 'Refresh skills'],
      save: ['保存', 'Save'], cancel: ['取消', 'Cancel'], edit: ['编辑角色', 'Edit role'],
      name: ['名称', 'Name'], path: ['技能目录', 'Skill directory'],
      browse: ['选择文件夹', 'Choose folder'], pastePath: ['选择文件夹或粘贴绝对路径', 'Choose a folder or paste its absolute path'],
      manualPath: ['粘贴目录的绝对路径', 'Paste the absolute directory path'],
      pickFailed: ['无法打开目录选择器，请重试或粘贴绝对路径。', 'Could not open the folder picker. Retry or paste an absolute path.'],
      hint: ['扫描目录下的 技能名/SKILL.md 和 .md 文件。仅勾选的技能会挂载到会话。', 'Scans skill-name/SKILL.md and flat .md files. Only selected skills are added to a session.'],
      rolePrompt: ['角色提示词', 'Role Prompt'],
      model: ['默认模型', 'Default model'], effort: ['推理强度', 'Reasoning effort'],
      followDefault: ['由调用方决定', 'Use caller default'], autoEffort: ['跟随模型默认设置', 'Use model default'],
      modelHint: ['用于 Spec Swarm 新建的子代理。已有会话的模型保持不变。', 'Used for new Spec Swarm workers. Existing sessions keep their model.'],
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
      directory: ['请选择可访问的文件夹，或检查填写的绝对路径。', 'Choose an accessible folder or check the absolute path.'],
      duplicate: ['名称或目录重复，请检查同名技能。', 'Duplicate name or directory. Check selected skills.'],
      conflict: ['其他窗口已更新配置，请取消编辑并刷新。', 'Settings changed. Cancel and refresh before editing.'],
      search: ['搜索技能', 'Search skills'], used: ['关联角色', 'Used by'], unavailable: ['来源不可用', 'Source unavailable'],
    }
    const dict = i => Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[i]]))
    const routeId = selection => selection ? JSON.stringify([selection.provider, selection.model]) : ''
    const modelLabel = item => [item.provider, item.model, item.reasoning_effort].filter(Boolean).join(' · ')
    const folderName = path => (path.split(/[\\/]/).filter(Boolean).at(-1) || path).slice(0, 100)
    const paths = {
      plus: 'M12 5v14M5 12h14', search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
      refresh: 'M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6m-5 4a8 8 0 0 0 14 3l3-3m0 6v-6h-6',
      trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
      layers: 'm3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
      folder: 'M3 7V5a1 1 0 0 1 1-1h5l3 3h8a1 1 0 0 1 1 1v11H3zM3 10h18',
      copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
      planner: 'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6m-6 4h4',
      developer: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
      reviewer: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5M7.5 10.5l2 2 4-4',
      tester: 'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
      designer: 'm4 15 12-12 5 5L9 20l-6 1zM13 6l5 5M4 15l5 5',
      architect: 'M8 3h8v6H8zM2 15h8v6H2zM14 15h8v6h-8zM12 9v3m-6 3v-3h12v3',
    }
    function glyph(name, size = 16) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: paths[name] }))
    }
    const roleIcons = new Set(['planner', 'developer', 'reviewer', 'tester', 'designer', 'architect'])
    function tile(key) {
      return h('span', { className: 'rl-tile', 'data-kind': key },
        Object.hasOwn(paths, key) ? glyph(key, 24) : h(Icon, { size: 24 }))
    }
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
      const button = (key, onClick, { icon, ...props } = {}) =>
        h('button', { type: 'button', onClick, ...props }, icon && glyph(icon), t(key))

      function Description({ text }) {
        const [expanded, setExpanded] = useState(false)
        const [clipped, setClipped] = useState(false)
        const ref = useRef(null)
        useLayoutEffect(() => {
          if (expanded) return
          const node = ref.current
          const measure = () => setClipped(node.scrollHeight > node.clientHeight + 1)
          measure()
          const observer = new ResizeObserver(measure)
          observer.observe(node)
          return () => observer.disconnect()
        }, [text, expanded])
        return h('div', { className: 'rl-description' },
          h('small', { ref, className: expanded ? '' : 'rl-clamp' }, text),
          (expanded || clipped) && button(expanded ? 'hide' : 'show', () => setExpanded(!expanded),
            { className: 'rl-link', 'aria-expanded': expanded }))
      }
      // DSH registers this slot together with the adaptive directory.browser
      // factory, including when the desktop grants or withdraws picker access.
      const pickerSlot = 'workspace.picker.directoryFlow'
      const subscribePicker = notify => ctx.slots.subscribe(pickerSlot, notify)
      const hasPicker = () => ctx.slots.entries(pickerSlot).length > 0
      function Library({ renderFactorySlot }) {
        const session = useSyncExternalStore(subscribe, () => target)
        const canPick = useSyncExternalStore(subscribePicker, hasPicker) && !!renderFactorySlot
        const [picking, setPicking] = useState(false)
        useEffect(() => { if (!canPick) setPicking(false) }, [canPick])
        const [data, setData] = useState(null)
        const [tab, setTab] = useState('roles')
        const tabsId = useId()
        const tabId = tabsId + '-' + tab
        const [draft, setDraft] = useState(null)
        const [query, setQuery] = useState('')
        const [filter, setFilter] = useState('')
        const [selectedOnly, setSelectedOnly] = useState(false)
        const requestId = useRef(0)
        const [pending, setPending] = useState('load')
        const refreshing = pending === 'refresh'
        const saving = pending === 'save'
        const [error, setError] = useState('')
        const [menu, setMenu] = useState(null)
        const [copy, setCopy] = useState(null)
        useEffect(() => {
          if (!copy) return
          const timer = setTimeout(() => setCopy(null), 2200)
          return () => clearTimeout(timer)
        }, [copy])
        function open(value) { setPicking(false); setDraft(value); setQuery(''); setSelectedOnly(false); setError('') }
        async function send(body) {
          const refresh = body?.action === 'refresh'
          if (saving || (refresh && pending)) return
          // A save may supersede a background refresh while the list stays interactive.
          const id = ++requestId.current
          setPending(!body ? 'load' : refresh ? 'refresh' : 'save')
          setError('')
          try {
            const result = await request(body && { ...body, revision: data?.revision })
            if (requestId.current !== id) return
            setData(result)
            if (!body || refresh) return
            if (body?.action === 'assign') select(null)
            if (body?.action === 'addDirectory' || body?.action === 'saveRole' && !body.edit) setFilter('')
            open(null)
          } catch (e) {
            if (requestId.current === id) setError(Object.hasOwn(labels, e.message) ? e.message : 'error')
          } finally {
            if (requestId.current === id) setPending(null)
          }
        }
        useEffect(() => { send() }, [])
        useEffect(() => { if (session) { open(null); setTab('roles'); setFilter('') } }, [session])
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
        const search = (label, value, change) => h('div', { className: 'rl-search' }, glyph('search'),
          h('input', { type: 'search', 'aria-label': t(label), placeholder: t(label), value, onChange: e => change(e.target.value),
            onKeyDown: e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault() } }))
        const remove = (action, id, label) => h('button', { type: 'button', className: 'rl-icon rl-remove',
          title: t('remove'), 'aria-label': t('remove') + ' ' + label, onClick: () => open({ action, id, label }) }, glyph('trash'))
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
          const selected = new Map(draft.role.skills.map(ref => [ref.name, ref.source]))
          const needle = query.trim().toLowerCase()
          const sections = []
          for (const set of groups) {
            const checked = skill => selected.get(skill.name) === set.id
            const skills = set.skills.filter(s => (!selectedOnly || checked(s)) &&
              [s.name, s.description, set.label].join(' ').toLowerCase().includes(needle))
            if (!skills.length) continue
            sections.push(h('section', { key: set.id, className: 'rl-group' },
              h('h4', null, set.label, h('small', null, set.skills.filter(checked).length + ' / ' + set.skills.length)),
              skills.map(skill => h('div', { key: skill.name, className: 'rl-skill' },
                h('label', { className: 'rl-check' },
                  h('input', { type: 'checkbox', checked: checked(skill),
                    disabled: selected.has(skill.name) && !checked(skill),
                    onChange: e => updateRole({ skills: e.target.checked
                      ? [...draft.role.skills, { name: skill.name, source: set.id }]
                      : draft.role.skills.filter(s => s.name !== skill.name) }) }),
                  h('span', null, skill.name)),
                skill.description && h(Description, { text: skill.description })))))
          }
          return sections.length ? sections : h('p', { className: 'rl-empty' },
            t(!groups.length ? 'noSets' : needle || selectedOnly ? 'noResults' : 'none'))
        }
        function editor() {
          const role = draft.role
          const heading = removing ? draft.label : t(role ? draft.edit ? 'edit' : 'add' : 'newSet')
          return h('form', { onSubmit: e => { e.preventDefault(); send(draft) } },
            h('header', { className: 'rl-edit-head' },
              h('h2', null, h('span', null, t('title'), ' / '), heading),
              h('div', { className: 'rl-actions' }, button('cancel', () => open(null)),
                button(removing ? 'confirm' : 'save', undefined, { type: 'submit', className: removing ? 'rl-danger' : 'rl-primary' })),
              status),
            removing ? h('p', null, t(action === 'removeRole' ? 'removeRole' : 'keepFiles')) :
              role ? h('div', { className: 'rl-fields' },
                field('name', { maxLength: 48, value: role.name, disabled: draft.edit, onChange: e => updateRole({ name: e.target.value }) }),
                h('div', null,
                  h('label', null, t('rolePrompt'), h('textarea', { rows: 3, value: role.role_prompt, maxLength: 1000,
                    'aria-describedby': 'rl-prompt-hint', onChange: e => updateRole({ role_prompt: e.target.value }) })),
                  h('small', { id: 'rl-prompt-hint' }, t('promptHint'))),
                modelFields(role.default_model),
                h('div', { className: 'rl-picker' },
                  h('header', null, h('h3', null, t('skills'), h('small', null, role.skills.length)),
                    button('selected', () => setSelectedOnly(!selectedOnly), { 'aria-pressed': selectedOnly }),
                    search('search', query, setQuery)),
                  skillList())) :
              h('div', { className: 'rl-fields' },
                h('div', { className: 'rl-folder' },
                  field('path', { value: draft.path, title: draft.path, placeholder: t(canPick ? 'pastePath' : 'manualPath'),
                    onChange: e => patch({ path: e.target.value }) }),
                  canPick && button('browse', () => { setError(''); setPicking(true) }, { icon: 'folder' })),
                field('name', { value: draft.label, maxLength: 100, onChange: e => patch({ label: e.target.value }) }),
                h('p', null, t('hint'))))
        }
        function roleRow(role) {
          const model = role.default_model
          const skills = role.skills.map(ref => {
            const found = data.collections.some(c => c.id === ref.source && c.skills.some(item => item.name === ref.name))
            return found ? ref.name : ref.name + ' (' + t('missing') + ')'
          })
          const edit = () => open({ action: 'saveRole', role, edit: true })
          return h('article', { key: role.name, className: 'rl-row rl-role' },
            tile(roleIcons.has(role.name.toLowerCase()) ? role.name.toLowerCase() : 'custom'),
            h('div', { className: 'rl-main' },
              h('div', { className: 'rl-title' },
                h('h3', { title: role.name }, role.name),
                model && h('small', null, modelLabel(model))),
              h('p', { title: role.role_prompt }, role.role_prompt || t('noPrompt')),
              h('div', { className: 'rl-meta' }, glyph('layers', 14),
                h('small', { title: skills.join('\n') }, skills.join(' · ') || t('noSkills')))),
            h('button', { type: 'button', className: 'rl-icon rl-open', onClick: edit,
              'aria-label': t('edit') + ' ' + role.name,
              title: [role.name, role.role_prompt, model && modelLabel(model), ...skills].filter(Boolean).join('\n') }, glyph('designer')),
            remove('removeRole', role.name, role.name))
        }
        function pathLine(path, name) {
          const feedback = copy?.path === path && t(copy.message)
          return h('div', { className: 'rl-path' }, h('code', { title: path }, path),
            button('copyPath', async () => {
              try {
                await navigator.clipboard.writeText(path)
                setCopy({ path, message: 'copied' })
              } catch { setCopy({ path, message: 'copyFailed' }) }
            }, { className: 'rl-link', icon: 'copy', 'aria-label': t('copyPath') + ' · ' + name }),
            h('span', { 'aria-live': 'polite' }, feedback))
        }
        function setRow(set) {
          const count = set.skills.length
          const root = set.rootPath || set.path
          return h('article', { key: set.id, className: 'rl-source' },
            h('div', { className: 'rl-row' }, tile(set.path ? 'folder' : 'layers'),
              h('div', { className: 'rl-main' },
                h('div', { className: 'rl-title' }, h('h3', { title: set.label }, set.label),
                  !count && h('small', null, t(set.enabled === false ? 'disabled' : set.unavailable ? 'missing' : 'none'))),
                !set.path && h('p', { title: set.id }, t('provided') + ' · ' + set.id),
                root ? pathLine(root, set.label) : h('small', null, t(set.skills.some(s => s.path) ? 'separate' : 'noPath')),
                set.temporary && h('small', null, t('temporary'))),
              set.path && button(set.enabled ? 'disable' : 'enable', () => send({ action: 'toggleDirectory', id: set.id })),
              set.path && remove('removeDirectory', set.id, set.label)),
            count > 0 && h('details', null, h('summary', null, t('details') + ' · ' + count), set.skills.map(s => {
              const users = data.roles.filter(role => role.skills.some(ref => ref.source === set.id && ref.name === s.name))
              return h('section', { key: s.name }, h('h4', null, s.name),
                s.description && h(Description, { text: s.description }),
                s.path ? pathLine(s.path, s.name) : h('small', null, t('noPath')),
                users.length > 0 && h('small', { className: 'rl-used' }, t('used') + ' · ' + users.map(role => role.name).join(', ')))
            })))
        }
        function cards() {
          const needle = filter.toLowerCase().trim()
          const roles = tab === 'roles'
          const all = roles ? data.roles : data.collections
          const matches = all.filter(item => [item.name, item.label, item.rootPath || item.path, ...item.skills.flatMap(s => [s.name, s.path])]
            .join(' ').toLowerCase().includes(needle))
          return matches.length ? matches.map(roles ? roleRow : setRow) :
            h('p', { className: 'rl-empty' }, t(needle ? 'noResults' : roles ? 'empty' : 'noSets'))
        }
        const current = data?.manual.find(entry => entry.id === session?.sessionId)?.role || ''
        const status = pending && !refreshing ? h('p', { role: 'status', className: 'rl-loading' }, t('loading')) :
          error && h('p', { role: 'alert' }, t(error))
        const choosing = action === 'addDirectory' && picking && canPick
        return h('section', { className: 'rl-root', key: action || 'list' }, h('fieldset', { disabled: saving || choosing },
          draft ? editor() : h('div', null,
            h('header', { className: 'rl-head' },
              h('div', null, h('h2', null, t('title')), h('p', null, t('intro'))),
              h('div', { className: 'rl-actions' },
                h('button', { type: 'button', className: 'rl-icon', 'aria-label': t('refresh'), title: t('refresh'),
                  'aria-busy': refreshing, 'aria-disabled': !!pending,
                  onClick: () => send({ action: 'refresh' }) }, glyph('refresh', 18)),
                tab === 'roles'
                  ? button('add', () => open({ action: 'saveRole', role: { name: '', role_prompt: '', skills: [] } }), { className: 'rl-primary', icon: 'plus', disabled: !data })
                  : button('newSet', () => open({ action: 'addDirectory', label: '', path: '' }), { className: 'rl-primary', icon: 'plus', disabled: !data }))),
            data && session && h('article', { className: 'rl-assignment' },
              h('header', null, h('h3', null, session.displayTitle || session.sessionId), button('cancel', () => select(null))),
              h('p', null, t('manual')),
              h('div', { className: 'rl-options' }, ['', ...data.roles.map(role => role.name)].map(name =>
                h('button', { type: 'button', key: name, 'aria-pressed': current === name,
                  onClick: () => send({ action: 'assign', id: session.sessionId, role: name }) }, name || t('clear'))))),
            h('div', { className: 'rl-toolbar' },
              h(SegmentedTabs, {
                size: 'sm', className: 'rl-tabs', label: t('title'), value: tab,
                onChange: value => { if (value !== tab) { setTab(value); setFilter('') } },
                items: ['roles', 'sets'].map(value => {
                  const id = tabsId + '-' + value
                  return { value, label: t(value), id, panelId: id + '-panel' }
                }),
              }),
              search(tab === 'roles' ? 'findRole' : 'findSet', filter, setFilter)),
            h('div', { className: 'rl-list', key: tab, role: 'tabpanel', 'aria-busy': !!pending,
              id: tabId + '-panel', 'aria-labelledby': tabId }, status, data && cards()))),
          choosing && renderFactorySlot('directory.browser', {
            open: true, busy: false,
            onCancel: () => setPicking(false),
            onError: () => { setPicking(false); setError('pickFailed') },
            onPicked: path => {
              setPicking(false)
              const autoName = !draft.label.trim() || draft.label === folderName(draft.path)
              patch({ path, label: autoName ? folderName(path) : draft.label })
            },
          }))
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
  --rl-line: var(--dsw-alias-border-l3, #80808036);
  --rl-hover: var(--dsw-alias-interactive-bg-hover, #80808016);
  --rl-accent: var(--dsw-alias-state-business-primary, #4777da);
  --rl-muted: var(--dsw-alias-label-secondary, GrayText);
  --rl-subtle: var(--dsw-alias-label-tertiary, GrayText);
  --rl-danger: var(--dsw-alias-state-error-primary, #dc3642);
  --rl-surface: var(--dsw-alias-bg-base, Canvas);
  --rl-inset: clamp(20px, 4vw, 48px);
  container: role-library / inline-size;
  flex: 1; width: 100%; height: 100%; min-height: 0; overflow: auto;
  padding-inline: var(--rl-inset); scroll-padding-top: 90px;
  color: var(--dsw-alias-label-primary, CanvasText);
  font: 13px/20px var(--dsw-font-family, system-ui, sans-serif);
}
.rl-root, .rl-root * { box-sizing: border-box; min-width: 0; overflow-wrap: anywhere; }
.rl-root fieldset { border: 0; width: 100%; max-width: 960px; margin: 0 auto; padding: 0 0 48px; }
.rl-root :is(h2, h3, h4, p, form) { margin: 0; }
.rl-root :is(h2, h3, h4) { font-weight: 500; }
.rl-root h2 { font-size: 20px; line-height: 28px; }
.rl-root h3 { font-size: 14px; line-height: 20px; }
.rl-root h4 { font-size: 13px; line-height: 20px; }
.rl-root p { color: var(--rl-muted); }
.rl-root small { display: block; font-size: 12px; line-height: 18px; font-weight: 400; color: var(--rl-subtle); }
.rl-root svg { flex: none; }
.rl-root :is(header, .rl-toolbar, .rl-actions, .rl-options, .rl-title, .rl-meta) {
  display: flex; align-items: center; gap: 8px;
}
.rl-root :is(header, .rl-toolbar, .rl-options) { flex-wrap: wrap; }
.rl-root :is(header, .rl-toolbar) > :first-child { margin-inline-end: auto; }
/* Let the Plugins page's SegmentedTabs own its buttons, hover and focus ring. */
.rl-root :is(button:where(:not([role=tab])), input:where(:not([type=checkbox])), textarea, select) {
  font: inherit; color: inherit; border: 1px solid var(--rl-line);
  background: transparent; border-radius: var(--dsw-radius-md, 8px); padding: 7px 10px;
}
.rl-root button:where(:not([role=tab])) {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 32px; padding: 5px 12px; font-weight: 500;
}
.rl-root :is(button, summary, select, .rl-check) { cursor: pointer; }
.rl-root :is(input, button, textarea, select):disabled:where(:not([role=tab])) { cursor: default; opacity: .64; }
.rl-root :focus-visible:where(:not([role=tab])) { outline: 2px solid var(--rl-accent); outline-offset: 2px; }
.rl-root button.rl-primary, .rl-root button.rl-danger {
  border-color: transparent; color: var(--dsw-alias-label-primary-foreground, var(--rl-surface));
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, CanvasText));
}
.rl-root button.rl-danger { background: var(--rl-danger); color: white; }
.rl-root button.rl-icon { width: 32px; flex: none; border: 0; padding: 0; color: var(--rl-muted); }
@keyframes rl-refresh { to { transform: rotate(360deg); } }
@keyframes rl-wait { from { visibility: hidden; } to { visibility: visible; } }
.rl-root .rl-loading { animation: rl-wait 150ms step-end; }
@media (prefers-reduced-motion: no-preference) {
  .rl-root .rl-icon[aria-busy=true] svg { animation: rl-refresh 900ms linear 150ms infinite; }
}
.rl-root .rl-head { padding: 28px 0 24px; gap: 16px; }
.rl-root .rl-head p { margin-top: 4px; }
.rl-root .rl-toolbar { margin-bottom: 22px; gap: 12px; }
.rl-root .rl-tabs { width: fit-content; min-width: min(240px, 100%); max-width: 100%; }
.rl-root button[aria-pressed=true] { background: var(--rl-hover); color: var(--dsw-alias-label-primary); }
.rl-root .rl-search { position: relative; flex: 0 1 270px; }
.rl-root .rl-search svg { position: absolute; top: 9px; left: 10px; color: var(--rl-subtle); pointer-events: none; }
.rl-root .rl-search input[type=search] { width: 100%; height: 34px; padding-left: 32px; }
.rl-root input::placeholder { color: var(--rl-subtle); }
.rl-root :is([role=alert], [role=status], .rl-assignment) { margin-bottom: 16px; }
.rl-root [role=alert] { color: var(--rl-danger); }
.rl-root .rl-assignment { border: 1px solid var(--rl-line); border-radius: 14px; padding: 12px 16px 16px; }
.rl-root .rl-options { margin-top: 12px; }
.rl-root .rl-empty { text-align: center; padding: 48px 0; color: var(--rl-subtle); }

/* Keep the icon, text and trailing actions aligned with the Plugins page. */
.rl-root .rl-list { display: flex; flex-direction: column; gap: 2px; }
.rl-root .rl-row {
  position: relative; display: flex; gap: 14px; align-items: center;
  margin-inline: -8px; padding: 8px; border-radius: var(--dsw-radius-xl, 14px);
}
.rl-root .rl-tile {
  --ink: var(--rl-accent);
  display: grid; place-items: center; width: 48px; height: 48px; flex: none;
  border-radius: var(--dsw-radius-lg, 12px);
  color: color-mix(in srgb, var(--ink) 80%, var(--dsw-alias-label-primary));
  border: .5px solid color-mix(in srgb, var(--ink) 18%, transparent);
  background: color-mix(in srgb, var(--ink) 10%, transparent);
}
.rl-root .rl-tile:is([data-kind=planner], [data-kind=layers]) { --ink: #9862e8; }
.rl-root .rl-tile[data-kind=reviewer] { --ink: #18a283; }
.rl-root .rl-tile:is([data-kind=tester], [data-kind=folder]) { --ink: #dc8c29; }
.rl-root .rl-tile[data-kind=designer] { --ink: #db619d; }
.rl-root .rl-tile[data-kind=architect] { --ink: #3a9cbf; }
.rl-root .rl-main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; flex: 1; }
.rl-root .rl-main :is(h3, p, small) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rl-root .rl-main h3 { flex-shrink: 0; max-width: 100%; }
.rl-root .rl-main p { line-height: 18px; }
.rl-root .rl-meta { gap: 5px; color: var(--rl-subtle); }
.rl-root .rl-open::after { content: ''; position: absolute; inset: 0; border-radius: var(--dsw-radius-xl, 14px); }
.rl-root .rl-remove { position: relative; margin-left: -8px; }
.rl-root details { padding: 0 0 12px 62px; }
.rl-root summary { color: var(--rl-accent); width: fit-content; font-size: 13px; line-height: 26px; }
.rl-root .rl-path { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; font-size: 12px; color: var(--rl-muted); }
.rl-root .rl-path code {
  font-family: var(--ds-font-family-code, monospace); font-size: 12px; line-height: 18px;
  white-space: pre-wrap; user-select: text; cursor: text;
}
.rl-root .rl-path button { flex: none; }
.rl-root details .rl-path { margin-top: 5px; }
.rl-root details section { padding-block: 12px; border-bottom: .5px solid var(--rl-line); }
.rl-root .rl-used { margin-top: 4px; color: var(--rl-muted); }

/* Keep actions within reach even when the skill catalogue is long. */
.rl-root .rl-edit-head {
  position: sticky; top: 0; z-index: 1; background: var(--rl-surface);
  padding: 22px 0 16px; border-bottom: 1px solid var(--rl-line); margin-bottom: 22px;
}
.rl-root .rl-edit-head h2 span { color: var(--rl-subtle); }
.rl-root .rl-edit-head p { flex-basis: 100%; margin: 0; }
.rl-root .rl-fields { display: grid; gap: 18px; }
.rl-root .rl-folder { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
.rl-root .rl-folder label { flex: 1 1 220px; }
.rl-root .rl-folder button { min-height: 36px; }
.rl-root .rl-fields label { display: block; font-weight: 500; }
.rl-root label > :is(input:not([type=checkbox]), textarea, select) {
  width: 100%; display: block; margin-top: 6px; font-weight: 400; text-overflow: ellipsis;
}
.rl-root textarea { resize: vertical; min-height: 80px; }
.rl-root .rl-model { display: flex; flex-wrap: wrap; gap: 14px; }
.rl-root .rl-model label { flex: 1 1 165px; }
.rl-root .rl-model label:first-child { flex: 2 1 235px; }
.rl-root option { background: var(--dsw-alias-bg-layer-2, Canvas); color: var(--dsw-alias-label-primary, CanvasText); }
.rl-root .rl-fields > div > small { margin: 6px 0 0; }
.rl-root .rl-fields [role=status] { color: var(--dsw-alias-state-warn-primary, var(--rl-muted)); }
.rl-root .rl-picker { padding-top: 20px; border-top: 1px solid var(--rl-line); }
.rl-root .rl-picker h3 { font-size: 16px; }
.rl-root .rl-picker :is(h3, h4) { display: flex; align-items: baseline; gap: 8px; }
.rl-root .rl-group { margin-top: 20px; }
.rl-root .rl-group h4 { margin-bottom: 6px; color: var(--rl-muted); }
.rl-root .rl-skill { position: relative; margin-inline: -8px; padding: 9px 8px; border-radius: 9px; }
.rl-root .rl-skill + .rl-skill { margin-top: 2px; }
.rl-root .rl-skill:has(input:checked) { background: color-mix(in srgb, var(--rl-accent) 6%, transparent); }
.rl-root label.rl-check { display: flex; gap: 10px; align-items: flex-start; }
.rl-root .rl-check::after { content: ''; position: absolute; inset: 0; }
.rl-root .rl-check:has(:disabled) { cursor: default; color: var(--rl-subtle); }
.rl-root .rl-check > input[type=checkbox] {
  appearance: auto; flex: none; width: 18px; height: 18px; margin: 1px 0 0; padding: 0;
  accent-color: var(--rl-accent); cursor: inherit; outline-offset: 2px;
}
.rl-root .rl-skill .rl-description { margin-left: 28px; }
.rl-root .rl-description { margin-top: 3px; }
.rl-root .rl-description small { color: var(--rl-muted); }
.rl-root .rl-clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.rl-root button.rl-link { position: relative; min-height: 20px; padding: 0 2px; border: 0; font-size: 12px; line-height: 18px; color: var(--rl-accent); }
@media (hover: hover) {
  .rl-root :is(.rl-role, .rl-skill):hover, .rl-root button:enabled:where(:not(.rl-primary,.rl-danger,[aria-pressed=true],[role=tab])):hover { background-color: var(--rl-hover); }
  .rl-root button:is(.rl-primary, .rl-danger):enabled:hover { opacity: .84; }
  .rl-root button.rl-remove:enabled:hover { color: var(--rl-danger); background: var(--dsw-alias-interactive-bg-hover-danger); }
}
@container role-library (width < 560px) {
  .rl-root .rl-row { gap: 8px; }
  .rl-root .rl-tile { width: 36px; height: 36px; }
  .rl-root .rl-toolbar .rl-search, .rl-root .rl-picker .rl-search { flex-basis: 100%; }
  .rl-root .rl-title { flex-direction: column; align-items: start; gap: 0; }
  .rl-root .rl-title small { max-width: 100%; }
  .rl-root .rl-edit-head h2 { font-size: 16px; }
  .rl-root details { padding-left: 0; }
}
`
    return { inject: ['locale', 'slots', 'layout', 'workspaces', 'contextMenus'], apply }
  },
})
