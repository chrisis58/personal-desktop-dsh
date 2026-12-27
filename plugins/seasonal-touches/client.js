window.__ModuleLoader__.load({
  id: '@local/seasonal-touches',
  factory(require) {
    const { createElement: h, useLayoutEffect, useRef, useSyncExternalStore } = require('react')
    const NS = 'local.seasonal-touches'
    const KEY = NS + '.view.v1'
    const scenes = ['sakura', 'rain', 'seeds', 'meteor', 'tide', 'firefly',
      'maple', 'ginkgo', 'lantern', 'snow', 'fireworks', 'lights']
    const months = ['fireworks', 'lights', 'sakura', 'rain', 'seeds', 'firefly',
      'tide', 'meteor', 'lantern', 'maple', 'ginkgo', 'snow']
    const levels = ['still', 'soft', 'lively']
    const cornerPresets = {
      sakura: 'spring-sakura', rain: 'spring-rain', seeds: 'spring-dandelion',
      meteor: 'summer-meteor', tide: 'summer-tide', firefly: 'summer-firefly',
      maple: 'autumn-maple', ginkgo: 'autumn-ginkgo', lantern: 'autumn-lantern',
      snow: 'winter-snow', fireworks: 'winter-fireworks', lights: 'winter-lights',
    }
    const zh = {
      title: '输入框点缀', auto: '按月自动', off: '关闭点缀', disabled: '已关闭', motion: '动效',
      fixed: '固定场景', hint: '选择后立即生效，偏好保存在当前客户端。', resume: '选择下方场景或按月自动即可恢复。',
      still: '静态', soft: '轻柔', lively: '活泼', reduced: '已跟随系统减少动态效果',
      temporary: '无法保存，仅本页生效', sakura: '落樱', rain: '春雨', seeds: '蒲公英',
      meteor: '流星', tide: '潮汐', firefly: '萤火', maple: '红枫', ginkgo: '银杏',
      lantern: '天灯', snow: '初雪', fireworks: '烟火', lights: '灯串',
    }
    const en = {
      title: 'Composer decoration', auto: 'Monthly', off: 'Turn off', disabled: 'Off', motion: 'Motion',
      fixed: 'Fixed scene', hint: 'Changes apply immediately and are saved on this client.', resume: 'Select a scene or Monthly to resume.',
      still: 'Still', soft: 'Gentle', lively: 'Lively', reduced: 'Reduced motion is on',
      temporary: 'Not saved · this page only', sakura: 'Blossom', rain: 'Rain', seeds: 'Dandelion',
      meteor: 'Meteors', tide: 'Tide', firefly: 'Fireflies', maple: 'Maple', ginkgo: 'Ginkgo',
      lantern: 'Lanterns', snow: 'Snow', fireworks: 'Fireworks', lights: 'Lights',
    }

    function normalize(value) {
      return {
        scene: scenes.includes(value?.scene) || value?.scene === 'off' ? value.scene : 'auto',
        level: levels.includes(value?.level) ? value.level : 'soft',
      }
    }

    function resolveView(state, dark, reduced) {
      const scene = state.scene === 'auto' ? months[state.month] : state.scene
      return { scene, dark, reduced, state, level: reduced ? 'still' : state.level }
    }

    // Session changes remount Scenery. Only a new scene needs a new canvas within it.
    function layerProps(scene, level) {
      return { key: scene, 'aria-hidden': true, 'data-sst-enter': level === 'still' ? undefined : '' }
    }

    // Keep one phase per window, even if a different main panel stays open for hours.
    // Draft effects and send bursts always belong to their own session.
    const handoffs = new WeakMap()
    function takePhase(doc, scene, now) {
      const prev = handoffs.get(doc)
      handoffs.delete(doc)
      if (prev?.scene === scene) return { phase: prev.phase, continuous: now - prev.at < 1500 }
    }

    // Wait until near the next paint instead of waking on every monitor refresh.
    function frameQueue(win, paint) {
      let timer = null, frame = null, due = 0
      function arm() {
        timer = null
        frame = win.requestAnimationFrame(fire)
      }
      function fire(now) {
        frame = null
        if (now + 1 < due) arm()
        else paint(now)
      }
      return {
        request(at) {
          if (timer !== null || frame !== null) return
          due = at
          const wait = due - win.performance.now() - 8
          if (wait > 4) timer = win.setTimeout(arm, wait)
          else arm()
        },
        cancel() {
          if (timer !== null) win.clearTimeout(timer)
          if (frame !== null) win.cancelAnimationFrame(frame)
          timer = frame = null
        },
      }
    }

    function motionLoop(win, level, advance) {
      const period = 1000 / (level === 'lively' ? 30 : 20)
      let active = false, last = 0, activity = 0, running = false
      const queue = frameQueue(win, now => {
        const idle = now - activity
        if (idle >= 30_000) { running = false; return }
        const dt = min(.1, (now - last) / 1000)
        last = now
        advance(dt)
        queue.request(now + period * (idle >= 8000 ? 2 : 1))
      })
      function wake() {
        if (!active) return
        activity = win.performance.now()
        if (running) return
        running = true
        last = activity
        queue.request(last + period)
      }
      return {
        wake,
        setActive(next) {
          if (level === 'still' || active === next) return
          active = next
          if (active) wake()
          else { queue.cancel(); running = false }
        },
      }
    }

    // A shared view preference, not part of the transcript or the agent configuration.
    function preferences(win) {
      const listeners = new Set()
      function read() {
        try { return normalize(JSON.parse(win.localStorage.getItem(KEY))) }
        catch { return normalize(null) }
      }
      let snapshot = { ...read(), month: new Date().getMonth() }
      function publish(patch) {
        snapshot = { ...snapshot, ...patch }
        for (const listener of listeners) listener()
      }
      function save(patch) {
        const value = normalize({ ...snapshot, ...patch })
        let temporary = false
        try { win.localStorage.setItem(KEY, JSON.stringify(value)) } catch { temporary = true }
        publish({ ...value, temporary })
      }
      function sync(event) {
        if (event.key === KEY || event.key === null) publish({ ...read(), temporary: false })
      }
      let timer
      function calendar() {
        win.clearTimeout(timer)
        const now = new Date()
        if (snapshot.month !== now.getMonth()) publish({ month: now.getMonth() })
        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        timer = win.setTimeout(calendar, next - now + 100)
      }
      return {
        save, get: () => snapshot,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
        start() {
          calendar()
          win.addEventListener('storage', sync)
          win.addEventListener('focus', calendar)
          return () => {
            win.clearTimeout(timer)
            win.removeEventListener('storage', sync)
            win.removeEventListener('focus', calendar)
          }
        },
      }
    }

    const { PI, sin, cos, min, max, floor } = Math
    const tau = PI * 2
    const fraction = x => x - floor(x)
    const noise = i => fraction(sin(i * 31.713 + 7.17) * 43758.5453)
    // Each pair is a light-surface ink and a dark-surface ink. Only artwork uses literals.
    const ink = {
      sakura: ['#ce547e', '#ffafc8'], rain: ['#2b83af', '#84d8fc'], seeds: ['#598e79', '#c0efd2'],
      meteor: ['#7167da', '#c4baff'], tide: ['#128fa9', '#5de2df'], firefly: ['#64952e', '#c7f06e'],
      maple: ['#d0522c', '#ff8656'], ginkgo: ['#cb8613', '#ffce65'], lantern: ['#d86021', '#ffab67'],
      snow: ['#578fcb', '#c6e6ff'], fireworks: ['#ab549e', '#ef9ee4'], lights: ['#c7801a', '#ffd389'],
    }

    function dot(c, x, y, r) {
      c.beginPath(); c.arc(x, y, r, 0, tau); c.fill()
    }
    function line(c, x, y, u, v) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke()
    }
    function glow(c, r, color) {
      const halo = c.createRadialGradient(0, 0, 0, 0, 0, r)
      halo.addColorStop(0, color + '7a'); halo.addColorStop(1, color + '00')
      c.fillStyle = halo; c.fillRect(-r, -r, 2 * r, 2 * r); c.fillStyle = color
    }
    function motif(c, scene, size, color, phase) {
      c.fillStyle = c.strokeStyle = color
      c.lineWidth = .85
      const r = size
      switch (scene) {
        case 'snow':
          if (r < 2.7) return dot(c, 0, 0, r * .62)
          for (let j = 0; j < 6; j++) {
            c.rotate(PI / 3); line(c, 0, 0, 0, -r)
            for (const side of [-1, 1]) line(c, 0, -.5*r, side*.27*r, -.76*r)
          }
          break
        case 'seeds':
          line(c, 0, 0, 0, r*1.6)
          for (let j = -3; j <= 3; j++) line(c, 0, 0, r*sin(j*.4), -r*cos(j*.4))
          dot(c, 0, r*1.6, .85)
          break
        case 'sakura':
          c.beginPath(); c.moveTo(0, r)
          c.bezierCurveTo(-1.1*r, 0, -.65*r, -1.4*r, 0, -.7*r)
          c.bezierCurveTo(.62*r, -1.35*r, r, 0, 0, r); c.fill()
          break
        case 'maple':
          c.scale(r, r); c.beginPath(); c.moveTo(0, -1.35)
          for (const [x,y] of [[.3,-.42],[.87,-.82],[.66,-.1],[1.15,-.14],[.55,.53],
            [.72,.7],[0,.59],[-.72,.7],[-.55,.53],[-1.15,-.14],[-.66,-.1],[-.87,-.82],[-.3,-.42]]) c.lineTo(x,y)
          c.fill(); c.lineWidth = .16; line(c, 0, .5, 0, 1.25)
          break
        case 'ginkgo':
          c.beginPath(); c.moveTo(0, .6*r)
          c.arc(0, .6*r, 1.5*r, PI*1.11, PI*1.47); c.lineTo(0, -.32*r)
          c.arc(0, .6*r, 1.5*r, PI*1.53, PI*1.89); c.fill(); line(c, 0, .4*r, 0, 1.4*r)
          break
        case 'lantern':
          glow(c, r*2.6, color)
          c.beginPath(); c.roundRect(-.77*r, -r, r*1.54, r*2, [r*.45, r*.45, r*.2, r*.2]); c.fill()
          c.fillStyle = '#fff3b7'; dot(c, 0, r*.5, r*.35); line(c, -.32*r, r*1.22, .32*r, r*1.22)
          break
        case 'fireworks': {
          const reach = r * (1 - (1-phase)**3)
          c.lineWidth = .95
          for (let j = 0; j < 17; j++) {
            const a = tau*j/17, d = reach * (.7 + .3*noise(j))
            const x = d*cos(a), y = d*sin(a), fall = r*.44*phase**2
            line(c, .54*x, .54*y + .28*fall, x, y + fall)
            dot(c, x, y + fall, .68)
          }
          break
        }
        case 'meteor':
          if (r < 2) return dot(c, 0, 0, r*.5)
          glow(c, r*2, color); c.beginPath()
          for (let j = 0; j < 4; j++) {
            c.rotate(PI/2); c.moveTo(0, 0); c.lineTo(-r, 0); c.quadraticCurveTo(0, 0, 0, r)
          }
          c.fill(); break
        default:
          glow(c, r*4.5, color); dot(c, 0, 0, r)
      }
    }

    // Snowbanks are static. Retain only the two paths at the current canvas width.
    function snowbanks(Path, w) {
      return [-1, 1].map(side => {
        const path = new Path()
        path.moveTo(0, 1)
        for (let x = 0; x <= w; x += 2) {
          const rise = 2.3 + 1.3*sin(x/18) + .7*cos(x/6 + side) + noise(x)*.65
          path.lineTo(x, -rise * min(1, x/12, (w-x)/12))
        }
        path.lineTo(w, 1)
        return path
      })
    }

    function edge(c, scene, w, t, color, strength, mini, banks) {
      c.save(); c.fillStyle = c.strokeStyle = color
      c.globalAlpha = strength
      if (scene === 'snow') {
        c.globalAlpha = strength*.46
        for (const path of banks ?? snowbanks(c.canvas.ownerDocument.defaultView.Path2D, w)) c.fill(path)
      } else if (scene === 'tide') {
        for (const side of [-1, 1]) {
          c.beginPath(); c.moveTo(0, 1)
          for (let x = 0; x <= w; x += 2) {
            const rise = 3 + 2*sin(x/14 + side*t) + sin(x/7 - t)
            c.lineTo(x, -rise * min(1, x/12, (w-x)/12))
          }
          c.lineTo(w, 1); c.globalAlpha = strength*.36; c.fill()
        }
      } else if (scene === 'lights') {
        const n = max(1, Math.round(w/92)), span = w/n
        for (let i = 0; i < n; i++) {
          c.globalAlpha = strength*.6; c.beginPath(); c.moveTo(i*span, -10)
          c.quadraticCurveTo((i+.5)*span, 4, (i+1)*span, -10); c.stroke()
          for (let j = 0; j < 5; j++) {
            const p = (j+.5)/5
            c.save(); c.translate((i+p)*span, -8 + 28*p*(1-p))
            c.globalAlpha = strength*(.78 + .21*sin(2*t - i*5-j))
            motif(c, scene, 2.2, j%2 ? color : '#ee9662', 0); c.restore()
          }
        }
      } else if (scene === 'firefly' || scene === 'seeds' || scene === 'sakura') {
        for (const side of [-1, 1]) {
          c.save(); if (side < 0) { c.translate(w, 0); c.scale(-1, 1) }
          c.globalAlpha = .72*strength
          if (scene === 'sakura') {
            c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(25, -2, 46, -14); c.stroke()
            for (const [x,y] of [[10,-3],[26,-6],[43,-12]]) {
              c.save(); c.translate(x,y)
              for (let j = 0; j < 5; j++) { c.rotate(tau/5); dot(c, 0, -2.5, 1.95) }
              c.restore()
            }
          } else {
            for (let i = 0; i < (mini ? 6 : 21); i++) {
              const x = i*3.5
              c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x, -4, x+5*sin(i+t*.4), -3-9*noise(i)); c.stroke()
            }
          }
          c.restore()
        }
      }
      c.restore()
    }

    // Normalized trajectories keep their phases across resizes. The baseline is the card rim.
    function paint(c, w, height, scene, dark, t, lively, quiet, burst, mini = false, banks) {
      c.clearRect(0, 0, w, height)
      const color = ink[scene][Number(dark)]
      const base = height - (mini ? 4 : 7)
      const strength = 1 - .63*quiet
      c.save(); c.translate(0, base); c.lineCap = 'round'
      edge(c, scene, w, t, color, strength, mini, banks)
      const count = mini ? 7 : min(84, Math.ceil(w/(lively ? 11 : 19)))
      const leaf = ['sakura', 'maple', 'ginkgo', 'seeds'].includes(scene)
      for (let i = 0; i < count; i++) {
        let x = (i + noise(i)*.84 + .08)*w/count
        const seed = noise(i+80), k = noise(i+220), angle = t*(.5+k) + seed*tau
        const p = fraction(seed + t*(.12 + k*.09))
        let y = -base*(1-p), size = 1 + k*3, alpha = .58 + .4*seed
        let rotation = 0, phase = p, tint = color
        if (scene === 'fireworks') {
          if (i%6 !== 0) continue
          phase = mini ? .56 : fraction(t*.355+seed)
          x = mini ? (i ? .71 : .29)*w : w*(.04+.92*fraction(i*.103 + .06))
          y = -base*(.45+seed*.2); size = base*(.28+.22*k)
          alpha = sin(PI*phase); tint = [color, '#eda230', '#679fea'][i/6%3]
        } else if (scene === 'rain') {
          c.save(); c.globalAlpha = strength*alpha*.7; c.strokeStyle = color
          const drop = fraction(p*4)
          if (drop < .78) {
            y = -base*(1-drop/.78); line(c, x, y, x+2, y-5-k*5)
          } else {
            const ripple = (drop-.78)/.22; c.globalAlpha *= 1-ripple
            c.beginPath(); c.ellipse(x, -1, 1+8*ripple, .4+ripple, 0, 0, tau); c.stroke()
          }
          c.restore(); continue
        } else if (scene === 'meteor' || scene === 'firefly' || scene === 'lights') {
          y = -4 - seed*(base-8); alpha *= .64 + .35*cos(angle*1.9)
          if (scene === 'firefly') { size *= .62; x += 8*cos(angle); y += sin(angle)*4 }
          if (scene === 'lights') size *= .3
          if (scene === 'meteor' && i%9 === 0) {
            const travel = mini ? .44 : fraction(.24*t + seed)*4
            if (travel > 1) continue
            y = -base*(1-travel); x += 58*travel; size = 2.6
            c.save(); c.strokeStyle = color; c.globalAlpha = strength*.45*sin(PI*travel)
            line(c, x, y, x-27, y-base*.47); c.restore()
          }
        } else if (scene === 'lantern' || scene === 'tide') {
          if (scene === 'lantern' && i%3 !== 0) continue
          size = scene === 'tide' ? .5+k : 3.4+2*k
          x += sin(angle)*4; y = -p*base*(scene === 'tide' ? .4 : 1); rotation = .14*sin(angle)
          alpha *= sin(PI*p)
        } else {
          // Let a portion of the falling particles settle briefly, then fade out.
          y = -max(0, 1-p/.78)*base - 1
          x += sin(angle)*(leaf ? 9 : 5); rotation = leaf ? sin(angle)*1.2 : angle*.5
          if (leaf) size += 1.65
          if (i%3 === 0 && leaf) tint = { sakura:'#ed92a2', maple:'#ed923c', ginkgo:'#dfa92b', seeds:color }[scene]
          alpha *= min(1, (1-p)*7)
        }
        c.save(); c.translate(x,y); c.rotate(rotation)
        c.globalAlpha = strength*alpha*max(0, min(1, (base+y)/9))
        motif(c, scene, size, tint, phase); c.restore()
      }
      if (burst < 1) {
        for (let i = 0; i < count; i++) {
          c.save(); c.globalAlpha = .85*(1-burst)**1.4
          c.translate(w*noise(i) + 30*sin(i)*burst, -base*sin(burst*2)*(.28+.7*noise(i+8)))
          c.rotate(i+burst*3); motif(c, leaf ? scene : 'meteor', 1.8+noise(i+12)*2, color, burst); c.restore()
        }
      }
      c.restore()
    }

    function animate(canvas, scene, dark, level, phase = 1.3) {
      const doc = canvas.ownerDocument, win = doc.defaultView, c = canvas.getContext('2d')
      if (!c) return
      const still = level === 'still', lively = level === 'lively'
      let w = 0, h = 0, visible = false, t = phase, banks, painted = false
      let quiet = 0, target = 0, burst = 1, breeze = 0
      function draw() {
        if (scene === 'snow') banks ??= snowbanks(win.Path2D, w)
        paint(c, w, h, scene, dark, t, lively, quiet, burst, false, banks)
        painted = true
      }
      const loop = motionLoop(win, level, dt => {
        quiet += (target-quiet)*min(1, dt*6)
        t += dt*((lively ? 1.1 : .7) + breeze); breeze *= .76
        burst = min(1, burst + dt*1.24)
        draw()
      })
      const events = ['pointermove', 'pointerdown', 'keydown', 'wheel']
      let listening = false, disposed = false
      function setActive(active) {
        if (still || active === listening) return
        listening = active
        loop.setActive(active)
        for (const event of events) {
          if (active) win.addEventListener(event, loop.wake, { passive: true, capture: true })
          else win.removeEventListener(event, loop.wake, true)
        }
      }
      function sync() {
        // A visibility notification may already be queued when the panel unmounts.
        if (disposed) return
        const ready = w > 0 && h > 0 && !doc.hidden
        // Repaint a cleared bitmap immediately, before intersection catches up.
        if (ready && !painted) draw()
        setActive(ready && visible && doc.hasFocus())
      }
      const resize = new win.ResizeObserver(([entry]) => {
        if (w !== entry.contentRect.width) banks = undefined
        w = entry.contentRect.width; h = entry.contentRect.height
        const ratio = min(2, win.devicePixelRatio || 1)
        const width = Math.round(w*ratio), height = Math.round(h*ratio)
        if (canvas.width !== width) canvas.width = width
        if (canvas.height !== height) canvas.height = height
        c.setTransform(ratio, 0, 0, ratio, 0, 0)
        painted = false
        sync()
      })
      const view = still ? null : new win.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
      resize.observe(canvas); view?.observe(canvas); doc.addEventListener('visibilitychange', sync)
      if (!still) { win.addEventListener('focus', sync); win.addEventListener('blur', sync) }
      return {
        get phase() { return t },
        input(length, sent, changed) {
          if (still) return
          target = min(1, length/24)
          if (!painted) quiet = target
          if (sent) burst = 0
          else if (changed) breeze = .42
          if (sent || changed) loop.wake()
        },
        dispose() {
          disposed = true
          setActive(false)
          view?.disconnect(); resize.disconnect(); doc.removeEventListener('visibilitychange', sync)
          win.removeEventListener('focus', sync); win.removeEventListener('blur', sync)
        },
      }
    }

    // BEGIN AGY corners: Copyright (c) 2026 L-yifan, MIT (LICENSE.agy-seasonal-touches).
    // https://github.com/L-yifan/agy-seasonal-touches/blob/main/src/seasonal-engine.js
    // Canvas-only excerpt: helpers, palettes, corner renderer and leaf/seed paths.
    function clamp01(v) {
      return Math.max(0, Math.min(1, v));
    }

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    function easeOutCubic(t) {
      const u = 1 - clamp01(t);
      return 1 - u * u * u;
    }

    function targetGrowFromTextLen(len) {
      return 1 - Math.min(1, Math.max(0, len) / 24) * 0.94;
    }

    function mulberry32(seed) {
      let a = seed | 0;
      return function () {
        a = (a + 1831565813) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    // =========================================================================
    // PALETTES (Dark & Light)
    // =========================================================================

    const CORNER_PALETTES = {
      'winter-snow': {
        dark: {
          hazeRgb: '196,224,255', hazeA0: 0.13, hazeA1: 0.05,
          speckRgb: '230,242,255', speckScale: 1,
          accentRgb: '226,240,255', accentScale: 1,
          rimRgb: '235,246,255', rimAlpha: 0.42,
        },
        light: {
          hazeRgb: '110,162,218', hazeA0: 0.14, hazeA1: 0.055,
          speckRgb: '74,128,188', speckScale: 0.85,
          accentRgb: '62,118,182', accentScale: 1.05,
          rimRgb: '92,152,216', rimAlpha: 0.42,
        },
      },
      'spring-sakura': {
        dark: {
          hazeRgb: '255,190,214', hazeA0: 0.13, hazeA1: 0.048,
          speckRgb: '255,216,232', speckScale: 0.95,
          accentRgb: '245,178,202', accentScale: 0.9,
          blossomRgb: '255,204,224',
          rimRgb: '255,198,220', rimAlpha: 0.4,
        },
        light: {
          hazeRgb: '228,128,164', hazeA0: 0.13, hazeA1: 0.05,
          speckRgb: '212,102,144', speckScale: 0.8,
          accentRgb: '188,88,124', accentScale: 0.95,
          blossomRgb: '226,116,156',
          rimRgb: '220,118,156', rimAlpha: 0.42,
        },
      },
      'spring-rain': {
        dark: {
          hazeRgb: '148,226,214', hazeA0: 0.12, hazeA1: 0.045,
          speckRgb: '198,244,236', speckScale: 0.95,
          accentRgb: '176,236,226', accentScale: 0.95,
          rimRgb: '172,238,226', rimAlpha: 0.38,
        },
        light: {
          hazeRgb: '62,164,154', hazeA0: 0.12, hazeA1: 0.048,
          speckRgb: '48,142,134', speckScale: 0.85,
          accentRgb: '46,138,132', accentScale: 0.95,
          rimRgb: '64,158,148', rimAlpha: 0.4,
        },
      },
      'spring-dandelion': {
        dark: {
          hazeRgb: '206,238,186', hazeA0: 0.11, hazeA1: 0.042,
          speckRgb: '240,248,232', speckScale: 0.95,
          accentRgb: '222,244,208', accentScale: 0.9,
          rimRgb: '216,242,198', rimAlpha: 0.36,
        },
        light: {
          hazeRgb: '116,172,96', hazeA0: 0.12, hazeA1: 0.048,
          speckRgb: '96,148,78', speckScale: 0.85,
          accentRgb: '86,142,72', accentScale: 0.95,
          rimRgb: '112,168,94', rimAlpha: 0.4,
        },
      },
      'summer-firefly': {
        dark: {
          hazeRgb: '176,234,132', hazeA0: 0.11, hazeA1: 0.04,
          speckRgb: '226,255,164', speckScale: 1.0,
          accentRgb: '154,218,142', accentScale: 0.8,
          rimRgb: '206,246,148', rimAlpha: 0.38,
        },
        light: {
          hazeRgb: '234,196,92', hazeA0: 0.14, hazeA1: 0.055,
          speckRgb: '214,166,46', speckScale: 0.9,
          accentRgb: '118,166,92', accentScale: 0.85,
          rimRgb: '218,176,68', rimAlpha: 0.42,
        },
      },
      'summer-tide': {
        dark: {
          hazeRgb: '114,206,226', hazeA0: 0.13, hazeA1: 0.048,
          speckRgb: '242,216,164', speckScale: 0.95,
          accentRgb: '154,228,242', accentScale: 0.95,
          rimRgb: '164,230,242', rimAlpha: 0.4,
        },
        light: {
          hazeRgb: '48,158,186', hazeA0: 0.13, hazeA1: 0.05,
          speckRgb: '196,154,82', speckScale: 0.85,
          accentRgb: '46,148,176', accentScale: 0.95,
          rimRgb: '56,164,192', rimAlpha: 0.42,
        },
      },
      'summer-meteor': {
        dark: {
          hazeRgb: '124,154,242', hazeA0: 0.14, hazeA1: 0.052,
          speckRgb: '226,236,255', speckScale: 1.0,
          accentRgb: '176,198,255', accentScale: 0.95,
          rimRgb: '186,204,255', rimAlpha: 0.42,
        },
        light: {
          hazeRgb: '82,112,206', hazeA0: 0.13, hazeA1: 0.048,
          speckRgb: '68,96,188', speckScale: 0.88,
          accentRgb: '78,108,198', accentScale: 0.95,
          rimRgb: '88,118,210', rimAlpha: 0.4,
        },
      },
      'winter-fireworks': {
        dark: {
          hazeRgb: '248,198,108', hazeA0: 0.08, hazeA1: 0.025,
          speckRgb: '255,208,106', speckScale: 1.0,
          accentRgb: '126,216,255', accentScale: 0.98,
          rimRgb: '255,212,126', rimAlpha: 0.36,
        },
        light: {
          hazeRgb: '204,144,44', hazeA0: 0.08, hazeA1: 0.025,
          speckRgb: '204,132,26', speckScale: 0.9,
          accentRgb: '48,136,214', accentScale: 0.95,
          rimRgb: '208,142,42', rimAlpha: 0.36,
        },
      },
      'winter-lights': {
        dark: {
          hazeRgb: '248,214,148', hazeA0: 0.1, hazeA1: 0.036,
          speckRgb: '255,234,186', speckScale: 1.0,
          accentRgb: '238,198,124', accentScale: 0.95,
          rimRgb: '252,222,158', rimAlpha: 0.42,
        },
        light: {
          hazeRgb: '206,154,54', hazeA0: 0.1, hazeA1: 0.038,
          speckRgb: '188,134,36', speckScale: 0.9,
          accentRgb: '176,124,34', accentScale: 0.95,
          rimRgb: '198,146,48', rimAlpha: 0.4,
        },
      },
      'autumn-maple': {
        dark: {
          hazeRgb: '246,142,88', hazeA0: 0.13, hazeA1: 0.048,
          speckRgb: '255,186,132', speckScale: 0.95,
          accentRgb: '242,132,82', accentScale: 0.95,
          rimRgb: '255,168,108', rimAlpha: 0.4,
        },
        light: {
          hazeRgb: '214,96,46', hazeA0: 0.12, hazeA1: 0.048,
          speckRgb: '196,82,36', speckScale: 0.85,
          accentRgb: '186,74,34', accentScale: 0.95,
          rimRgb: '210,98,48', rimAlpha: 0.42,
        },
      },
      'autumn-ginkgo': {
        dark: {
          hazeRgb: '248,206,96', hazeA0: 0.13, hazeA1: 0.048,
          speckRgb: '255,228,142', speckScale: 0.95,
          accentRgb: '246,204,92', accentScale: 0.95,
          rimRgb: '255,218,118', rimAlpha: 0.42,
        },
        light: {
          hazeRgb: '206,154,32', hazeA0: 0.13, hazeA1: 0.05,
          speckRgb: '188,136,24', speckScale: 0.85,
          accentRgb: '178,128,22', accentScale: 0.95,
          rimRgb: '198,148,34', rimAlpha: 0.42,
        },
      },
      'autumn-lantern': {
        dark: {
          hazeRgb: '252,172,88', hazeA0: 0.14, hazeA1: 0.052,
          speckRgb: '255,214,142', speckScale: 1.0,
          accentRgb: '248,184,104', accentScale: 0.92,
          rimRgb: '255,196,118', rimAlpha: 0.42,
        },
        light: {
          hazeRgb: '214,126,38', hazeA0: 0.13, hazeA1: 0.05,
          speckRgb: '198,112,28', speckScale: 0.86,
          accentRgb: '188,104,26', accentScale: 0.92,
          rimRgb: '208,122,36', rimAlpha: 0.4,
        },
      },
    };

    // =========================================================================
    // CORNER UNDERLAY RENDERER
    // =========================================================================

    const FROST_CACHE_SPECKS = new Map();
    const FROST_CACHE_FERNS = new Map();
    const MAX_CORNER_SPAN = 175 * (1 + 0.36);

    function lruGet(map, key) {
      const val = map.get(key);
      if (val !== undefined) {
        map.delete(key);
        map.set(key, val);
      }
      return val;
    }

    function lruSet(map, key, val) {
      if (map.size >= 24) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
      map.set(key, val);
    }

    function getWinterCornerData(seed, scale, radius) {
      const speckKey = `${seed}:${scale.toFixed(3)}`;
      let specks = lruGet(FROST_CACHE_SPECKS, speckKey);
      if (!specks) {
        const span = 175 * scale;
        const rnd = mulberry32(seed);
        const count = Math.round(1150 * scale);
        specks = [];
        for (let i = 0; i < count; i++) {
          const d = Math.pow(rnd(), 1.7) * span;
          const ang = rnd() * Math.PI * 0.5;
          const p = rnd();
          const big = rnd() < 0.08;
          specks.push({
            x: Math.cos(ang) * d,
            y: Math.sin(ang) * d,
            d,
            baseAlpha: 0.05 + p * 0.3,
            size: big ? 1.4 : 0.8,
          });
        }
        lruSet(FROST_CACHE_SPECKS, speckKey, specks);
      }

      const fernKey = `${speckKey}:${radius.toFixed(1)}`;
      let ferns = lruGet(FROST_CACHE_FERNS, fernKey);
      if (!ferns) {
        const rnd = mulberry32(seed + 99);
        const raw = [];
        for (let x = radius - 2; x < 150 * scale; x += 9 + rnd() * 7) {
          raw.push({ x, y: 0, a: Math.PI / 2 + (rnd() - 0.5) * 0.9, d: x });
        }
        for (let y = radius - 2; y < 84 * scale + 12; y += 9 + rnd() * 7) {
          raw.push({ x: 0, y, a: (rnd() - 0.5) * 0.9, d: y * 1.7 });
        }
        for (let i = 0; i < 2; i++) {
          const ang = Math.PI + ((i + 0.5) / 2) * (Math.PI / 2);
          raw.push({
            x: radius + Math.cos(ang) * radius,
            y: radius + Math.sin(ang) * radius,
            a: ang + Math.PI + (rnd() - 0.5) * 0.4,
            d: 30 * scale,
          });
        }
        ferns = raw.map((item, idx) => {
          const near = 1 - clamp01(item.d / (150 * scale));
          const len = (5 + 24 * Math.pow(near, 1.3)) * Math.pow(scale, 0.5) * (0.6 + rnd() * 0.7);
          return {
            seed: seed * 13 + idx * 101,
            x: item.x,
            y: item.y,
            a: item.a,
            len,
            near,
            baseAlpha: 0.1 + 0.3 * near,
          };
        });
        lruSet(FROST_CACHE_FERNS, fernKey, ferns);
      }
      return { specks, ferns };
    }

    function drawFrostFern(ctx, seed, x, y, ang, len, depth, alpha, progress) {
      if (progress <= 0 || len < 2.5) return;
      const rnd = mulberry32(seed);
      const segs = Math.max(3, Math.round(len / 4.5));
      const step = len / segs;
      let cx = x;
      let cy = y;
      for (let i = 1; i <= segs; i++) {
        ang += (rnd() - 0.5) * 0.16;
        const t = i / segs;
        const prevT = (i - 1) / segs;
        const r1 = rnd();
        const r2 = rnd();
        const nx = cx + Math.cos(ang) * step;
        const ny = cy + Math.sin(ang) * step;
        if (prevT < progress) {
          const frac = clamp01((progress - prevT) * segs);
          ctx.globalAlpha = clamp01(alpha * (1 - t * 0.7));
          ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + (nx - cx) * frac, cy + (ny - cy) * frac);
          ctx.stroke();
          if ((depth < 1 || (depth < 2 && len > 13)) && i < segs && frac >= 1) {
            const subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + r1 * 0.6);
            const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
            const subSeed = (seed * 31 + i * 7) % 2147483000;
            drawFrostFern(ctx, subSeed + 1, nx, ny, ang + 0.95, subLen, depth + 1, alpha * 0.8, subProg);
            drawFrostFern(ctx, subSeed + 2, nx, ny, ang - 0.95, subLen * (0.6 + r2 * 0.6), depth + 1, alpha * 0.8, subProg);
          }
        }
        cx = nx;
        cy = ny;
      }
    }

    function drawBranchRecursive(ctx, seed, x, y, ang, len, depth, alpha, progress, pal, budMode) {
      if (progress <= 0 || len < 3) return;
      const rnd = mulberry32(seed);
      const segs = Math.max(3, Math.round(len / 8));
      const step = len / segs;
      let cx = x;
      let cy = y;
      for (let i = 1; i <= segs; i++) {
        // Consume fixed number of random values per segment regardless of progress
        const dAng = (rnd() - 0.5) * 0.22;
        const budChance = rnd();
        const budRadius = 1.3 + rnd() * 1.4;
        const osA0 = rnd() * Math.PI * 2;
        const osA1 = rnd() * Math.PI * 2;
        const osA2 = rnd() * Math.PI * 2;
        const spawnSub = rnd() < 0.55;
        const sign = rnd() < 0.5 ? 1 : -1;
        const subLenScale = 0.42 + rnd() * 0.24;
        const subAngOff = 0.45 + rnd() * 0.45;

        ang += dAng;
        const t = i / segs;
        const prevT = (i - 1) / segs;
        const nx = cx + Math.cos(ang) * step;
        const ny = cy + Math.sin(ang) * step;
        if (prevT < progress) {
          const frac = clamp01((progress - prevT) * segs);
          const ex = cx + (nx - cx) * frac;
          const ey = cy + (ny - cy) * frac;
          ctx.strokeStyle = `rgb(${pal.accentRgb})`;
          ctx.globalAlpha = clamp01(alpha * (1 - t * 0.55));
          ctx.lineWidth = Math.max(0.55, (1.4 - depth * 0.38) * (1 - t * 0.4));
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          if (frac >= 0.95 && budMode === 'sakura' && (i === segs || budChance < 0.34)) {
            ctx.fillStyle = `rgb(${pal.blossomRgb || pal.speckRgb})`;
            ctx.globalAlpha = clamp01(alpha * 1.15);
            ctx.beginPath();
            ctx.arc(ex, ey, budRadius, 0, Math.PI * 2);
            ctx.fill();
          } else if (frac >= 0.95 && budMode === 'osmanthus' && budChance < 0.55) {
            ctx.fillStyle = `rgb(${pal.speckRgb})`;
            ctx.globalAlpha = clamp01(alpha * 1.2);
            for (const ba of [osA0, osA1, osA2]) {
              ctx.beginPath();
              ctx.arc(ex + Math.cos(ba) * 2.2, ey + Math.sin(ba) * 2.2, 1.0, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          if (depth < 2 && i >= 2 && i < segs && frac >= 1 && spawnSub) {
            const subLen = len * subLenScale * (1 - t * 0.4);
            const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.2);
            const subSeed = (seed * 31 + i * 97 + depth * 13) | 0;
            drawBranchRecursive(ctx, subSeed, nx, ny, ang + sign * subAngOff, subLen, depth + 1, alpha * 0.82, subProg, pal, budMode);
          }
        }
        cx = nx;
        cy = ny;
      }
    }

    function drawWaterDropsCorner(ctx, seed, span, fullSpan, grow, pal, isLight) {
      const scaleU = fullSpan / 175;

      // Helper: restrained, realistic glass droplet (subtle shadow + clear water dome + lower caustic glint + pinpoint specular)
      function drawRefractiveDrop(x, y, rx, ry, alpha) {
        if (alpha < 0.015 || rx < 0.4) return;
        // Soft contact shadow directly underneath
        ctx.fillStyle = `rgba(0,0,0,${alpha * (isLight ? 0.1 : 0.28)})`;
        ctx.beginPath();
        ctx.ellipse(x + rx * 0.08, y + ry * 0.2, rx * 1.02, ry * 0.94, 0, 0, Math.PI * 2);
        ctx.fill();

        // Clear translucent dome (very low center opacity so it looks like real glass water, not opaque paint)
        const dg = ctx.createRadialGradient(x - rx * 0.25, y - ry * 0.25, 0, x, y, Math.max(rx, ry) * 1.12);
        dg.addColorStop(0, `rgba(${pal.speckRgb},${alpha * 0.16})`);
        dg.addColorStop(0.7, `rgba(${pal.accentRgb},${alpha * 0.1})`);
        dg.addColorStop(1, `rgba(${pal.speckRgb},${alpha * 0.36})`);
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Whisper-thin refraction rim
        ctx.strokeStyle = `rgba(${pal.speckRgb},${alpha * 0.42})`;
        ctx.lineWidth = 0.45;
        ctx.stroke();

        // Delicate lower refraction caustic arc
        ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.55})`;
        ctx.lineWidth = Math.max(0.4, rx * 0.22);
        ctx.beginPath();
        ctx.arc(x, y + ry * 0.12, rx * 0.54, 0.25 * Math.PI, 0.75 * Math.PI);
        ctx.stroke();

        // Crisp pinpoint specular reflection
        ctx.fillStyle = `rgba(255,255,255,${clamp01(alpha * 1.1)})`;
        ctx.beginPath();
        ctx.arc(x - rx * 0.3, y - ry * 0.28, Math.max(0.32, rx * 0.2), 0, Math.PI * 2);
        ctx.fill();
      }

      // 1. Completely soft, borderless damp glass luster nestled in the corner (zero hard outlines)
      const lusterR = span * 0.85;
      if (lusterR > 4) {
        const lg = ctx.createRadialGradient(0, 0, 0, 0, 0, lusterR);
        lg.addColorStop(0, `rgba(${pal.hazeRgb},${(isLight ? 0.1 : 0.11) * grow})`);
        lg.addColorStop(0.45, `rgba(${pal.accentRgb},${(isLight ? 0.055 : 0.06) * grow})`);
        lg.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, lusterR, lusterR);
      }

      // 2. Two/three ultra-subtle sliding raindrop micro-trails with plump clear droplets at tips
      const trails = scaleU > 0.6
        ? [
            { x0: 26 * scaleU, y0: 2, len: 46 * scaleU, drift: 3.2 * scaleU, r: 2.35 * scaleU },
            { x0: 52 * scaleU, y0: 2, len: 30 * scaleU, drift: -2.4 * scaleU, r: 1.85 * scaleU },
            { x0: 13 * scaleU, y0: 2, len: 34 * scaleU, drift: 1.8 * scaleU, r: 1.75 * scaleU },
          ]
        : [
            { x0: 16 * scaleU, y0: 2, len: 26 * scaleU, drift: 1.8 * scaleU, r: 1.75 * scaleU },
          ];

      for (let ti = 0; ti < trails.length; ti++) {
        const tr = trails[ti];
        const curLen = tr.len * (0.28 + 0.72 * grow);
        const endX = tr.x0 + tr.drift * grow;
        const endY = tr.y0 + curLen;
        if (Math.hypot(endX, endY) > span * 0.92) continue;

        const c1x = tr.x0 + tr.drift * 0.7;
        const c1y = tr.y0 + curLen * 0.4;
        const c2x = tr.x0 - tr.drift * 0.2;
        const c2y = tr.y0 + curLen * 0.74;

        // Whisper-faint wet trail behind the sliding bead
        const tg = ctx.createLinearGradient(tr.x0, tr.y0, endX, endY);
        tg.addColorStop(0, `rgba(${pal.speckRgb},0)`);
        tg.addColorStop(0.55, `rgba(${pal.speckRgb},${0.1 * grow})`);
        tg.addColorStop(1, `rgba(${pal.speckRgb},${0.22 * grow})`);
        ctx.strokeStyle = tg;
        ctx.lineWidth = Math.max(0.5, tr.r * 0.34);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, endX, endY);
        ctx.stroke();

        drawRefractiveDrop(endX, endY + tr.r * 0.3, tr.r * 0.88, tr.r * 1.16, 0.64 * grow);
      }

      // 3. Natural gradient of glass condensation droplets (dense & varied near corner, misting out smoothly)
      const rnd = mulberry32(seed + 41);
      const count = Math.round(38 * (fullSpan / 160));
      for (let i = 0; i < count; i++) {
        const dist = Math.pow(rnd(), 1.45) * fullSpan * 0.86;
        const ang = rnd() * Math.PI * 0.5;
        const rBase = 0.65 + Math.pow(rnd(), 1.9) * 2.25;
        if (dist > span) continue;
        const x = Math.cos(ang) * dist;
        const y = Math.sin(ang) * dist;
        const near = 1 - clamp01(dist / span);
        const dryScale = clamp01((grow - (1 - near) * 0.4) * 1.35);
        const r = rBase * (0.45 + 0.6 * near) * (0.4 + 0.6 * dryScale);
        const a = near * dryScale * 0.52;
        drawRefractiveDrop(x, y, r, r * 1.05, a);
      }
      ctx.globalAlpha = 1;
    }

    function drawBokehOrGlowCorner(ctx, seed, span, fullSpan, grow, pal, isLight) {
      // 1. Delicate curving tapered grass-blade silhouettes peeking gently from the corner (no harsh radial lines)
      const scaleU = fullSpan / 175;
      const cornerBlades = [
        { bx: 8 * scaleU, by: 0, cx: 18 * scaleU, cy: 26 * scaleU, tx: 36 * scaleU, ty: 44 * scaleU, w: 2.2 * scaleU, a: 0.22 },
        { bx: 24 * scaleU, by: 0, cx: 34 * scaleU, cy: 18 * scaleU, tx: 54 * scaleU, ty: 24 * scaleU, w: 1.7 * scaleU, a: 0.18 },
        { bx: 0, by: 14 * scaleU, cx: 22 * scaleU, cy: 26 * scaleU, tx: 28 * scaleU, ty: 52 * scaleU, w: 1.8 * scaleU, a: 0.19 },
        { bx: 0, by: 30 * scaleU, cx: 14 * scaleU, cy: 40 * scaleU, tx: 18 * scaleU, ty: 60 * scaleU, w: 1.4 * scaleU, a: 0.14 },
      ];
      for (const bl of cornerBlades) {
        const tipDist = Math.hypot(bl.tx, bl.ty);
        if (tipDist * 0.65 > span) continue;
        const k = clamp01((span - tipDist * 0.25) / Math.max(1, tipDist * 0.75));
        const tx = lerp(bl.bx, bl.tx, k);
        const ty = lerp(bl.by, bl.ty, k);
        const cx = lerp(bl.bx, bl.cx, k);
        const cy = lerp(bl.by, bl.cy, k);
        const nx = -(ty - bl.by);
        const ny = tx - bl.bx;
        const nLen = Math.hypot(nx, ny) || 1;
        const ux = (nx / nLen) * bl.w * 0.5;
        const uy = (ny / nLen) * bl.w * 0.5;

        const bg = ctx.createLinearGradient(bl.bx, bl.by, tx, ty);
        bg.addColorStop(0, `rgba(${pal.accentRgb},${bl.a * grow})`);
        bg.addColorStop(0.7, `rgba(${pal.accentRgb},${bl.a * 0.65 * grow})`);
        bg.addColorStop(1, `rgba(${pal.speckRgb},${bl.a * 0.35 * grow})`);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(bl.bx - ux, bl.by - uy);
        ctx.quadraticCurveTo(cx - ux * 0.4, cy - uy * 0.4, tx, ty);
        ctx.quadraticCurveTo(cx + ux * 0.4, cy + uy * 0.4, bl.bx + ux, bl.by + uy);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Layered miniature firefly glow points (dark) / sunlit bokeh discs (light)
      const rnd = mulberry32(seed + 131);
      const count = Math.round((isLight ? 16 : 22) * (fullSpan / 160));
      for (let i = 0; i < count; i++) {
        const d = Math.pow(rnd(), 1.35) * fullSpan * 0.86;
        const ang = rnd() * Math.PI * 0.5;
        const r = isLight ? 3.5 + rnd() * 9.5 : 1.0 + rnd() * 2.6;
        const hasCore = !isLight && rnd() < 0.42;
        if (d > span) continue;
        const x = Math.cos(ang) * d;
        const y = Math.sin(ang) * d;
        const near = 1 - d / span;
        const a = near * grow * (isLight ? 0.15 : 0.34);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * (isLight ? 1 : 2.2));
        g.addColorStop(0, `rgba(${pal.speckRgb},${a})`);
        g.addColorStop(1, `rgba(${pal.speckRgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * (isLight ? 1 : 2.2), 0, Math.PI * 2);
        ctx.fill();

        if (hasCore) {
          ctx.fillStyle = `rgba(252,255,224,${clamp01(a * 1.45)})`;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.45, r * 0.32), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawMapleCorner(ctx, seed, span, fullSpan, grow, pal) {
      // Ultra-restrained hairline embossed maple leaf contour peeking subtly at the corner (zero heavy solid fill)
      const scaleU = fullSpan / 175;
      const sz = 46 * scaleU * (0.65 + 0.35 * grow);

      // 1. Hairline translucent maple contour with barely-there warm tint
      ctx.save();
      ctx.translate(22 * scaleU, 18 * scaleU);
      ctx.rotate(2.38);

      const softTint = ctx.createRadialGradient(0, sz * 0.25, 0, 0, 0, sz * 1.15);
      softTint.addColorStop(0, `rgba(${pal.accentRgb},${0.075 * grow})`);
      softTint.addColorStop(0.65, `rgba(${pal.hazeRgb},${0.03 * grow})`);
      softTint.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
      ctx.fillStyle = softTint;
      drawMapleLeaf(ctx, sz);

      // Delicate fading hairline stroke
      const rimG = ctx.createLinearGradient(-sz, -sz, sz, sz);
      rimG.addColorStop(0, `rgba(${pal.speckRgb},${0.04 * grow})`);
      rimG.addColorStop(0.45, `rgba(${pal.speckRgb},${0.26 * grow})`);
      rimG.addColorStop(1, `rgba(${pal.accentRgb},${0.08 * grow})`);
      ctx.strokeStyle = rimG;
      ctx.lineWidth = 0.65;
      ctx.stroke();

      // Three whisper-thin palmate veins
      ctx.strokeStyle = `rgba(${pal.speckRgb},${0.16 * grow})`;
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.moveTo(0, sz * 0.52);
      ctx.lineTo(0, -sz * 0.88);
      ctx.moveTo(0, sz * 0.52);
      ctx.lineTo(sz * 0.68, -sz * 0.34);
      ctx.moveTo(0, sz * 0.52);
      ctx.lineTo(-sz * 0.68, -sz * 0.34);
      ctx.stroke();
      ctx.restore();

      // 2. Sparse, quiet warm autumn dust motes
      const dustRnd = mulberry32(seed + 489);
      const dots = Math.round(28 * (fullSpan / 160));
      for (let i = 0; i < dots; i++) {
        const d = Math.pow(dustRnd(), 1.55) * fullSpan * 0.85;
        const ang = dustRnd() * Math.PI * 0.5;
        const r = 0.55 + dustRnd() * 0.85;
        if (d > span) continue;
        const near = 1 - d / span;
        ctx.fillStyle = `rgba(${pal.speckRgb},${near * 0.28 * grow})`;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * d, Math.sin(ang) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawGinkgoFanCorner(ctx, seed, span, fullSpan, grow, pal) {
      // Layered translucent ginkgo leaf silhouettes nestled softly in the corner (no harsh rays)
      const leafRnd = mulberry32(seed + 67);
      const scaleUnit = fullSpan / 175;
      const leaves = [
        { x: 24 * scaleUnit, y: 18 * scaleUnit, r: 22 * scaleUnit, rot: 2.35, a: 0.15 },
        { x: 46 * scaleUnit, y: 12 * scaleUnit, r: 16 * scaleUnit, rot: 2.8, a: 0.12 },
        { x: 14 * scaleUnit, y: 42 * scaleUnit, r: 17 * scaleUnit, rot: 1.85, a: 0.12 },
        { x: 58 * scaleUnit, y: 36 * scaleUnit, r: 12 * scaleUnit, rot: 2.45, a: 0.09 },
        { x: 34 * scaleUnit, y: 52 * scaleUnit, r: 11 * scaleUnit, rot: 2.1, a: 0.085 },
      ];
      for (let i = 0; i < leaves.length; i++) {
        const lf = leaves[i];
        const jitterR = (leafRnd() - 0.5) * 0.25;
        const dist = Math.hypot(lf.x, lf.y);
        if (dist > span) continue;
        const near = 1 - clamp01(dist / span);
        const a = lf.a * near * grow * 1.45;
        if (a < 0.012) continue;

        // Soft warm halo behind each leaf
        const g = ctx.createRadialGradient(lf.x, lf.y, 0, lf.x, lf.y, lf.r * 1.4);
        g.addColorStop(0, `rgba(${pal.hazeRgb},${a * 0.65})`);
        g.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lf.x, lf.y, lf.r * 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.rot + jitterR);
        ctx.fillStyle = `rgba(${pal.accentRgb},${a})`;
        drawGinkgoLeaf(ctx, lf.r * (0.65 + 0.35 * grow));
        ctx.strokeStyle = `rgba(${pal.speckRgb},${a * 0.9})`;
        ctx.lineWidth = 0.6;
        ctx.stroke();
        ctx.restore();
      }

      // Soft floating golden dust
      const speckRnd = mulberry32(seed + 267);
      ctx.fillStyle = `rgb(${pal.speckRgb})`;
      const specks = Math.round(48 * (fullSpan / 160));
      for (let i = 0; i < specks; i++) {
        const d = Math.pow(speckRnd(), 1.45) * fullSpan * 0.88;
        const ang = speckRnd() * Math.PI * 0.5;
        const r = 0.65 + speckRnd() * 1.05;
        if (d > span) continue;
        const near = 1 - d / span;
        ctx.globalAlpha = clamp01(near * 0.3 * grow);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * d, Math.sin(ang) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawTideCorner(ctx, seed, span, fullSpan, grow, pal) {
      // Soft translucent sea-wave contour bands + shimmering beach sand grains
      const waveRnd = mulberry32(seed + 83);
      const bands = 4;
      for (let i = 0; i < bands; i++) {
        const r = (24 + i * 26 + waveRnd() * 8) * (fullSpan / 175);
        if (r > span) continue;
        const near = 1 - r / span;
        ctx.strokeStyle = `rgba(${pal.accentRgb},${near * 0.24 * grow})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let a = 0.04; a <= Math.PI * 0.5 - 0.04; a += 0.06) {
          const wv = Math.sin(a * 7 + i * 1.9) * 3.8;
          const px = Math.cos(a) * (r + wv);
          const py = Math.sin(a) * (r + wv);
          if (a === 0.04) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // Fine golden sand specks near the corner
      const sandRnd = mulberry32(seed + 283);
      const grains = Math.round(64 * (fullSpan / 160));
      ctx.fillStyle = `rgb(${pal.speckRgb})`;
      for (let i = 0; i < grains; i++) {
        const d = Math.pow(sandRnd(), 1.55) * fullSpan * 0.85;
        const ang = sandRnd() * Math.PI * 0.5;
        const r = 0.6 + sandRnd() * 0.9;
        if (d > span) continue;
        const near = 1 - d / span;
        ctx.globalAlpha = clamp01(near * 0.34 * grow);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * d, Math.sin(ang) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // High-craft astronomical star with Airy-disk glow & razor-tapered 4-point diffraction spikes
    function drawAstronomicalStar(ctx, x, y, radius, alpha, colorRgb, withSpikes) {
      if (alpha < 0.015) return;
      // 1. Soft colored atmospheric halo
      const haloR = radius * (withSpikes ? 5.6 : 3.2);
      const halo = ctx.createRadialGradient(x, y, 0, x, y, haloR);
      halo.addColorStop(0, `rgba(${colorRgb},${alpha * 0.72})`);
      halo.addColorStop(0.28, `rgba(${colorRgb},${alpha * 0.24})`);
      halo.addColorStop(1, `rgba(${colorRgb},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Tapered 4-point diffraction spikes (diamond needle rays fading to 0 at tips)
      if (withSpikes) {
        const arm = radius * 6.5;
        const waist = Math.max(0.32, radius * 0.34);
        const drawNeedle = (angle, len, w, aScale) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angle);
          const g = ctx.createLinearGradient(-len, 0, len, 0);
          g.addColorStop(0, `rgba(${colorRgb},0)`);
          g.addColorStop(0.36, `rgba(${colorRgb},${alpha * 0.22 * aScale})`);
          g.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.92 * aScale})`);
          g.addColorStop(0.64, `rgba(${colorRgb},${alpha * 0.22 * aScale})`);
          g.addColorStop(1, `rgba(${colorRgb},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.quadraticCurveTo(0, -w, len, 0);
          ctx.quadraticCurveTo(0, w, -len, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };
        drawNeedle(0, arm, waist, 1);
        drawNeedle(Math.PI / 2, arm, waist, 1);
        // Faint 45-deg secondary diffraction glint
        drawNeedle(Math.PI / 4, arm * 0.42, waist * 0.65, 0.4);
        drawNeedle(-Math.PI / 4, arm * 0.42, waist * 0.65, 0.4);
      }

      // 3. Pinpoint incandescent white core
      ctx.fillStyle = `rgba(255,255,255,${clamp01(alpha * 1.05)})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.45, radius * 0.58), 0, Math.PI * 2);
      ctx.fill();
    }

    function drawFireworksCorner(ctx, seed, span, fullSpan, grow, pal) {
      // Minimalist drooping willow-firework hairline filaments peeking softly near the corner
      const scaleU = fullSpan / 175;
      const bursts = [
        { cx: 28 * scaleU, cy: 22 * scaleU, r: 28 * scaleU, arms: 14, rgb: pal.speckRgb, a: 0.42 },
        { cx: 58 * scaleU, cy: 16 * scaleU, r: 15 * scaleU, arms: 10, rgb: pal.accentRgb, a: 0.3 },
      ];
      for (let bi = 0; bi < bursts.length; bi++) {
        const b = bursts[bi];
        const dist = Math.hypot(b.cx, b.cy);
        if (dist > span) continue;
        const near = 1 - clamp01(dist / span);
        const a = b.a * near * grow * 1.25;
        if (a < 0.02) continue;

        const bRnd = mulberry32(seed + 719 + bi * 97);
        const maxR = b.r * (0.45 + 0.55 * grow);

        // Tiny pinpoint core
        drawAstronomicalStar(ctx, b.cx, b.cy, 0.72 * scaleU, a * 0.95, b.rgb, false);

        // Graceful gravity-drooping silk filaments radiating outward
        ctx.lineCap = 'round';
        for (let i = 0; i < b.arms; i++) {
          const ang = (i / b.arms) * Math.PI * 2 + (bRnd() - 0.5) * 0.18;
          const len = maxR * (0.62 + bRnd() * 0.42);
          const droop = len * 0.24;
          const ex = b.cx + Math.cos(ang) * len;
          const ey = b.cy + Math.sin(ang) * len + droop;
          const cpx = b.cx + Math.cos(ang) * len * 0.58;
          const cpy = b.cy + Math.sin(ang) * len * 0.52;

          const fg = ctx.createLinearGradient(b.cx, b.cy, ex, ey);
          fg.addColorStop(0, `rgba(${b.rgb},0)`);
          fg.addColorStop(0.55, `rgba(${b.rgb},${a * 0.48})`);
          fg.addColorStop(1, `rgba(255,250,236,${a * 0.85})`);
          ctx.strokeStyle = fg;
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(b.cx + Math.cos(ang) * 2.5, b.cy + Math.sin(ang) * 2.5);
          ctx.quadraticCurveTo(cpx, cpy, ex, ey);
          ctx.stroke();

          // Pinpoint spark tip
          ctx.fillStyle = `rgba(255,252,240,${clamp01(a * 0.95)})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 0.58, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sparse delicate twinkling afterglow motes
      const rnd = mulberry32(seed + 619);
      for (let i = 0; i < 14; i++) {
        const d = Math.pow(rnd(), 1.45) * fullSpan * 0.82;
        const ang = rnd() * Math.PI * 0.5;
        const sz = 0.45 + rnd() * 0.65;
        if (d > span) continue;
        const near = 1 - d / span;
        drawAstronomicalStar(ctx, Math.cos(ang) * d, Math.sin(ang) * d, sz, near * grow * 0.52, i % 3 === 0 ? pal.accentRgb : pal.speckRgb, false);
      }
      ctx.globalAlpha = 1;
    }

    function drawLightsCorner(ctx, seed, span, fullSpan, grow, pal) {
      // Minimalist fine-thread hanging geometric star ornaments in top-right; subtle floating star glints in bottom-left
      const scaleU = fullSpan / 175;
      if (scaleU < 0.5) {
        // Bottom-left corner: avoid upside-down hanging threads; draw two crisp warm star glints instead
        const pts = [
          { x: 24 * scaleU, y: 20 * scaleU, r: 1.0 * scaleU },
          { x: 48 * scaleU, y: 14 * scaleU, r: 0.72 * scaleU },
        ];
        for (const p of pts) {
          if (Math.hypot(p.x, p.y) > span) continue;
          drawAstronomicalStar(ctx, p.x, p.y, p.r, 0.78 * grow, pal.speckRgb, true);
        }
        ctx.globalAlpha = 1;
        return;
      }
      const pendants = [
        { x: 24 * scaleU, y: 26 * scaleU, r: 1.05 * scaleU, thr: 0.1 },
        { x: 46 * scaleU, y: 18 * scaleU, r: 0.85 * scaleU, thr: 0.28 },
        { x: 66 * scaleU, y: 32 * scaleU, r: 0.72 * scaleU, thr: 0.45 },
      ];
      for (const p of pendants) {
        const localA = clamp01((grow - p.thr) * 2.2);
        if (localA < 0.03) continue;
        const curY = p.y * (0.45 + 0.55 * localA);
        // Hairline hanging thread from top border
        ctx.strokeStyle = `rgba(${pal.accentRgb},${0.26 * localA})`;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(p.x, 0);
        ctx.lineTo(p.x, curY);
        ctx.stroke();

        // Tiny crisp faceted diamond ornament + astronomical star glint
        const dr = 2.6 * scaleU;
        ctx.strokeStyle = `rgba(${pal.speckRgb},${0.42 * localA})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x, curY - dr);
        ctx.lineTo(p.x + dr * 0.65, curY);
        ctx.lineTo(p.x, curY + dr);
        ctx.lineTo(p.x - dr * 0.65, curY);
        ctx.closePath();
        ctx.stroke();

        drawAstronomicalStar(ctx, p.x, curY, p.r, 0.82 * localA, pal.speckRgb, true);
      }
      ctx.globalAlpha = 1;
    }

    function drawMeteorCorner(ctx, seed, span, fullSpan, grow, pal, isLight) {
      // Soft nebula clouds + astronomical stars with realistic tapered diffraction spikes & star temperatures
      const nebRnd = mulberry32(seed + 107);
      for (let i = 0; i < 4; i++) {
        const d = (18 + nebRnd() * 54) * (fullSpan / 175);
        const ang = 0.12 + nebRnd() * (Math.PI * 0.5 - 0.24);
        const rad = (24 + nebRnd() * 34) * (fullSpan / 175);
        if (d > span) continue;
        const x = Math.cos(ang) * d;
        const y = Math.sin(ang) * d;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(${pal.hazeRgb},${0.11 * grow})`);
        g.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      const starRnd = mulberry32(seed + 307);
      const starTemps = isLight
        ? [pal.speckRgb, '68,108,196', '186,138,64']
        : [pal.speckRgb, '194,218,255', '255,232,196'];
      const stars = Math.round(32 * (fullSpan / 160));
      for (let i = 0; i < stars; i++) {
        const d = Math.pow(starRnd(), 1.35) * fullSpan * 0.9;
        const ang = starRnd() * Math.PI * 0.5;
        const sz = 0.55 + starRnd() * 1.05;
        const isSparkle = starRnd() < 0.16;
        const tempIdx = Math.floor(starRnd() * starTemps.length);
        if (d > span) continue;
        const x = Math.cos(ang) * d;
        const y = Math.sin(ang) * d;
        const near = 1 - d / span;
        drawAstronomicalStar(ctx, x, y, sz, near * grow * 0.72, starTemps[tempIdx], isSparkle);
      }
      ctx.globalAlpha = 1;
    }

    function drawLanternCorner(ctx, seed, span, fullSpan, grow, pal) {
      // Crisp slender autumn crescent moon + 3 tiny distant tapered lanterns + pinpoint night stars
      const scaleU = fullSpan / 175;
      const mx = 26 * scaleU;
      const my = 22 * scaleU;
      const mr = 10.5 * scaleU * (0.72 + 0.28 * grow);

      // Subtle localized halo right around the crescent (no big muddy blob)
      const mh = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 2.4);
      mh.addColorStop(0, `rgba(${pal.speckRgb},${0.18 * grow})`);
      mh.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
      ctx.fillStyle = mh;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Crisp crescent moon using two intersecting arcs
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(-0.45);
      ctx.beginPath();
      ctx.arc(0, 0, mr, -Math.PI * 0.55, Math.PI * 0.55, false);
      ctx.arc(-mr * 0.42, 0, mr * 0.92, Math.PI * 0.46, -Math.PI * 0.46, true);
      ctx.closePath();
      ctx.fillStyle = `rgba(${pal.speckRgb},${0.68 * grow})`;
      ctx.fill();
      ctx.restore();

      // 3 miniature distant sky lanterns (curved paper-dome silhouette) floating peacefully near the moon
      const minis = [
        { x: 54 * scaleU, y: 18 * scaleU, w: 4.0 * scaleU, a: 0.62, tilt: 0.08 },
        { x: 42 * scaleU, y: 44 * scaleU, w: 3.3 * scaleU, a: 0.48, tilt: -0.06 },
        { x: 18 * scaleU, y: 52 * scaleU, w: 2.8 * scaleU, a: 0.4, tilt: 0.05 },
      ];
      for (const lt of minis) {
        const d = Math.hypot(lt.x, lt.y);
        if (d > span) continue;
        const near = 1 - d / span;
        const a = lt.a * near * grow * 1.3;
        const w = lt.w;
        const h = w * 1.32;
        ctx.save();
        ctx.translate(lt.x, lt.y);
        ctx.rotate(lt.tilt);
        ctx.beginPath();
        ctx.moveTo(-w * 0.3, h * 0.48);
        ctx.bezierCurveTo(-w * 0.58, h * 0.06, -w * 0.56, -h * 0.42, 0, -h * 0.52);
        ctx.bezierCurveTo(w * 0.56, -h * 0.42, w * 0.58, h * 0.06, w * 0.3, h * 0.48);
        ctx.closePath();
        const mg = ctx.createRadialGradient(0, h * 0.25, 0, 0, 0, h * 0.85);
        mg.addColorStop(0, `rgba(255,248,214,${a})`);
        mg.addColorStop(0.55, `rgba(${pal.accentRgb},${a * 0.82})`);
        mg.addColorStop(1, `rgba(196,86,28,${a * 0.65})`);
        ctx.fillStyle = mg;
        ctx.fill();
        ctx.restore();
      }

      // Sparse pinpoint night stars
      const stRnd = mulberry32(seed + 173);
      for (let i = 0; i < 12; i++) {
        const d = (24 + Math.pow(stRnd(), 1.3) * (fullSpan * 0.72));
        const ang = stRnd() * Math.PI * 0.5;
        const sz = 0.45 + stRnd() * 0.65;
        const sp = stRnd() < 0.2;
        if (d > span) continue;
        const near = 1 - d / span;
        drawAstronomicalStar(ctx, Math.cos(ang) * d, Math.sin(ang) * d, sz, near * grow * 0.58, pal.speckRgb, sp);
      }
      ctx.globalAlpha = 1;
    }

    function drawDandelionCorner(ctx, seed, span, fullSpan, grow, pal) {
      // 1. Soft cloud-like bokeh puffball nestled inside the corner (zero straight spoke lines)
      const scaleU = fullSpan / 175;
      const puffR = 46 * scaleU * (0.45 + 0.55 * grow);
      const coreGrad = ctx.createRadialGradient(8, 8, 2, 8, 8, puffR * 1.5);
      coreGrad.addColorStop(0, `rgba(${pal.speckRgb},${0.22 * grow})`);
      coreGrad.addColorStop(0.45, `rgba(${pal.hazeRgb},${0.1 * grow})`);
      coreGrad.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(8, 8, puffR * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Organic soft fluff tufts forming a dreamy out-of-focus silhouette
      const tuftRnd = mulberry32(seed + 53);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 15) * (Math.PI * 0.5) + (tuftRnd() - 0.5) * 0.08;
        const d = (14 + tuftRnd() * 22) * scaleU * (0.45 + 0.55 * grow);
        const tr = (6 + tuftRnd() * 8) * scaleU;
        const tx = 4 + Math.cos(ang) * d;
        const ty = 4 + Math.sin(ang) * d;
        const tg = ctx.createRadialGradient(tx, ty, 0, tx, ty, tr);
        tg.addColorStop(0, `rgba(${pal.speckRgb},${0.22 * grow})`);
        tg.addColorStop(0.55, `rgba(${pal.speckRgb},${0.08 * grow})`);
        tg.addColorStop(1, `rgba(${pal.speckRgb},0)`);
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Detached drifting mini dandelion seeds scattered gracefully along a curved breeze arc
      const driftRnd = mulberry32(seed + 193);
      const detachedCount = Math.max(4, Math.round(7 * scaleU));
      for (let i = 0; i < detachedCount; i++) {
        const dist = 42 + Math.pow(driftRnd(), 1.15) * (fullSpan * 0.68);
        const ang = 0.14 + driftRnd() * (Math.PI * 0.5 - 0.28);
        const rot = ang - Math.PI * 0.32 + (driftRnd() - 0.5) * 0.7;
        const sz = 2.6 + driftRnd() * 2.2;
        if (dist > span) continue;
        const x = Math.cos(ang) * dist;
        const y = Math.sin(ang) * dist;
        const near = 1 - clamp01(dist / span);
        const a = near * grow * 0.42;
        if (a < 0.02) continue;

        const bg = ctx.createRadialGradient(x, y, 0, x, y, sz * 2.4);
        bg.addColorStop(0, `rgba(${pal.speckRgb},${a * 0.45})`);
        bg.addColorStop(1, `rgba(${pal.speckRgb},0)`);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(x, y, sz * 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.strokeStyle = `rgb(${pal.accentRgb})`;
        ctx.fillStyle = `rgb(${pal.speckRgb})`;
        ctx.globalAlpha = clamp01(a);
        drawDandelionSeed(ctx, sz, a);
        ctx.restore();
      }

      // 3. Subtle sunlit air motes
      const moteRnd = mulberry32(seed + 419);
      const motes = Math.round(30 * scaleU);
      ctx.fillStyle = `rgb(${pal.speckRgb})`;
      for (let i = 0; i < motes; i++) {
        const d = Math.pow(moteRnd(), 1.4) * fullSpan * 0.92;
        const ang = moteRnd() * Math.PI * 0.5;
        const r = 0.6 + moteRnd() * 1.1;
        if (d > span) continue;
        const near = 1 - d / span;
        ctx.globalAlpha = clamp01(near * 0.26 * grow);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * d, Math.sin(ang) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function renderSingleCorner(ctx, ox, oy, sx, sy, scale, seed, grow, radius, presetId, themeMode) {
      const span = 175 * scale * (0.25 + 0.75 * grow);
      if (span <= 1) return;
      const clampedR = Math.max(1, Math.min(radius, span));
      const palGroup = CORNER_PALETTES[presetId] || CORNER_PALETTES['winter-snow'];
      const pal = themeMode === 'light' ? palGroup.light : palGroup.dark;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(sx, sy);

      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, span);
      grad.addColorStop(0, `rgba(${pal.hazeRgb},${pal.hazeA0 * grow})`);
      grad.addColorStop(0.45, `rgba(${pal.hazeRgb},${pal.hazeA1 * grow})`);
      grad.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, span, span);

      if (presetId === 'winter-snow') {
        const data = getWinterCornerData(seed, scale, clampedR);
        const maxAlpha = 0.35 * pal.speckScale * grow;
        if (maxAlpha > 0.002) {
          const buckets = Array.from({ length: 8 }, () => []);
          for (const sp of data.specks) {
            if (sp.d > span) continue;
            const b = Math.min(7, Math.floor((((1 - sp.d / span) * sp.baseAlpha * pal.speckScale * grow) / maxAlpha) * 8));
            buckets[b].push(sp);
          }
          ctx.fillStyle = `rgb(${pal.speckRgb})`;
          for (let b = 0; b < 8; b++) {
            const list = buckets[b];
            if (!list.length) continue;
            ctx.globalAlpha = clamp01(((b + 0.5) / 8) * maxAlpha);
            for (const sp of list) ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
          }
        }
        ctx.strokeStyle = `rgb(${pal.accentRgb})`;
        for (const f of data.ferns) {
          drawFrostFern(ctx, f.seed, f.x, f.y, f.a, f.len, 0, f.baseAlpha * pal.accentScale, clamp01(grow * 1.7 - (1 - f.near) * 0.7));
        }
      } else if (presetId === 'spring-sakura') {
        const baseRnd = mulberry32(seed + 17);
        const branches = scale > 0.6 ? 4 : 2;
        for (let i = 0; i < branches; i++) {
          const startEdge = i % 2 === 0;
          const bx = startEdge ? clampedR + baseRnd() * 42 * scale : 0;
          const by = startEdge ? 0 : clampedR + baseRnd() * 32 * scale;
          const ang = startEdge ? Math.PI * 0.42 + (baseRnd() - 0.5) * 0.45 : 0.35 + (baseRnd() - 0.5) * 0.45;
          const len = (36 + baseRnd() * 44) * Math.pow(scale, 0.7);
          const branchSeed = (seed * 131 + i * 409 + 19) | 0;
          drawBranchRecursive(ctx, branchSeed, bx, by, ang, len, 0, 0.34 * pal.accentScale, grow, pal, 'sakura');
        }
        const dustRnd = mulberry32(seed + 991);
        const fullSpan = 175 * scale;
        ctx.fillStyle = `rgb(${pal.speckRgb})`;
        const dots = Math.round(45 * scale);
        for (let i = 0; i < dots; i++) {
          const d = Math.pow(dustRnd(), 1.5) * fullSpan * 0.9;
          const a = dustRnd() * Math.PI * 0.5;
          const r = 0.9 + dustRnd() * 0.9;
          if (d > span) continue;
          ctx.globalAlpha = clamp01((1 - d / span) * 0.28 * grow);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (presetId === 'autumn-maple') {
        drawMapleCorner(ctx, seed, span, 175 * scale, grow, pal);
      } else if (presetId === 'spring-rain') {
        drawWaterDropsCorner(ctx, seed, span, 175 * scale, grow, pal, themeMode === 'light');
      } else if (presetId === 'spring-dandelion') {
        drawDandelionCorner(ctx, seed, span, 175 * scale, grow, pal);
      } else if (presetId === 'summer-firefly') {
        drawBokehOrGlowCorner(ctx, seed, span, 175 * scale, grow, pal, themeMode === 'light');
      } else if (presetId === 'summer-tide') {
        drawTideCorner(ctx, seed, span, 175 * scale, grow, pal);
      } else if (presetId === 'summer-meteor') {
        drawMeteorCorner(ctx, seed, span, 175 * scale, grow, pal, themeMode === 'light');
      } else if (presetId === 'autumn-ginkgo') {
        drawGinkgoFanCorner(ctx, seed, span, 175 * scale, grow, pal);
      } else if (presetId === 'autumn-lantern') {
        drawLanternCorner(ctx, seed, span, 175 * scale, grow, pal);
      } else if (presetId === 'winter-fireworks') {
        drawFireworksCorner(ctx, seed, span, 175 * scale, grow, pal);
      } else if (presetId === 'winter-lights') {
        drawLightsCorner(ctx, seed, span, 175 * scale, grow, pal);
      }

      ctx.globalAlpha = 1;
      const rimGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, span * 0.9);
      rimGrad.addColorStop(0, `rgba(${pal.rimRgb},${pal.rimAlpha * grow})`);
      rimGrad.addColorStop(1, `rgba(${pal.rimRgb},0)`);
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(span, 0.5);
      ctx.lineTo(clampedR, 0.5);
      ctx.arc(clampedR, clampedR, Math.max(0.5, clampedR - 0.5), -Math.PI / 2, Math.PI, true);
      ctx.lineTo(0.5, span);
      ctx.stroke();

      ctx.restore();
    }

    function renderCornerLayer({
      ctx,
      width,
      height,
      grow,
      topRightRadius = 20,
      bottomLeftRadius = 20,
      presetId = 'winter-snow',
      themeMode = 'dark',
    }) {
      ctx.clearRect(0, 0, width, height);
      if (grow < 0.01 || width <= 0 || height <= 0) return;
      const k = Math.min(1, (width * 0.92) / MAX_CORNER_SPAN);
      if (k <= 0) return;
      renderSingleCorner(ctx, width, 0, -1, 1, k, 7, grow, topRightRadius, presetId, themeMode);
      renderSingleCorner(ctx, 0, height, 1, -1, 0.36 * k, 23, grow, bottomLeftRadius, presetId, themeMode);
    }

    function drawMapleLeaf(ctx, size) {
      ctx.beginPath();
      ctx.moveTo(0, -size * 1.15);
      ctx.lineTo(size * 0.32, -size * 0.42);
      ctx.lineTo(size * 0.95, -size * 0.52);
      ctx.lineTo(size * 0.52, 0.02);
      ctx.lineTo(size * 0.82, size * 0.55);
      ctx.lineTo(size * 0.18, size * 0.38);
      ctx.lineTo(0, size * 0.92);
      ctx.lineTo(-size * 0.18, size * 0.38);
      ctx.lineTo(-size * 0.82, size * 0.55);
      ctx.lineTo(-size * 0.52, 0.02);
      ctx.lineTo(-size * 0.95, -size * 0.52);
      ctx.lineTo(-size * 0.32, -size * 0.42);
      ctx.closePath();
      ctx.fill();
    }

    function drawGinkgoLeaf(ctx, size) {
      ctx.beginPath();
      ctx.moveTo(0, size * 0.85);
      ctx.quadraticCurveTo(size * 0.15, size * 0.1, size * 0.95, -size * 0.38);
      ctx.quadraticCurveTo(size * 0.55, -size * 0.98, size * 0.08, -size * 0.62);
      ctx.lineTo(0, -size * 0.34);
      ctx.lineTo(-size * 0.08, -size * 0.62);
      ctx.quadraticCurveTo(-size * 0.55, -size * 0.98, -size * 0.95, -size * 0.38);
      ctx.quadraticCurveTo(-size * 0.15, size * 0.1, 0, size * 0.85);
      ctx.closePath();
      ctx.fill();
    }

    function drawDandelionSeed(ctx, size, alpha) {
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.9);
      ctx.lineTo(0, -size * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, size * 0.95, Math.max(0.7, size * 0.18), 0, Math.PI * 2);
      ctx.fill();
      for (let i = -3; i <= 3; i++) {
        const a = -Math.PI / 2 + i * 0.34;
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.35);
        ctx.lineTo(Math.cos(a) * size * 0.95, -size * 0.35 + Math.sin(a) * size * 0.85);
        ctx.stroke();
      }
      ctx.globalAlpha = clamp01(alpha * 0.35);
      ctx.beginPath();
      ctx.arc(0, -size * 0.85, size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    // END AGY corners

    // DSH's overlay anchor has zero height. Observe the owning card's border box,
    // not the editor or any of the controls. Only the decoration canvas is resized.
    function CornerLayer({ scene, level, dark, length = 0, preview = false }) {
      const ref = useRef(null), update = useRef(null)
      const target = targetGrowFromTextLen(length)
      useLayoutEffect(() => {
        const canvas = ref.current, win = canvas.ownerDocument.defaultView
        const card = preview ? canvas.parentElement : canvas.closest('[data-composer-card]')
        const ctx = canvas.getContext('2d')
        if (!card || !ctx) return
        let width = 0, height = 0, topRightRadius, bottomLeftRadius
        const doc = canvas.ownerDocument, queue = frameQueue(win, step)
        let grow, goal, start, from, last = 0
        function draw() {
          if (!width || !height || grow === undefined || doc.hidden) return
          renderCornerLayer({ ctx, width, height, grow, topRightRadius, bottomLeftRadius,
            presetId: cornerPresets[scene], themeMode: dark ? 'dark' : 'light' })
        }
        function settle() {
          queue.cancel()
          grow = goal
          draw()
        }
        function step(now) {
          last = now
          const t = clamp01((now - start) / (goal > from ? 460 : 240))
          grow = t === 1 ? goal : lerp(from, goal, easeOutCubic(t))
          draw()
          if (t < 1) queue.request(now + 1000 / 30)
        }
        update.current = next => {
          if (next === goal) return
          goal = next
          if (grow === undefined || level === 'still' || !width || !height || doc.hidden || !doc.hasFocus()) {
            settle()
          } else {
            start = win.performance.now(); from = grow
            // Retarget the pending paint instead of restarting the queue on every key.
            queue.request(last + 1000 / 30)
          }
        }
        const observer = new win.ResizeObserver(([entry]) => {
          const box = entry.borderBoxSize[0]
          width = box.inlineSize; height = box.blockSize
          const style = win.getComputedStyle(card)
          topRightRadius = parseFloat(style.borderTopRightRadius) || 0
          bottomLeftRadius = parseFloat(style.borderBottomLeftRadius) || 0
          canvas.style.borderRadius = style.borderRadius
          const ratio = min(2, win.devicePixelRatio || 1)
          const px = Math.round(width*ratio), py = Math.round(height*ratio)
          if (canvas.width !== px) canvas.width = px
          if (canvas.height !== py) canvas.height = py
          canvas.style.height = height + 'px'
          ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
          if (!width || !height) settle()
          else draw()
        })
        function blur() { if (grow !== goal) settle() }
        doc.addEventListener('visibilitychange', settle)
        win.addEventListener('blur', blur)
        observer.observe(card, { box: 'border-box' })
        return () => {
          doc.removeEventListener('visibilitychange', settle)
          win.removeEventListener('blur', blur)
          observer.disconnect(); queue.cancel(); update.current = null
        }
      }, [scene, dark, level, preview])
      useLayoutEffect(() => { update.current?.(target) }, [target, scene, dark, level, preview])
      return h('canvas', { ref, ...layerProps(scene, level), style: {
        position: 'absolute', inset: '0 0 auto', width: '100%', height: 0,
        pointerEvents: 'none', userSelect: 'none',
      } })
    }

    const entranceCss = `
      @keyframes sst-enter { from { opacity:0; } to { opacity:1; } }
      @media (prefers-reduced-motion: no-preference) {
        canvas[data-sst-enter] { animation:sst-enter 240ms ease-out; }
        /* DSH mounts a hidden composer while replaying a session. Start on reveal. */
        :is([data-phase="settling"], [data-content-phase="settling"], [data-sst-continuous]) canvas[data-sst-enter] { animation:none; }
      }
    `

    function Scenery({ useInput, scene, level, dark }) {
      const root = useRef(null), canvas = useRef(null), engine = useRef(null), previous = useRef(null)
      const length = useInput(s => s.draft.length)
      const sending = useInput(s => s.phase === 'sending')
      useLayoutEffect(() => {
        const doc = canvas.current.ownerDocument, clock = doc.defaultView.performance
        const prior = takePhase(doc, scene, clock.now())
        root.current.toggleAttribute('data-sst-continuous', !!prior?.continuous)
        const instance = animate(canvas.current, scene, dark, level, prior?.phase)
        engine.current = instance
        return () => {
          if (!instance) return
          handoffs.set(doc, { scene, phase: instance.phase, at: clock.now() })
          instance.dispose()
        }
      }, [scene, dark, level])
      useLayoutEffect(() => {
        const prev = previous.current
        engine.current?.input(length, sending && prev?.sending === false, !!prev && length !== prev.length)
        previous.current = { length, sending }
      }, [length, sending, scene, dark, level])
      return h('div', {
        ref: root, style: { display: 'contents' },
        // A cached composer can be shown again without remounting Scenery.
        onAnimationEnd(e) {
          if (e.animationName === 'sst-enter') e.currentTarget.setAttribute('data-sst-continuous', '')
        },
      },
        h('style', null, entranceCss), h(CornerLayer, { scene, level, dark, length }),
        h('canvas', { ref: canvas, ...layerProps(scene, level), style: {
          position: 'absolute', top: -32, left: 14, width: 'calc(100% - 28px)', height: 39,
          pointerEvents: 'none', userSelect: 'none',
          // Fade before reaching the adjacent task/queue row. Keep the rim crisp.
          maskImage: 'linear-gradient(transparent, rgb(0 0 0 / .12) 49%, rgb(0 0 0 / .5) 62%, black 73%)',
        } }))
    }

    function Preview({ scene, dark }) {
      const ref = useRef(null)
      useLayoutEffect(() => {
        const c = ref.current.getContext('2d')
        if (!c) return
        c.setTransform(2,0,0,2,0,0)
        paint(c, 86, 29, scene, dark, 1.3, false, 0, 1, true)
      }, [scene, dark])
      return h('canvas', { ref, width: 172, height: 58, 'aria-hidden': true })
    }

    function LivePreview({ scene, dark, level }) {
      const ref = useRef(null)
      useLayoutEffect(() => {
        const instance = animate(ref.current, scene, dark, level)
        return () => instance?.dispose()
      }, [scene, dark, level])
      return h('canvas', { ref, className: 'sst-live', ...layerProps(scene, level) })
    }

    const css = `
      ${entranceCss}
      .sst-panel { color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.5; min-width:0; }
      .sst-panel .sst-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      .sst-panel strong { margin-inline-end:auto; font-size:14px; font-weight:600; }
      .sst-panel .sst-status { display:grid; position:relative; place-items:center; min-height:70px; padding:0 14px;
        background:var(--dsw-alias-bg-layer-1); border-radius:16px; font-size:13px; color:var(--dsw-alias-label-primary); }
      .sst-panel .sst-live { display:block; width:calc(100% - 28px); height:44px; margin:0 14px -7px; pointer-events:none; position:relative; z-index:1; }
      .sst-panel .sst-resume { display:flex; align-items:center; color:var(--dsw-alias-label-secondary); }
      .sst-panel button { font:inherit; color:inherit; cursor:pointer; border:1px solid var(--dsw-alias-border-l1);
        background:var(--dsw-alias-bg-layer-1); border-radius:9px; box-sizing:border-box; min-height:32px; padding:4px 10px; }
      .sst-panel .sst-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin:10px 0 16px; }
      .sst-panel .sst-grid button { position:relative; min-width:0; padding:5px 3px 7px; overflow-wrap:anywhere; }
      .sst-panel button canvas { display:block; width:min(100%,86px); height:29px; margin:0 auto 3px; pointer-events:none; }
      @media (hover:hover) { .sst-panel button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); } }
      .sst-panel button[aria-pressed=true] { border-color:var(--dsw-alias-brand-primary); font-weight:600;
        background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent); }
      .sst-panel .sst-grid button[aria-pressed=true]::after { position:absolute; content:'✓'; top:2px; right:6px; color:var(--dsw-alias-brand-primary); }
      .sst-panel button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .sst-panel button:disabled { opacity:.5; cursor:default; }
      .sst-panel .sst-foot { border-top:1px solid var(--dsw-alias-border-l1); padding-top:14px; }
      .sst-panel small { display:block; margin-top:8px; font-size:12px; color:var(--dsw-alias-label-secondary); }
      .sst-panel small[role=alert] { color:var(--dsw-alias-state-error-primary); }
      @media (pointer:coarse) { .sst-panel button { min-height:44px; } }
    `

    function Picker({ prefs, state, scene, level, dark, reduced, t }) {
      const label = scene === 'off' ? t('disabled') : t(state.scene === 'auto' ? 'auto' : 'fixed') + ' · ' + t(scene)
      const option = (name, field, active, ...children) => h('button', {
        key: name, type: 'button', 'aria-pressed': active,
        onClick: () => prefs.save({ [field]: name }), disabled: field === 'level' && scene === 'off',
      }, ...children, t(name))
      return h('section', { className: 'sst-panel', 'aria-label': t('title') }, h('style', null, css),
        h('div', { className: 'sst-row' }, h('strong', null, t('title')),
          option('auto', 'scene', state.scene === 'auto'), option('off', 'scene', scene === 'off')),
        scene === 'off' ? h('div', { className: 'sst-live sst-resume' }, t('resume')) : h(LivePreview, { scene, level, dark }),
        h('div', { className: 'sst-status', role: 'status' },
          scene !== 'off' && h(CornerLayer, { scene, level, dark, preview: true }),
          h('span', { style: { position: 'relative' } }, label)),
        h('div', { className: 'sst-grid', role: 'group', 'aria-label': t('fixed'), onKeyDown: e => {
          const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 3, ArrowUp: -3 }[e.key]
          if (!step) return
          e.preventDefault()
          const buttons = Array.from(e.currentTarget.children)
          buttons[(buttons.indexOf(e.target)+step+buttons.length)%buttons.length].focus()
        } }, scenes.map(name => option(name, 'scene', state.scene === name, h(Preview, { scene: name, dark })))),
        h('div', { className: 'sst-row sst-foot', role: 'group', 'aria-label': t('motion') }, h('strong', null, t('motion')),
          reduced ? h('span', null, t('reduced')) : levels.map(name => option(name, 'level', state.level === name))),
        state.temporary ? h('small', { role: 'alert' }, t('temporary')) : h('small', null, t('hint')))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const prefs = preferences(window)
        ctx.effect(prefs.start)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }))
        function useView(props) {
          const state = useSyncExternalStore(prefs.subscribe, prefs.get)
          const dark = props.useTheme(s => s.active.colorScheme === 'dark')
          const reduced = props.useMediaQuery('(prefers-reduced-motion: reduce)')
          return resolveView(state, dark, reduced)
        }
        function Overlay(props) {
          const view = useView(props)
          return view.scene === 'off' ? null : h(Scenery, { ...view, useInput: props.useInput, key: props.sessionId })
        }
        function RimClearance() {
          const state = useSyncExternalStore(prefs.subscribe, prefs.get)
          // One extra stack gap plus this spacer gives the artwork 8px more headroom.
          return state.scene === 'off' ? null : h('div', { 'aria-hidden': true, style: {
            height: 'max(0px, calc(8px - var(--dsh-composer-stack-gap, 6px)))',
            flex: 'none', pointerEvents: 'none',
          } })
        }
        function ConfigPage(props) {
          const view = useView(props)
          return props.view === 'summary' ? props.t(view.scene === 'off' ? 'disabled' : view.scene)
            : h(Picker, { ...view, prefs, t: props.t })
        }
        ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay', id: 'seasonal-touches', order: -5,
        }, Overlay))
        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'seasonal-touches-clearance', order: 1000,
        }, RimClearance))
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config', key: '@local/seasonal-touches', locale: NS,
        }, ConfigPage))
      },
    }
  },
})
