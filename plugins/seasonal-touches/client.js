window.__ModuleLoader__.load({
  id: '@local/seasonal-touches',
  factory(require) {
    const { createElement: h, useLayoutEffect, useRef, useState, useSyncExternalStore } = require('react')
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
      previewSend: '模拟发送', playing: '模拟中…', previewHint: '仅在本地预览，不会发送消息或保存文字。',
      tryText: '在这里输入文字，试试点缀的变化…', testLabel: '预览测试文本',
      previewStill: '选择「轻柔」或「活泼」即可模拟发送。',
      temporary: '无法保存，仅本页生效', sakura: '樱花落英', rain: '春雨露珠', seeds: '蒲公英絮',
      meteor: '盛夏星空', tide: '夏日潮汐', firefly: '夏夜萤火', maple: '红枫落叶', ginkgo: '银杏金雨',
      lantern: '秋夜天灯', snow: '冬日初雪', fireworks: '跨年烟火', lights: '檐下灯串',
    }
    const en = {
      title: 'Composer decoration', auto: 'Monthly', off: 'Turn off', disabled: 'Off', motion: 'Motion',
      fixed: 'Fixed scene', hint: 'Changes apply immediately and are saved on this client.', resume: 'Select a scene or Monthly to resume.',
      still: 'Still', soft: 'Gentle', lively: 'Lively', reduced: 'Reduced motion is on',
      previewSend: 'Simulate send', playing: 'Playing…', previewHint: 'Local preview only. Text is never sent or saved.',
      tryText: 'Type here to see the decoration react…', testLabel: 'Preview text',
      previewStill: 'Select Gentle or Lively to simulate sending.',
      temporary: 'Not saved · this page only', sakura: 'Sakura', rain: 'Spring Rain', seeds: 'Dandelion',
      meteor: 'Starry Night', tide: 'Summer Tide', firefly: 'Fireflies', maple: 'Maple', ginkgo: 'Ginkgo',
      lantern: 'Sky Lanterns', snow: 'First Snow', fireworks: 'Fireworks', lights: 'Fairy Lights',
    }

    const { min, max } = Math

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
        advance(dt, now)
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

    // BEGIN AGY seasonal engine: Copyright (c) 2026 L-yifan, MIT (LICENSE.agy-seasonal-touches).
    // https://github.com/L-yifan/agy-seasonal-touches/blob/main/src/seasonal-engine.js
    // Full pure Canvas 2D engine: palettes, corner underlay renderer, shape helpers & 12 top-overlay engines.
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

    function sizeCanvasDpr(canvas, width, height) {
      const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      const w = Math.max(0, width);
      const h = Math.max(0, height);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return ctx;
    }

    function computeCornerDrop(x, totalW, r = 26) {
      const dist = Math.min(x, totalW - 1 - x);
      if (dist >= r) return 0;
      const dx = r - dist;
      return r - Math.sqrt(Math.max(0, r * r - dx * dx));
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
          hazeRgb: '132,174,218', hazeA0: 0.12, hazeA1: 0.045,
          speckRgb: '104,148,196', speckScale: 0.76,
          accentRgb: '92,138,188', accentScale: 0.9,
          rimRgb: '122,166,214', rimAlpha: 0.34,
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

    // =========================================================================
    // SHAPE DRAWING HELPERS
    // =========================================================================

    function drawSakuraPetal(ctx, size) {
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.bezierCurveTo(size * 0.95, -size * 0.75, size * 0.85, size * 0.55, 0, size * 0.95);
      ctx.bezierCurveTo(-size * 0.85, size * 0.55, -size * 0.95, -size * 0.75, 0, -size);
      ctx.fill();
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

    // =========================================================================
    // TOP OVERLAY ENGINES (Smooth landing + Season-tailored typing fade-out)
    // =========================================================================

    // 1. WINTER SNOW: Official-faithful heightmap + gentle typing melt & snow-puff
    function createWinterSnowTopEngine() {
      const rnd = mulberry32(5);
      const flakes = [];
      const puffs = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let driftH = new Float32Array(0);
      let cornerY = new Float32Array(0);
      let pathDirty = true;
      let driftPath = null;
      let cachedGrad = null;
      let cachedGradKey = '';

      function resetFlake(f, fromTop) {
        f.x = rnd() * W;
        f.y = fromTop ? -4 : rnd() * Math.max(1, ledge.y);
        f.vy = 13 + rnd() * 16;
        f.r = 0.6 + rnd();
        f.a = 0.35 + rnd() * 0.5;
        f.sw = 0.6 + rnd() * 1.2;
        f.ph = rnd() * Math.PI * 2;
        return f;
      }

      function emitPuffs(count, retainRatio) {
        const n = driftH.length;
        if (n <= 24) return;
        for (let i = 0; i < n; i++) driftH[i] *= retainRatio;
        pathDirty = true;
        for (let i = 0; i < count && puffs.length < 120; i++) {
          const idx = 12 + Math.floor(rnd() * (n - 24));
          puffs.push({
            x: ledge.x + idx,
            y: ledge.y + cornerY[idx] - 2,
            vx: (rnd() - 0.5) * 42,
            vy: -(8 + rnd() * 26),
            life: 0,
            max: 0.65 + rnd() * 0.55,
            r: 0.7 + rnd() * 0.9,
          });
        }
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== driftH.length) {
            driftH = new Float32Array(n);
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) {
              const fade = clamp01((Math.min(i, n - 1 - i) - 16) / 22);
              driftH[i] = Math.max(0.3, 1.6 + 1.1 * Math.sin(i * 0.045 + 1) + 0.7 * Math.sin(i * 0.13 + 4) + 0.4 * Math.sin(i * 0.31)) * fade;
              cornerY[i] = computeCornerDrop(i, n, 26);
            }
          }
          pathDirty = true;
          if (flakes.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < 34; i++) flakes.push(resetFlake({}, false));
          }
        },
        triggerType(presence) {
          // Gentle shed scaled by remaining snow
          if (presence > 0.15) emitPuffs(4, 0.84);
        },
        triggerSend() {
          emitPuffs(20, 0.05);
        },
        hasActiveBurst() {
          return puffs.length > 0;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          const n = driftH.length;
          ctx.clearRect(0, 0, W, H);
          if (W <= 0 || H <= 0 || n <= 32) return;

          const pal = themeMode === 'light'
            ? {
                flakeRgb: '110,162,218', flakeA: 0.85,
                puffRgb: '92,152,216', puffA: 0.78,
                top: 'rgba(235,245,255,0.98)', bottom: 'rgba(168,204,240,0.92)',
                stroke: 'rgba(92,152,216,0.38)',
              }
            : {
                flakeRgb: '255,255,255', flakeA: 1,
                puffRgb: '255,255,255', puffA: 0.85,
                top: 'rgba(255,255,255,0.98)', bottom: 'rgba(206,224,246,0.95)',
                stroke: null,
              };

          // Smoothly thin drift height toward presence cap as user types more
          const capScale = 0.08 + 0.92 * presence;
          if (dt > 0) {
            let melted = false;
            for (let i = 16; i < n - 16; i++) {
              const maxAllowed = 5.5 * clamp01((Math.min(i, n - 1 - i) - 16) / 22) * capScale;
              if (driftH[i] > maxAllowed) {
                driftH[i] = lerp(driftH[i], maxAllowed, Math.min(1, dt * 2.2));
                melted = true;
              }
            }
            if (melted) pathDirty = true;
          }

          ctx.fillStyle = `rgb(${pal.flakeRgb})`;
          for (let idxF = 0; idxF < flakes.length; idxF++) {
            const f = flakes[idxF];
            if (dt > 0) {
              const prevY = f.y;
              f.y += f.vy * dt;
              f.x += Math.sin(nowSec * f.sw + f.ph) * 7 * dt;
              const lx = Math.round(f.x - ledge.x);
              if (lx > 8 && lx < n - 8) {
                const surfY = ledge.y + cornerY[lx] - driftH[lx];
                if (prevY < surfY && f.y >= surfY) {
                  if (presence > 0.25) {
                    let changed = false;
                    for (let d = -5; d <= 5; d++) {
                      const idx = lx + d;
                      if (idx >= 0 && idx < n) {
                        const maxH = 5.5 * clamp01((Math.min(idx, n - 1 - idx) - 16) / 22) * capScale;
                        const nextH = Math.min(maxH, driftH[idx] + 0.26 * f.r * Math.exp(-(d * d) / 8));
                        if (nextH > driftH[idx]) {
                          driftH[idx] = nextH;
                          changed = true;
                        }
                      }
                    }
                    if (changed) pathDirty = true;
                  }
                  resetFlake(f, true);
                  continue;
                }
              }
              if (f.y > H + 4) resetFlake(f, true);
            }
            // Fewer flakes visible as typing grows
            const densityVis = clamp01((presence * flakes.length - idxF) * 0.45 + 0.15);
            const alpha = f.a * pal.flakeA * densityVis * clamp01(f.y / 22) * (f.y > ledge.y + 4 ? clamp01(1 - (f.y - (ledge.y + 4)) / 18) : 1);
            if (alpha > 0.01) {
              ctx.globalAlpha = clamp01(alpha);
              ctx.beginPath();
              ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          if (puffs.length > 0) {
            ctx.fillStyle = `rgb(${pal.puffRgb})`;
            for (let i = puffs.length - 1; i >= 0; i--) {
              const p = puffs[i];
              p.life += dt;
              if (p.life > p.max) {
                puffs.splice(i, 1);
                continue;
              }
              p.vy += 68 * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              ctx.globalAlpha = clamp01(pal.puffA * (1 - p.life / p.max));
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          const ridgeAlpha = clamp01(0.08 + 0.92 * presence);
          ctx.globalAlpha = ridgeAlpha;
          if (pathDirty || !driftPath) {
            const p = new (ctx.canvas?.ownerDocument?.defaultView?.Path2D ?? Path2D)();
            p.moveTo(ledge.x + 16, ledge.y + cornerY[16] + 0.6);
            for (let i = 16; i < n - 16; i++) p.lineTo(ledge.x + i, ledge.y + cornerY[i] - driftH[i]);
            for (let i = n - 17; i >= 16; i--) p.lineTo(ledge.x + i, ledge.y + cornerY[i] + 0.6);
            p.closePath();
            driftPath = p;
            pathDirty = false;
          }
          const gradKey = `${themeMode}:${ledge.y}`;
          if (!cachedGrad || cachedGradKey !== gradKey) {
            const g = ctx.createLinearGradient(0, ledge.y - 6, 0, ledge.y + 3);
            g.addColorStop(0, pal.top);
            g.addColorStop(1, pal.bottom);
            cachedGrad = g;
            cachedGradKey = gradKey;
          }
          ctx.fillStyle = cachedGrad;
          ctx.fill(driftPath);
          if (pal.stroke) {
            ctx.strokeStyle = pal.stroke;
            ctx.lineWidth = 0.75;
            ctx.stroke(driftPath);
          }
          ctx.globalAlpha = 1;
        },
      };
    }

    // 2. FALLING BOTANICALS (Sakura, Maple, Ginkgo, Osmanthus)
    // Physical ledge mound (accumulated soft petal/leaf drift) + smooth-landing individual leaves on top.
    function createFallingBotanicalEngine(presetId) {
      const rnd = mulberry32(presetId.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 11));
      const particles = [];
      const settled = []; // states: 'landing' | 'resting' | 'fading' | 'lifting'
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      let moundH = new Float32Array(0);
      let moundDirty = true;
      let moundPath = null;
      let breezeGust = 0;

      const cfg = {
        'spring-sakura': {
          count: 20, maxSettled: 26, speedMin: 10, speedMax: 19, wind: 7,
          sizeMin: 2.3, sizeMax: 4.0, maxMound: 3.4,
          darkColors: ['255,212,228', '255,190,214', '255,232,240'],
          lightColors: ['234,126,164', '220,104,146', '242,158,188'],
          moundDark: ['rgba(255,214,230,0.58)', 'rgba(242,174,202,0.32)'],
          moundLight: ['rgba(236,142,176,0.52)', 'rgba(214,104,146,0.28)'],
          draw: drawSakuraPetal,
        },
        'autumn-maple': {
          count: 16, maxSettled: 22, speedMin: 11, speedMax: 21, wind: 9,
          sizeMin: 3.1, sizeMax: 4.9, maxMound: 3.8,
          darkColors: ['238,104,68', '248,148,74', '214,76,58', '244,178,86'],
          lightColors: ['204,68,38', '218,108,42', '178,52,36', '202,134,38'],
          moundDark: ['rgba(242,126,74,0.54)', 'rgba(196,74,46,0.32)'],
          moundLight: ['rgba(214,96,46,0.48)', 'rgba(176,62,32,0.28)'],
          draw: drawMapleLeaf,
        },
        'autumn-ginkgo': {
          count: 18, maxSettled: 24, speedMin: 10, speedMax: 19, wind: 6.5,
          sizeMin: 2.9, sizeMax: 4.6, maxMound: 3.5,
          darkColors: ['250,210,88', '242,188,62', '255,228,132'],
          lightColors: ['214,158,24', '196,138,18', '224,178,48'],
          moundDark: ['rgba(250,212,92,0.56)', 'rgba(222,168,46,0.32)'],
          moundLight: ['rgba(218,164,32,0.5)', 'rgba(186,132,18,0.28)'],
          draw: drawGinkgoLeaf,
        },
      }[presetId];

      function spawnParticle(p, fromTop) {
        p.x = rnd() * W;
        p.y = fromTop ? -8 - rnd() * 18 : rnd() * Math.max(1, ledge.y - 6);
        p.vy = cfg.speedMin + rnd() * (cfg.speedMax - cfg.speedMin);
        p.vx = cfg.wind * (0.4 + rnd() * 0.8);
        p.size = cfg.sizeMin + rnd() * (cfg.sizeMax - cfg.sizeMin);
        p.rot = rnd() * Math.PI * 2;
        p.rotSpeed = (rnd() - 0.5) * 2.1;
        p.flipPh = rnd() * Math.PI * 2;
        p.flipSpd = 1.4 + rnd() * 1.9;
        p.swayPh = rnd() * Math.PI * 2;
        p.swaySpd = 0.7 + rnd() * 1.2;
        p.colorIdx = Math.floor(rnd() * cfg.darkColors.length);
        p.alpha = 0.55 + rnd() * 0.4;
        return p;
      }

      function seedInitialSettled() {
        settled.length = 0;
        const n = cornerY.length;
        if (n <= 44) return;
        for (let i = 0; i < n; i++) {
          const edgeFade = clamp01((Math.min(i, n - 1 - i) - 18) / 26);
          moundH[i] = Math.max(0.2, 0.9 + 0.65 * Math.sin(i * 0.055 + 1.2) + 0.45 * Math.sin(i * 0.14 + 3.1)) * edgeFade;
        }
        moundDirty = true;
        const initial = Math.floor(cfg.maxSettled * 0.5);
        for (let i = 0; i < initial; i++) {
          const lx = 22 + rnd() * (n - 44);
          const ix = Math.floor(lx);
          const yOff = -(moundH[ix] || 0) - rnd() * 1.0;
          const cy = cornerY[ix] || 0;
          const restRot = (rnd() - 0.5) * 0.9;
          const restScaleY = 0.5 + rnd() * 0.26;
          settled.push({
            state: 'resting',
            x: ledge.x + lx,
            y: ledge.y + cy + yOff,
            startX: ledge.x + lx,
            startY: ledge.y + cy + yOff,
            targetX: ledge.x + lx,
            targetY: ledge.y + cy + yOff,
            rot: restRot,
            startRot: restRot,
            targetRot: restRot,
            scaleY: restScaleY,
            startScaleY: restScaleY,
            targetScaleY: restScaleY,
            size: cfg.sizeMin + rnd() * (cfg.sizeMax - cfg.sizeMin) * 0.88,
            colorIdx: Math.floor(rnd() * cfg.darkColors.length),
            alpha: 0.72 + rnd() * 0.24,
            t: 1,
            dur: 0.45,
            vx: 0,
            vy: 0,
            rotSpeed: 0,
          });
        }
      }

      function liftOneItem(item, strong) {
        item.state = 'lifting';
        item.t = 0;
        if (presetId === 'spring-sakura') {
          // Sakura: ultra-lightweight petals spiral gracefully upward like sakura-fubuki
          item.dur = strong ? 1.15 + rnd() * 0.65 : 1.05 + rnd() * 0.55;
          item.vx = (rnd() - 0.5) * (strong ? 26 : 16);
          item.vy = -(strong ? 22 + rnd() * 30 : 12 + rnd() * 18);
          item.swirlPh = rnd() * Math.PI * 2;
          item.swirlAmp = strong ? 26 : 16;
          item.rotSpeed = (rnd() < 0.5 ? -1 : 1) * (3.4 + rnd() * 3.0);
          item.motionType = 'swirl';
        } else if (presetId === 'autumn-maple') {
          // Maple: heavier crisp leaves skim & tumble laterally off the ledge edge
          item.dur = strong ? 0.85 + rnd() * 0.45 : 0.78 + rnd() * 0.42;
          const dir = item.x < W * 0.5 ? -1 : 1;
          item.vx = dir * (strong ? 42 + rnd() * 54 : 22 + rnd() * 28);
          item.vy = -(strong ? 5 + rnd() * 8 : 2 + rnd() * 4);
          item.rotSpeed = dir * (4.2 + rnd() * 3.8);
          item.motionType = 'skim';
        } else {
          // Ginkgo: gentle floating glide
          item.dur = strong ? 0.95 + rnd() * 0.6 : 0.88 + rnd() * 0.5;
          item.vx = strong ? 22 + rnd() * 42 : 12 + rnd() * 22;
          item.vy = -(strong ? 12 + rnd() * 22 : 6 + rnd() * 12);
          item.rotSpeed = (rnd() - 0.5) * (strong ? 4.8 : 2.8);
          item.motionType = 'glide';
        }
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            moundH = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
            seedInitialSettled();
          }
          if (particles.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < cfg.count; i++) particles.push(spawnParticle({}, false));
          }
        },
        triggerType() {
          breezeGust = Math.min(1, breezeGust + 0.35);
          // Gently stir 1 resting petal/leaf off the top edge using this preset's signature motion
          const resting = settled.filter((s) => s.state === 'resting');
          if (resting.length > 3 && rnd() < 0.65) {
            liftOneItem(resting[Math.floor(rnd() * resting.length)], false);
          }
        },
        triggerSend() {
          breezeGust = 1.6;
          for (let i = 0; i < moundH.length; i++) moundH[i] *= 0.1;
          moundDirty = true;
          for (const s of settled) {
            if (s.state === 'resting' || s.state === 'landing') liftOneItem(s, true);
          }
        },
        hasActiveBurst() {
          return breezeGust > 0.05 || settled.some((s) => s.state === 'landing' || s.state === 'lifting');
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;
          const colors = themeMode === 'light' ? cfg.lightColors : cfg.darkColors;
          const moundCols = themeMode === 'light' ? cfg.moundLight : cfg.moundDark;

          if (dt > 0) {
            breezeGust = Math.max(0, breezeGust - dt * 1.4);

            // Thin accumulated petal/leaf mound smoothly as typing presence decreases
            let changed = false;
            for (let i = 16; i < n - 16; i++) {
              const edgeFade = clamp01((Math.min(i, n - 1 - i) - 18) / 26);
              const cap = cfg.maxMound * edgeFade * (0.06 + 0.94 * presence);
              if (moundH[i] > cap) {
                moundH[i] = lerp(moundH[i], cap, Math.min(1, dt * 2.2));
                changed = true;
              }
            }
            if (changed) moundDirty = true;

            const targetMax = Math.round(cfg.maxSettled * Math.pow(presence, 1.15));
            const activeResting = settled.filter((s) => s.state === 'resting' || s.state === 'landing');
            if (activeResting.length > targetMax) {
              const toLift = Math.min(2, activeResting.length - targetMax);
              for (let k = 0; k < toLift; k++) liftOneItem(activeResting[k], false);
            }
          }

          // 0. Accumulated soft botanical mound along top edge
          if (presence > 0.06) {
            if (moundDirty || !moundPath) {
              const p = new (ctx.canvas?.ownerDocument?.defaultView?.Path2D ?? Path2D)();
              p.moveTo(ledge.x + 18, ledge.y + cornerY[18] + 0.5);
              for (let i = 18; i < n - 18; i += 2) p.lineTo(ledge.x + i, ledge.y + cornerY[i] - moundH[i]);
              for (let i = n - 19; i >= 18; i -= 2) p.lineTo(ledge.x + i, ledge.y + cornerY[i] + 0.5);
              p.closePath();
              moundPath = p;
              moundDirty = false;
            }
            const mg = ctx.createLinearGradient(0, ledge.y - cfg.maxMound - 1, 0, ledge.y + 2);
            mg.addColorStop(0, moundCols[0]);
            mg.addColorStop(1, moundCols[1]);
            ctx.globalAlpha = clamp01(presence);
            ctx.fillStyle = mg;
            ctx.fill(moundPath);
            ctx.globalAlpha = 1;
          }

          // 1. Settled individual petals / leaves
          for (let i = settled.length - 1; i >= 0; i--) {
            const s = settled[i];
            if (dt > 0) {
              if (s.state === 'landing') {
                s.t += dt / s.dur;
                const k = easeOutCubic(s.t);
                s.x = lerp(s.startX, s.targetX, k);
                s.y = lerp(s.startY, s.targetY, k);
                s.rot = lerp(s.startRot, s.targetRot, k);
                s.scaleY = lerp(s.startScaleY, s.targetScaleY, k);
                if (s.t >= 1) s.state = 'resting';
              } else if (s.state === 'fading') {
                s.t += dt / s.dur;
                if (s.t >= 1) {
                  settled.splice(i, 1);
                  continue;
                }
              } else if (s.state === 'lifting') {
                s.t += dt / s.dur;
                if (s.t >= 1) {
                  settled.splice(i, 1);
                  continue;
                }
                if (s.motionType === 'swirl') {
                  // Sakura upward spiral vortex
                  s.x += (s.vx + Math.sin(nowSec * 5.2 + (s.swirlPh || 0)) * (s.swirlAmp || 18)) * dt;
                  s.y += s.vy * dt;
                  s.vy *= 1 - 0.35 * dt;
                } else if (s.motionType === 'skim') {
                  // Maple crisp lateral skim & drop off the edge
                  s.vx *= 1 + 0.35 * dt;
                  s.vy += 38 * dt;
                  s.x += s.vx * dt;
                  s.y += s.vy * dt;
                } else {
                  s.vx += 14 * dt;
                  s.vy += (6 + Math.sin(nowSec * 3 + i) * 10) * dt;
                  s.x += s.vx * dt;
                  s.y += s.vy * dt;
                }
                s.rot += s.rotSpeed * dt;
                s.scaleY = lerp(s.scaleY, 0.85, Math.min(1, dt * 3));
              }
            }

            let drawAlpha = s.alpha;
            if (s.state === 'fading') drawAlpha *= 1 - clamp01(s.t);
            else if (s.state === 'lifting') drawAlpha *= 1 - easeOutCubic(s.t);

            if (drawAlpha < 0.015) continue;
            ctx.save();
            ctx.translate(s.x, s.y);
            ctx.rotate(s.rot);
            ctx.scale(1, s.scaleY);
            ctx.fillStyle = `rgb(${colors[s.colorIdx % colors.length]})`;
            ctx.globalAlpha = clamp01(drawAlpha);
            cfg.draw(ctx, s.size);
            ctx.restore();
          }

          // 2. Drifting airborne petals / leaves
          const extraWind = breezeGust * 26;
          for (let idx = 0; idx < particles.length; idx++) {
            const p = particles[idx];
            const flip = 0.35 + 0.65 * Math.abs(Math.cos(nowSec * p.flipSpd + p.flipPh));
            if (dt > 0) {
              const prevY = p.y;
              const swayX = Math.sin(nowSec * p.swaySpd + p.swayPh) * 13;
              const curVx = p.vx + swayX + extraWind;
              p.x += curVx * dt;
              p.y += p.vy * dt;
              p.rot += (p.rotSpeed + breezeGust * 1.2) * dt;
              if (p.x > W + 12) p.x = -10;
              if (p.x < -12) p.x = W + 10;

              const lx = Math.round(p.x - ledge.x);
              if (lx > 18 && lx < n - 18) {
                const surfY = ledge.y + cornerY[lx] - moundH[lx];
                if (prevY < surfY && p.y >= surfY) {
                  const targetMax = Math.round(cfg.maxSettled * Math.pow(presence, 1.15));
                  if (presence > 0.18 && targetMax > 0) {
                    // Gently build up soft mound at impact site
                    for (let d = -8; d <= 8; d++) {
                      const mi = lx + d;
                      if (mi >= 18 && mi < n - 18) {
                        const edgeFade = clamp01((Math.min(mi, n - 1 - mi) - 18) / 26);
                        const cap = cfg.maxMound * edgeFade * presence;
                        const nextH = Math.min(cap, moundH[mi] + 0.18 * Math.exp(-(d * d) / 18));
                        if (nextH > moundH[mi]) {
                          moundH[mi] = nextH;
                          moundDirty = true;
                        }
                      }
                    }

                    const slideX = Math.max(-8, Math.min(8, curVx * 0.22));
                    const finalLx = Math.max(18, Math.min(n - 19, Math.round(lx + slideX)));
                    const finalY = ledge.y + cornerY[finalLx] - moundH[finalLx] - rnd() * 0.9;
                    const nearestFlatRot = Math.round(p.rot / Math.PI) * Math.PI + (rnd() - 0.5) * 0.65;

                    const restingList = settled.filter((s) => s.state === 'resting');
                    if (restingList.length >= targetMax && restingList[0]) {
                      restingList[0].state = 'fading';
                      restingList[0].t = 0;
                      restingList[0].dur = 0.85;
                    }

                    settled.push({
                      state: 'landing',
                      x: p.x,
                      y: surfY - 0.5,
                      startX: p.x,
                      startY: surfY - 0.5,
                      targetX: ledge.x + finalLx,
                      targetY: finalY,
                      rot: p.rot,
                      startRot: p.rot,
                      targetRot: nearestFlatRot,
                      scaleY: flip,
                      startScaleY: flip,
                      targetScaleY: 0.48 + rnd() * 0.26,
                      size: p.size,
                      colorIdx: p.colorIdx,
                      alpha: Math.min(0.95, p.alpha + 0.15),
                      t: 0,
                      dur: 0.42 + rnd() * 0.18,
                      vx: 0,
                      vy: 0,
                      rotSpeed: 0,
                    });
                  }
                  spawnParticle(p, true);
                  continue;
                }
              }
              if (p.y > H + 10) spawnParticle(p, true);
            }

            const densityVis = clamp01((presence * particles.length - idx) * 0.5 + 0.1);
            const edgeFade = clamp01(p.y / 22) * (p.y > ledge.y + 4 ? clamp01(1 - (p.y - (ledge.y + 4)) / 18) : 1);
            const a = p.alpha * densityVis * edgeFade;
            if (a < 0.015) continue;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, flip);
            ctx.fillStyle = `rgb(${colors[p.colorIdx % colors.length]})`;
            ctx.globalAlpha = clamp01(a);
            cfg.draw(ctx, p.size);
            ctx.restore();
          }
        },
      };
    }

    // 3. RAIN & PHYSICAL WATER POOLING (Spring Rain, Summer Storm)
    // Real 1D shallow-water pooling on the composer top ledge:
    // - Raindrops accumulate a translucent glossy puddle ridge (heightmap + surface tension meniscus)
    // - Impacts excite traveling 1D wave ripples along the water surface + micro splashes
    // - Heavy pooling forms hanging surface-tension droplets along the rim that occasionally drip down
    // - Typing gradually eases the rain and smoothly evaporates the pooled water
    function createRainEngine(presetId) {
      const heavy = presetId === 'summer-storm';
      const rnd = mulberry32(heavy ? 313 : 197);
      const drops = [];
      const ripples = [];
      const splashes = [];
      const hangs = []; // hanging surface-tension droplets along bottom of water rim
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      // 1D water simulation grid (sampled every 4px for smooth & cheap wave propagation)
      const STEP = 4;
      let gridN = 0;
      let poolH = new Float32Array(0); // base water thickness (0 .. maxPool)
      let waveY = new Float32Array(0); // dynamic surface ripple displacement
      let waveV = new Float32Array(0); // wave vertical velocity
      const maxPool = heavy ? 5.6 : 4.8;
      const windAngle = heavy ? -0.22 : -0.13;

      function spawnDrop(d, fromTop) {
        const depth = 0.55 + rnd() * 0.45;
        d.depth = depth;
        d.x = rnd() * (W + 40) - 20;
        d.y = fromTop ? -12 - rnd() * 26 : rnd() * Math.max(1, ledge.y);
        d.vy = ((heavy ? 178 : 108) + rnd() * (heavy ? 80 : 46)) * (0.72 + 0.35 * depth);
        d.len = ((heavy ? 12 : 9) + rnd() * (heavy ? 9 : 7)) * depth;
        d.a = ((heavy ? 0.34 : 0.28) + rnd() * 0.32) * (0.62 + 0.38 * depth);
        return d;
      }

      function initWaterGrid(n) {
        gridN = Math.max(8, Math.ceil(n / STEP));
        poolH = new Float32Array(gridN);
        waveY = new Float32Array(gridN);
        waveV = new Float32Array(gridN);
        for (let g = 0; g < gridN; g++) {
          const px = g * STEP;
          const fade = clamp01((Math.min(px, n - 1 - px) - 18) / 24);
          poolH[g] = (heavy ? 1.2 : 0.75) * fade;
        }
        hangs.length = 0;
        const hangCount = heavy ? 9 : 7;
        if (n > 60) {
          for (let i = 0; i < hangCount; i++) {
            hangs.push({
              lx: 28 + Math.floor(rnd() * (n - 56)),
              size: 0.7 + rnd() * (heavy ? 1.5 : 1.0),
              maxSize: heavy ? 2.3 : 1.6,
              dripping: false,
              dropY: 0,
              vy: 0,
            });
          }
        }
      }

      function exciteWater(lx, strength, presence) {
        const g = Math.floor(lx / STEP);
        if (g <= 2 || g >= gridN - 3) return;
        // Add pooled water height with smooth Gaussian spread (fast, visible accumulation like official snow)
        const n = cornerY.length;
        for (let d = -5; d <= 5; d++) {
          const gi = g + d;
          if (gi > 1 && gi < gridN - 2) {
            const px = gi * STEP;
            const fade = clamp01((Math.min(px, n - 1 - px) - 18) / 24);
            const cap = maxPool * fade * presence;
            const add = (heavy ? 0.56 : 0.48) * strength * Math.exp(-(d * d) / 7.2);
            poolH[gi] = Math.min(cap, poolH[gi] + add);
          }
        }
        // Inject 1D surface ripple impulse
        waveV[g] -= (heavy ? 26 : 19) * strength;
        if (g > 2) waveV[g - 1] += 8 * strength;
        if (g < gridN - 3) waveV[g + 1] += 8 * strength;

        // Occasionally nourish a nearby hanging droplet
        if (presence > 0.35 && hangs.length < (heavy ? 12 : 9) && rnd() < (heavy ? 0.3 : 0.26)) {
          hangs.push({
            lx: Math.max(24, Math.min(n - 24, lx)),
            size: 0.3,
            maxSize: (heavy ? 1.9 : 1.55) + rnd() * 0.65,
            dripping: false,
            dropY: 0,
            vy: 0,
          });
        }
      }

      function spawnImpact(x, y, splashCount, boost = 1) {
        if (ripples.length < 40) {
          ripples.push({
            x,
            y,
            r: 1.0,
            maxR: (heavy ? 8.0 : 5.8) * boost,
            life: 0,
            max: 0.38 + rnd() * 0.16,
          });
        }
        for (let i = 0; i < splashCount && splashes.length < 100; i++) {
          splashes.push({
            x,
            y,
            vx: (rnd() - 0.5) * 34 * boost,
            vy: -(14 + rnd() * 24) * boost,
            r: 0.6 + rnd() * 0.75,
            life: 0,
            max: 0.34 + rnd() * 0.26,
          });
        }
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
            initWaterGrid(n);
          }
          const target = heavy ? 34 : 28;
          if (drops.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < target; i++) drops.push(spawnDrop({}, false));
          }
        },
        triggerType() {
          // Gentle surface tremor on the pooled water
          if (gridN > 10) {
            const g = 4 + Math.floor(rnd() * (gridN - 8));
            waveV[g] -= 12;
          }
        },
        triggerSend() {
          // Shake the whole puddle into shimmering waves & splashes, thinning water layer
          const n = cornerY.length;
          if (gridN <= 10 || n <= 44) return;
          for (let g = 2; g < gridN - 2; g++) {
            poolH[g] *= 0.25;
            waveV[g] += (rnd() - 0.5) * 38;
          }
          for (const h of hangs) {
            if (!h.dripping) {
              h.dripping = true;
              h.vy = 18 + rnd() * 24;
            }
          }
          for (let i = 0; i < 9; i++) {
            const lx = 22 + Math.floor(rnd() * (n - 44));
            spawnImpact(ledge.x + lx, ledge.y + cornerY[lx], 2, 1.18);
          }
        },
        hasActiveBurst() {
          return splashes.length > 0 || ripples.length > 0 || hangs.some((h) => h.dripping);
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32 || gridN <= 6) return;

          const pal = heavy
            ? themeMode === 'light'
              ? {
                  drop: '56,122,196', bead: '72,138,210',
                  poolTop: 'rgba(136,194,248,0.72)', poolBot: 'rgba(66,134,208,0.48)',
                  highlight: 'rgba(255,255,255,0.68)',
                }
              : {
                  drop: '176,220,255', bead: '204,234,255',
                  poolTop: 'rgba(196,232,255,0.62)', poolBot: 'rgba(116,184,246,0.34)',
                  highlight: 'rgba(240,250,255,0.75)',
                }
            : themeMode === 'light'
              ? {
                  drop: '52,148,142', bead: '68,168,158',
                  poolTop: 'rgba(128,212,202,0.66)', poolBot: 'rgba(56,158,148,0.4)',
                  highlight: 'rgba(255,255,255,0.66)',
                }
              : {
                  drop: '176,242,232', bead: '206,250,242',
                  poolTop: 'rgba(198,248,240,0.58)', poolBot: 'rgba(116,214,202,0.3)',
                  highlight: 'rgba(240,255,252,0.72)',
                };

          // 1. Step 1D shallow-water wave & evaporation simulation
          if (dt > 0) {
            const subDt = Math.min(0.025, dt);
            for (let g = 2; g < gridN - 2; g++) {
              const px = g * STEP;
              const fade = clamp01((Math.min(px, n - 1 - px) - 18) / 24);
              // Water gently spreads horizontally (surface tension leveling) + evaporates when typing
              const avgH = (poolH[g - 1] + poolH[g] * 2 + poolH[g + 1]) * 0.25;
              poolH[g] = lerp(poolH[g], avgH, Math.min(1, subDt * 3.5));
              const cap = maxPool * fade * presence;
              if (poolH[g] > cap) {
                poolH[g] = lerp(poolH[g], cap, Math.min(1, subDt * 2.0));
              }
              // Spring-coupled 1D wave propagation
              const lap = waveY[g - 1] + waveY[g + 1] - 2 * waveY[g];
              waveV[g] += (lap * 110 - waveY[g] * 28) * subDt;
              waveV[g] *= Math.pow(0.08, subDt);
            }
            for (let g = 2; g < gridN - 2; g++) {
              waveY[g] = Math.max(-2.4, Math.min(2.4, waveY[g] + waveV[g] * subDt));
            }
          }

          // 2. Render translucent pooled water ridge with glossy meniscus highlight
          if (presence > 0.05) {
            ctx.beginPath();
            ctx.moveTo(ledge.x + 18, ledge.y + cornerY[18] + 0.8);
            for (let g = 4; g < gridN - 4; g++) {
              const px = Math.min(n - 18, g * STEP);
              const hVal = Math.max(0, poolH[g] + waveY[g] * clamp01(poolH[g] / 1.2));
              ctx.lineTo(ledge.x + px, ledge.y + cornerY[px] - hVal);
            }
            for (let g = gridN - 5; g >= 4; g--) {
              const px = Math.min(n - 18, g * STEP);
              ctx.lineTo(ledge.x + px, ledge.y + cornerY[px] + 0.8);
            }
            ctx.closePath();

            const pg = ctx.createLinearGradient(0, ledge.y - maxPool - 1, 0, ledge.y + 2);
            pg.addColorStop(0, pal.poolTop);
            pg.addColorStop(1, pal.poolBot);
            ctx.globalAlpha = clamp01(0.15 + 0.85 * presence);
            ctx.fillStyle = pg;
            ctx.fill();

            // Glossy top meniscus highlight curve
            ctx.beginPath();
            for (let g = 5; g < gridN - 5; g++) {
              const px = Math.min(n - 18, g * STEP);
              const hVal = Math.max(0, poolH[g] + waveY[g] * clamp01(poolH[g] / 1.2));
              const wy = ledge.y + cornerY[px] - hVal + 0.45;
              if (g === 5) ctx.moveTo(ledge.x + px, wy);
              else ctx.lineTo(ledge.x + px, wy);
            }
            ctx.strokeStyle = pal.highlight;
            ctx.lineWidth = 0.85;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // 3. Hanging surface-tension droplets along water rim (occasionally drip when heavy)
          for (let i = hangs.length - 1; i >= 0; i--) {
            const h = hangs[i];
            if (h.lx < 20 || h.lx >= n - 20) {
              hangs.splice(i, 1);
              continue;
            }
            const gIdx = Math.min(gridN - 1, Math.max(0, Math.floor(h.lx / STEP)));
            const localPool = poolH[gIdx] || 0;

            if (dt > 0) {
              if (h.dripping) {
                h.vy += 120 * dt;
                h.dropY += h.vy * dt;
                if (h.dropY > 24) {
                  hangs.splice(i, 1);
                  continue;
                }
              } else if (presence < 0.2 || localPool < 0.4) {
                h.size -= dt * 1.4;
                if (h.size <= 0.05) {
                  hangs.splice(i, 1);
                  continue;
                }
              } else {
                h.size = lerp(h.size, Math.min(h.maxSize, localPool * 0.55), Math.min(1, dt * 2.1));
                if (h.size > (heavy ? 1.85 : 1.55) && rnd() < dt * (heavy ? 0.24 : 0.14)) {
                  h.dripping = true;
                  h.vy = 10;
                }
              }
            }

            const bx = ledge.x + h.lx;
            const by = ledge.y + cornerY[h.lx] + 0.8 + h.dropY;
            const dropAlpha = h.dripping ? clamp01(1 - h.dropY / 24) * 0.78 : clamp01(h.size / 1.2) * 0.72 * presence;
            if (dropAlpha < 0.02) continue;

            ctx.fillStyle = `rgba(${pal.bead},${dropAlpha})`;
            ctx.beginPath();
            ctx.ellipse(bx, by + h.size * 0.6, h.size * 0.75, h.size * (h.dripping ? 1.35 : 0.95), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(255,255,255,${dropAlpha * 0.95})`;
            ctx.beginPath();
            ctx.arc(bx - h.size * 0.2, by + h.size * 0.45, Math.max(0.3, h.size * 0.22), 0, Math.PI * 2);
            ctx.fill();
          }

          // 4. Rain streaks (feathered gradient tail + tiny luminous droplet head, zero stiff needle look)
          ctx.lineCap = 'round';
          for (let idx = 0; idx < drops.length; idx++) {
            const d = drops[idx];
            const activeVis = clamp01((presence * drops.length - idx) * 0.55 + 0.08);
            if (dt > 0) {
              const prevY = d.y;
              d.y += d.vy * dt;
              d.x += d.vy * windAngle * dt;
              const lx = Math.round(d.x - ledge.x);
              if (lx > 16 && lx < n - 16) {
                const gIdx = Math.min(gridN - 1, Math.max(0, Math.floor(lx / STEP)));
                const surfY = ledge.y + cornerY[lx] - (poolH[gIdx] || 0);
                if (prevY < surfY && d.y >= surfY) {
                  if (activeVis > 0.2) {
                    exciteWater(lx, activeVis, presence);
                    spawnImpact(d.x, surfY, heavy ? 2 : 1, (heavy ? 0.9 : 0.68) * activeVis);
                  }
                  spawnDrop(d, true);
                  continue;
                }
              }
              if (d.y > H + 12) spawnDrop(d, true);
            }
            const fade = clamp01(d.y / 24) * (d.y > ledge.y + 4 ? clamp01(1 - (d.y - (ledge.y + 4)) / 18) : 1);
            const a = d.a * activeVis * fade;
            if (a < 0.015) continue;
            const tailX = d.x - d.len * windAngle;
            const tailY = d.y - d.len;
            const rg = ctx.createLinearGradient(tailX, tailY, d.x, d.y);
            rg.addColorStop(0, `rgba(${pal.drop},0)`);
            rg.addColorStop(0.55, `rgba(${pal.drop},${a * 0.45})`);
            rg.addColorStop(1, `rgba(${pal.bead},${clamp01(a * 0.95)})`);
            ctx.strokeStyle = rg;
            ctx.lineWidth = (heavy ? 0.95 : 0.78) * (0.65 + 0.4 * (d.depth || 0.8));
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(d.x, d.y);
            ctx.stroke();

            // Tiny water-bead tip glint on closer droplets
            if ((d.depth || 0.8) > 0.72) {
              ctx.fillStyle = `rgba(255,255,255,${clamp01(a * 0.75)})`;
              ctx.beginPath();
              ctx.arc(d.x, d.y, 0.55, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;

          // 5. Impact ripples on water surface
          ctx.strokeStyle = `rgb(${pal.bead})`;
          ctx.lineWidth = 0.75;
          for (let i = ripples.length - 1; i >= 0; i--) {
            const rp = ripples[i];
            rp.life += dt;
            if (rp.life >= rp.max) {
              ripples.splice(i, 1);
              continue;
            }
            const k = easeOutCubic(rp.life / rp.max);
            const rx = lerp(1.0, rp.maxR, k);
            const ry = rx * 0.3;
            ctx.globalAlpha = clamp01((1 - rp.life / rp.max) * 0.58);
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // 6. Micro splashes
          ctx.fillStyle = `rgb(${pal.bead})`;
          for (let i = splashes.length - 1; i >= 0; i--) {
            const s = splashes[i];
            s.life += dt;
            if (s.life >= s.max) {
              splashes.splice(i, 1);
              continue;
            }
            s.vy += 110 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            ctx.globalAlpha = clamp01((1 - s.life / s.max) * 0.75);
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        },
      };
    }

    // 4. DANDELION FLUFF
    // Smooth landing: softly decelerates into perched pose with gentle stem recoil.
    // Typing fade-out: perched seeds unhook one by one and drift peacefully up-right on the breeze.
    function createDandelionEngine() {
      const rnd = mulberry32(409);
      const seeds = [];
      const perched = []; // state: 'landing' | 'resting' | 'lifting'
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      let breeze = 0;

      function spawnSeed(s, fromSide) {
        s.x = fromSide ? -10 - rnd() * 24 : rnd() * W;
        s.y = fromSide ? 18 + rnd() * Math.max(20, ledge.y - 16) : 10 + rnd() * Math.max(10, ledge.y - 8);
        s.vx = 8 + rnd() * 13;
        s.vy = -1.5 + rnd() * 5.5;
        s.size = 3.2 + rnd() * 2.3;
        s.ph = rnd() * Math.PI * 2;
        s.spd = 0.7 + rnd() * 1.1;
        s.a = 0.45 + rnd() * 0.4;
        return s;
      }

      function seedPerched() {
        perched.length = 0;
        const n = cornerY.length;
        if (n <= 48) return;
        for (let i = 0; i < 10; i++) {
          const lx = 24 + Math.floor(rnd() * (n - 48));
          const size = 3.0 + rnd() * 1.9;
          const x = ledge.x + lx;
          const y = ledge.y + cornerY[lx] - size * 0.85;
          perched.push({
            state: 'resting',
            x, y, startX: x, startY: y, targetX: x, targetY: y,
            size,
            tilt: (rnd() - 0.5) * 0.48,
            startTilt: 0,
            targetTilt: (rnd() - 0.5) * 0.48,
            ph: rnd() * Math.PI * 2,
            t: 1,
            dur: 0.45,
            vx: 0,
            vy: 0,
          });
        }
      }

      function releaseSeed(p, strong) {
        p.state = 'lifting';
        p.t = 0;
        p.dur = strong ? 1.15 + rnd() * 0.6 : 1.05 + rnd() * 0.55;
        p.vx = (strong ? 26 : 14) + rnd() * (strong ? 44 : 22);
        p.vy = -(strong ? 12 + rnd() * 22 : 6 + rnd() * 12);
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
            seedPerched();
          }
          if (seeds.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < 15; i++) seeds.push(spawnSeed({}, false));
          }
        },
        triggerType() {
          breeze = Math.min(1, breeze + 0.35);
          const resting = perched.filter((p) => p.state === 'resting');
          if (resting.length > 3 && rnd() < 0.55) {
            releaseSeed(resting[Math.floor(rnd() * resting.length)], false);
          }
        },
        triggerSend() {
          breeze = 1.5;
          for (const p of perched) {
            if (p.state !== 'lifting') releaseSeed(p, true);
          }
        },
        hasActiveBurst() {
          return breeze > 0.05 || perched.some((p) => p.state !== 'resting');
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;
          const rgb = themeMode === 'light' ? '106,154,88' : '242,250,236';
          ctx.strokeStyle = `rgb(${rgb})`;
          ctx.fillStyle = `rgb(${rgb})`;

          if (dt > 0) {
            breeze = Math.max(0, breeze - dt * 1.2);
            const targetCount = Math.round(10 * presence);
            const resting = perched.filter((p) => p.state === 'resting' || p.state === 'landing');
            if (resting.length > targetCount) {
              releaseSeed(resting[0], false);
            }
          }

          // Perched / landing / lifting fluff
          for (let i = perched.length - 1; i >= 0; i--) {
            const p = perched[i];
            if (dt > 0) {
              if (p.state === 'landing') {
                p.t += dt / p.dur;
                const k = easeOutCubic(p.t);
                p.x = lerp(p.startX, p.targetX, k);
                p.y = lerp(p.startY, p.targetY, k);
                p.tilt = lerp(p.startTilt, p.targetTilt, k);
                if (p.t >= 1) p.state = 'resting';
              } else if (p.state === 'lifting') {
                p.t += dt / p.dur;
                if (p.t >= 1) {
                  perched.splice(i, 1);
                  continue;
                }
                p.vx += 8 * dt;
                p.vy -= 5 * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.tilt += 0.55 * dt;
              }
            }
            const sway = p.state === 'resting' ? Math.sin(nowSec * 1.4 + p.ph) * (0.14 + breeze * 0.2) : 0;
            const a = p.state === 'lifting' ? (1 - easeOutCubic(p.t)) * 0.82 : 0.72;
            if (a < 0.015) continue;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.tilt + sway);
            ctx.globalAlpha = clamp01(a);
            drawDandelionSeed(ctx, p.size, a);
            ctx.restore();
          }

          // Floating fluff
          for (let idx = 0; idx < seeds.length; idx++) {
            const s = seeds[idx];
            if (dt > 0) {
              s.x += (s.vx + breeze * 22) * dt;
              s.y += (s.vy + Math.sin(nowSec * s.spd + s.ph) * 8) * dt;
              const lx = Math.round(s.x - ledge.x);
              if (lx > 24 && lx < n - 24 && s.y >= ledge.y + cornerY[lx] - s.size * 0.85) {
                const targetCount = Math.round(10 * presence);
                if (presence > 0.25 && perched.filter((p) => p.state !== 'lifting').length < targetCount) {
                  const ty = ledge.y + cornerY[lx] - s.size * 0.85;
                  perched.push({
                    state: 'landing',
                    x: s.x,
                    y: s.y,
                    startX: s.x,
                    startY: s.y,
                    targetX: Math.min(ledge.x + n - 24, s.x + 6),
                    targetY: ty,
                    size: s.size * 0.92,
                    tilt: 0.24,
                    startTilt: 0.24,
                    targetTilt: (rnd() - 0.5) * 0.45,
                    ph: rnd() * Math.PI * 2,
                    t: 0,
                    dur: 0.5,
                    vx: 0,
                    vy: 0,
                  });
                }
                spawnSeed(s, true);
                continue;
              }
              if (s.x > W + 14 || s.y < -12 || s.y > ledge.y + 8) spawnSeed(s, true);
            }
            const densityVis = clamp01((presence * seeds.length - idx) * 0.5 + 0.1);
            const fade = clamp01(s.y / 18) * clamp01((W - s.x) / 22) * clamp01(s.x / 22);
            const a = s.a * densityVis * fade;
            if (a < 0.015) continue;
            ctx.save();
            ctx.translate(s.x, s.y);
            ctx.rotate(0.22 + Math.sin(nowSec * s.spd + s.ph) * 0.22);
            ctx.globalAlpha = clamp01(a);
            drawDandelionSeed(ctx, s.size, a);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
        },
      };
    }

    // 5. SUMMER FIREFLIES (Dark) / SUNLIT BOKEH (Light)
    // Living summer grass ridge along top edge; fireflies periodically land & perch on grass tips (gently bending them),
    // then lift off shyly when typing progresses.
    function createFireflyEngine() {
      const rnd = mulberry32(701);
      const flies = [];
      const blades = [];
      const bursts = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);

      const MAX_SPD = 38;
      const MARGIN_X = 18;
      const MARGIN_TOP = 12;
      const MARGIN_BOT = 6;

      function getBounds() {
        const minX = MARGIN_X + 4;
        const maxX = Math.max(minX, W - MARGIN_X - 4);
        const minY = MARGIN_TOP + 2;
        const maxY = Math.max(minY, ledge.y - 12);
        return { minX, maxX, minY, maxY, usableW: Math.max(1, maxX - minX) };
      }

      function pickTarget(f) {
        const { minX, maxX, minY, maxY, usableW } = getBounds();
        const homeX = minX + f.homeU * usableW;
        const roamSpan = Math.min(110, usableW * 0.22);
        const loX = Math.max(minX, homeX - roamSpan);
        const hiX = Math.min(maxX, homeX + roamSpan);
        f.tx = loX + rnd() * Math.max(1, hiX - loX);
        f.ty = minY + rnd() * Math.max(1, maxY - minY);
        f.wanderTimer = 3.2 + rnd() * 4.5;
      }

      function assignHomeBands() {
        const count = flies.length;
        if (count === 0) return;
        const slots = [];
        for (let i = 0; i < count; i++) slots.push(i);
        for (let i = count - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          const tmp = slots[i];
          slots[i] = slots[j];
          slots[j] = tmp;
        }
        for (let i = 0; i < count; i++) {
          flies[i].homeU = clamp01((slots[i] + 0.15 + rnd() * 0.7) / count);
        }
      }

      function clampSpeed(f) {
        const spd = Math.hypot(f.vx, f.vy);
        if (spd > MAX_SPD) {
          const k = MAX_SPD / spd;
          f.vx *= k;
          f.vy *= k;
        }
      }

      function spawnFly(f) {
        f.x = MARGIN_X + rnd() * Math.max(10, W - MARGIN_X * 2);
        f.y = MARGIN_TOP + 2 + rnd() * Math.max(12, ledge.y - 18);
        f.vx = (rnd() - 0.5) * 12;
        f.vy = (rnd() - 0.5) * 7;
        f.homeU = rnd();
        f.tx = f.x;
        f.ty = f.y;
        f.wanderTimer = 0;
        f.r = 1.15 + rnd() * 1.05;
        f.ph = rnd() * Math.PI * 2;
        f.blinkSpd = 1.1 + rnd() * 1.6;
        f.warm = rnd() < 0.55;
        f.perchBlade = -1;
        f.perchTimer = 0;
        f.trail = [];
        return f;
      }

      function drawFirefly(ctx, x, y, r, pulse, rgb, trail, isLight) {
        if (pulse < 0.02) return;
        // 1. Whisper-thin bioluminescent flight trail (dark mode only, when moving)
        if (!isLight && trail && trail.length > 1) {
          const tail = trail[0];
          const distSq = (x - tail.x) * (x - tail.x) + (y - tail.y) * (y - tail.y);
          if (distSq > 2.2) {
            const tg = ctx.createLinearGradient(tail.x, tail.y, x, y);
            tg.addColorStop(0, `rgba(${rgb},0)`);
            tg.addColorStop(1, `rgba(${rgb},${pulse * 0.34})`);
            ctx.strokeStyle = tg;
            ctx.lineWidth = Math.max(0.55, r * 0.42);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tail.x, tail.y);
            for (let j = 1; j < trail.length; j++) ctx.lineTo(trail[j].x, trail[j].y);
            ctx.stroke();
          }
        }

        // 2. Tight, exponential-falloff aura (crisp & clean, zero big muddy cotton-balls)
        const haloR = r * (isLight ? 3.5 : 3.1);
        const g = ctx.createRadialGradient(x, y, 0, x, y, haloR);
        g.addColorStop(0, `rgba(${rgb},${pulse * (isLight ? 0.48 : 0.78)})`);
        g.addColorStop(0.24, `rgba(${rgb},${pulse * (isLight ? 0.22 : 0.26)})`);
        g.addColorStop(0.56, `rgba(${rgb},${pulse * (isLight ? 0.06 : 0.06)})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, haloR, 0, Math.PI * 2);
        ctx.fill();

        // 3. Pinpoint incandescent bioluminescent core
        if (!isLight) {
          ctx.fillStyle = `rgba(252,255,228,${clamp01(pulse * 1.05)})`;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.62, r * 0.48), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      function seedBlades() {
        blades.length = 0;
        const n = cornerY.length;
        if (n <= 64) return;
        // Organic clustered grass tufts with breathing negative space between clusters
        const tuftCount = Math.max(4, Math.min(7, Math.round(n / 112)));
        const usable = n - 64;
        for (let t = 0; t < tuftCount; t++) {
          const baseU = (t + 0.5) / tuftCount + (rnd() - 0.5) * (0.42 / tuftCount);
          const centerLx = Math.round(32 + clamp01(baseU) * usable);
          const edgeFade = clamp01((Math.min(centerLx, n - 1 - centerLx) - 20) / 30);
          const tuftSize = 4 + Math.floor(rnd() * 3); // 4~6 blades per tuft

          for (let k = 0; k < tuftSize; k++) {
            const rel = tuftSize === 1 ? 0 : (k / (tuftSize - 1)) * 2 - 1; // -1 .. +1
            const lx = Math.max(22, Math.min(n - 22, Math.round(centerLx + rel * (6 + rnd() * 5) + (rnd() - 0.5) * 3)));
            const isBack = k % 2 === 1;
            const isTallPlume = !isBack && k === Math.floor(tuftSize / 2) && rnd() < 0.68;
            const hBase = isTallPlume
              ? 12.5 + rnd() * 5.0
              : isBack
                ? 5.0 + rnd() * 4.5
                : 7.5 + rnd() * 6.0;
            const leanDir = rel * (5.5 + rnd() * 5.0) + (rnd() - 0.5) * 3.0;
            blades.push({
              lx,
              h: hBase * (0.5 + 0.5 * edgeFade),
              w: isTallPlume ? 1.15 : isBack ? 1.1 + rnd() * 0.45 : 1.35 + rnd() * 0.65,
              lean: leanDir,
              arch: (rnd() - 0.5) * 2.2,
              layer: isBack ? 0 : 1,
              plume: isTallPlume,
              ph: rnd() * Math.PI * 2,
              bend: 0,
              tipX: 0,
              tipY: 0,
            });
          }
        }
        // Draw back layer first, then foreground blades
        blades.sort((a, b) => a.layer - b.layer);
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
            seedBlades();
            for (const f of flies) f.perchBlade = -1;
          }
          if (flies.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < 18; i++) flies.push(spawnFly({}));
            assignHomeBands();
            for (const f of flies) pickTarget(f);
          } else if (W > 0 && H > 0) {
            const maxX = Math.max(MARGIN_X, W - MARGIN_X);
            const maxY = Math.max(MARGIN_TOP, ledge.y - MARGIN_BOT);
            for (const f of flies) {
              if (f.x < MARGIN_X || f.x > maxX || f.y < MARGIN_TOP || f.y > maxY) {
                f.x = Math.max(MARGIN_X, Math.min(maxX, f.x));
                f.y = Math.max(MARGIN_TOP, Math.min(maxY, f.y));
                pickTarget(f);
              } else if (f.tx < MARGIN_X || f.tx > maxX || f.ty < MARGIN_TOP || f.ty > maxY) {
                pickTarget(f);
              }
            }
          }
        },
        triggerType() {
          // Perched fireflies gently lift off from grass tips; flying ones scatter organically without corner-pinning
          for (const f of flies) {
            if (f.perchBlade >= 0) {
              f.perchBlade = -1;
              f.vy = -(7 + rnd() * 9);
              f.vx = (rnd() - 0.5) * 16;
              pickTarget(f);
            } else if (rnd() < 0.25) {
              const ang = rnd() * Math.PI * 2;
              const kick = 4 + rnd() * 6;
              f.vx += Math.cos(ang) * kick;
              f.vy += Math.sin(ang) * kick - 1.6;
              clampSpeed(f);
            }
          }
        },
        triggerSend() {
          for (const f of flies) {
            f.perchBlade = -1;
            pickTarget(f);
          }
          const n = cornerY.length;
          if (n <= 48) return;
          const count = 10;
          for (let i = 0; i < count && bursts.length < 40; i++) {
            // Evenly staggered across the composer width so bursts never clump into a muddy blob
            const lx = Math.round(24 + ((i + 0.2 + rnd() * 0.6) / count) * (n - 48));
            const sx = ledge.x + lx;
            const sy = ledge.y + cornerY[lx] - 3 - rnd() * 6;
            bursts.push({
              x: sx,
              y: sy,
              vx: (rnd() - 0.5) * 26,
              vy: -(22 + rnd() * 34),
              r: 1.1 + rnd() * 0.95,
              warm: rnd() < 0.58,
              ph: rnd() * Math.PI * 2,
              life: 0,
              max: 1.15 + rnd() * 0.65,
              trail: [{ x: sx, y: sy }],
            });
          }
        },
        hasActiveBurst() {
          return bursts.length > 0;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;
          const isLight = themeMode === 'light';

          // 1. Update & draw refined botanical grass tufts (tapered silhouettes + depth layers + firefly rim-light)
          if (presence > 0.05) {
            for (let bi = 0; bi < blades.length; bi++) {
              const b = blades[bi];
              if (b.lx < 18 || b.lx >= n - 18) continue;
              const hasPerch = flies.some((f) => f.perchBlade === bi);
              if (dt > 0) b.bend = lerp(b.bend, hasPerch ? 2.8 : 0, Math.min(1, dt * 5));

              const x = ledge.x + b.lx;
              const y = ledge.y + cornerY[b.lx] + 0.8;
              const windWave =
                Math.sin(nowSec * 1.25 + b.lx * 0.018 + b.ph * 0.25) * 1.9 +
                Math.sin(nowSec * 2.1 + b.ph) * 0.45;
              const bh = b.h * (0.35 + 0.65 * presence);
              const sway = windWave * (0.55 + 0.45 * (bh / 14));
              const bendSign = b.lean >= 0 ? 1 : -1;
              const tx = x + b.lean + sway + b.bend * 0.85 * bendSign;
              const ty = y - bh + b.bend * 0.55;
              const cpx = x + (b.lean + sway) * 0.36 + b.arch;
              const cpy = y - bh * 0.56;
              b.tipX = tx;
              b.tipY = ty;

              // Compute subtle rim-light intensity from nearest glowing firefly
              let glowBoost = hasPerch ? 0.85 : 0;
              if (!isLight && glowBoost < 0.85) {
                for (let fi = 0; fi < flies.length; fi++) {
                  const f = flies[fi];
                  const d = Math.hypot(f.x - tx, f.y - ty);
                  if (d < 28) {
                    glowBoost = Math.max(glowBoost, (1 - d / 28) * 0.68);
                  }
                }
              }

              // Tapered botanical blade silhouette (wide grounded base -> razor-fine tip)
              const hw = b.w * 0.5;
              const grad = ctx.createLinearGradient(x, y, tx, ty);
              if (isLight) {
                if (b.layer === 0) {
                  grad.addColorStop(0, `rgba(74,126,64,${0.32 * presence})`);
                  grad.addColorStop(1, `rgba(116,172,94,${0.18 * presence})`);
                } else {
                  grad.addColorStop(0, `rgba(58,112,52,${0.54 * presence})`);
                  grad.addColorStop(0.65, `rgba(92,154,78,${0.48 * presence})`);
                  grad.addColorStop(1, `rgba(138,194,108,${0.36 * presence})`);
                }
              } else {
                if (b.layer === 0) {
                  grad.addColorStop(0, `rgba(38,68,54,${0.38 * presence})`);
                  grad.addColorStop(1, `rgba(74,124,92,${0.2 * presence})`);
                } else {
                  grad.addColorStop(0, `rgba(42,82,62,${0.62 * presence})`);
                  grad.addColorStop(0.6, `rgba(88,154,104,${0.46 * presence})`);
                  grad.addColorStop(1, `rgba(146,214,138,${(0.38 + glowBoost * 0.34) * presence})`);
                }
              }

              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.moveTo(x - hw, y);
              ctx.quadraticCurveTo(cpx - hw * 0.42, cpy, tx, ty);
              ctx.quadraticCurveTo(cpx + hw * 0.42, cpy, x + hw, y);
              ctx.closePath();
              ctx.fill();

              // Delicate hairline rim-light along illuminated blade edge when firefly passes near
              if (b.layer === 1 && glowBoost > 0.08) {
                ctx.strokeStyle = `rgba(222,255,152,${glowBoost * 0.48 * presence})`;
                ctx.lineWidth = 0.6;
                ctx.beginPath();
                ctx.moveTo(lerp(x, cpx, 0.45), lerp(y, cpy, 0.45));
                ctx.quadraticCurveTo(cpx, cpy, tx, ty);
                ctx.stroke();
              }

              // Miniature delicate foxtail/seed-head accents on occasional tall foreground stems
              if (b.plume && bh > 8) {
                const seedAlpha = (isLight ? 0.42 : 0.34 + glowBoost * 0.35) * presence;
                ctx.fillStyle = isLight
                  ? `rgba(118,168,86,${seedAlpha})`
                  : `rgba(176,228,148,${seedAlpha})`;
                for (let s = 0; s < 4; s++) {
                  const u = 0.72 + s * 0.075;
                  const omt = 1 - u;
                  const sx = omt * omt * x + 2 * omt * u * cpx + u * u * tx;
                  const sy = omt * omt * y + 2 * omt * u * cpy + u * u * ty;
                  const side = s % 2 === 0 ? -1 : 1;
                  ctx.beginPath();
                  ctx.ellipse(sx + side * 0.9, sy, 0.65, 1.25, side * 0.38, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
          }

          // 2. Fireflies (flying or perched on grass tips)
          const shyLift = (1 - presence) * 14;
          const usableW = Math.max(1, W - MARGIN_X * 2);
          const minSep = Math.min(34, Math.max(18, usableW / 14));
          const minSepSq = minSep * minSep;
          for (let idx = 0; idx < flies.length; idx++) {
            const f = flies[idx];
            if (dt > 0) {
              if (f.perchBlade >= 0) {
                const b = blades[f.perchBlade];
                f.perchTimer -= dt;
                if (!b || presence < 0.45 || f.perchTimer <= 0) {
                  f.perchBlade = -1;
                  f.vy = -(7 + rnd() * 9);
                  f.vx = (rnd() - 0.5) * 12;
                  pickTarget(f);
                } else {
                  f.x = lerp(f.x, b.tipX, Math.min(1, dt * 8));
                  f.y = lerp(f.y, b.tipY - 1, Math.min(1, dt * 8));
                }
              } else {
                // Gentle roaming target within each firefly's overlapping home band
                f.wanderTimer -= dt;
                const tdx = f.tx - f.x;
                const tdy = f.ty - f.y;
                const tDist = Math.hypot(tdx, tdy);
                if (f.wanderTimer <= 0 || tDist < 14) {
                  pickTarget(f);
                } else {
                  const pull = Math.min(1, tDist / 50) * 18;
                  f.vx += (tdx / tDist) * pull * dt;
                  f.vy += (tdy / tDist) * pull * dt;
                }

                // Organic wandering drift + gentle damping
                f.vx += (Math.sin(nowSec * 0.85 + f.ph) * 7 - f.vx * 1.15) * dt;
                f.vy += (Math.cos(nowSec * 0.65 + f.ph * 1.37) * 4.5 - shyLift * 0.35 - f.vy * 1.15) * dt;

                // Adaptive soft separation force to prevent fireflies from clumping together
                for (let j = 0; j < flies.length; j++) {
                  if (j === idx) continue;
                  const o = flies[j];
                  if (o.perchBlade >= 0) continue;
                  const sx = f.x - o.x;
                  const sy = f.y - o.y;
                  const dSq = sx * sx + sy * sy;
                  if (dSq < minSepSq) {
                    const d = Math.sqrt(dSq);
                    const nx = d > 0.01 ? sx / d : Math.cos(f.ph + idx);
                    const ny = d > 0.01 ? sy / d : Math.sin(f.ph + idx);
                    const push = (1 - d / minSep) * 28;
                    f.vx += nx * push * dt;
                    f.vy += ny * push * dt;
                  }
                }

                clampSpeed(f);
                f.x += f.vx * dt;
                f.y += f.vy * dt;

                // Bounce cleanly inside safe bounds so fireflies never pin to walls/corners
                const minX = MARGIN_X;
                const maxX = Math.max(minX, W - MARGIN_X);
                const minY = MARGIN_TOP;
                const maxY = Math.max(minY, ledge.y - MARGIN_BOT);
                if (f.x < minX) {
                  f.x = minX;
                  f.vx = Math.abs(f.vx) * 0.45 + 4;
                } else if (f.x > maxX) {
                  f.x = maxX;
                  f.vx = -Math.abs(f.vx) * 0.45 - 4;
                }
                if (f.y < minY) {
                  f.y = minY;
                  f.vy = Math.abs(f.vy) * 0.45 + 3;
                } else if (f.y > maxY) {
                  f.y = maxY;
                  f.vy = -Math.abs(f.vy) * 0.45 - 3;
                }

                // Occasionally land on a nearby grass tip when calm
                if (presence > 0.65 && f.y > ledge.y - 16 && blades.length > 0 && rnd() < dt * 0.35) {
                  let best = -1;
                  let bestD = 18;
                  for (let bi = 0; bi < blades.length; bi++) {
                    const dx = Math.abs(blades[bi].tipX - f.x);
                    if (dx < bestD && !flies.some((o) => o.perchBlade === bi)) {
                      bestD = dx;
                      best = bi;
                    }
                  }
                  if (best >= 0) {
                    f.perchBlade = best;
                    f.perchTimer = 2.5 + rnd() * 3.5;
                  }
                }
                if (f.perchBlade < 0) {
                  f.trail.push({ x: f.x, y: f.y });
                  if (f.trail.length > 6) f.trail.shift();
                } else if (f.trail.length > 0) {
                  f.trail.shift();
                }
              }
            }

            const densityVis = clamp01((presence * flies.length - idx) * 0.45 + 0.08);
            const pulse = (0.24 + 0.76 * Math.pow(0.5 + 0.5 * Math.sin(nowSec * f.blinkSpd + f.ph), 1.7)) * densityVis;
            const rgb = isLight
              ? f.warm ? '230,178,44' : '128,186,88'
              : f.warm ? '224,255,134' : '168,244,174';
            drawFirefly(ctx, f.x, f.y, f.r, pulse, rgb, f.trail, isLight);
          }

          // Send burst (crisp rising fireflies with delicate luminous trails)
          for (let i = bursts.length - 1; i >= 0; i--) {
            const b = bursts[i];
            if (dt > 0) {
              b.life += dt;
              b.x += (b.vx + Math.sin(nowSec * 3.2 + b.ph) * 10) * dt;
              b.y += b.vy * dt;
              b.vx *= Math.pow(0.55, dt);
              b.vy *= Math.pow(0.75, dt);
              b.trail.push({ x: b.x, y: b.y });
              if (b.trail.length > 6) b.trail.shift();
            }
            if (b.life >= b.max) {
              bursts.splice(i, 1);
              continue;
            }
            const progress = b.life / b.max;
            const a = Math.pow(1 - progress, 1.25) * clamp01(b.life / 0.14);
            const rgb = isLight ? '230,178,44' : b.warm ? '228,255,142' : '176,248,182';
            drawFirefly(ctx, b.x, b.y, b.r * (0.75 + 0.25 * (1 - progress)), a, rgb, b.trail, isLight);
          }
        },
      };
    }

    // 7. SUMMER BEACH TIDE (Refined: ebb-and-flow tide + wet-sand drying on typing, zero bubble overlap)
    function createSummerTideEngine() {
      const rnd = mulberry32(911);
      const sandDots = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      let ebbRetreat = 0; // typing and sending push the tide gently back into ebb
      let wetSand = 0.6;  // lingering wet-sand sheen after a wave recedes

      function seedSand() {
        sandDots.length = 0;
        const n = cornerY.length;
        if (n <= 48) return;
        for (let i = 0; i < 48; i++) {
          sandDots.push({
            lx: 20 + Math.floor(rnd() * (n - 40)),
            yOff: -(rnd() * 2.2),
            r: 0.55 + rnd() * 0.75,
            a: 0.35 + rnd() * 0.45,
          });
        }
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
            seedSand();
          }
        },
        triggerType() {
          // Distinct from bubbles: typing gently ebbs the wave back so the wet sand quietly dries
          ebbRetreat = Math.min(1.0, ebbRetreat + 0.32);
        },
        triggerSend() {
          // Treat sending the same as one more keystroke so continuous typing flows smoothly back to natural tide
          ebbRetreat = Math.min(1.0, ebbRetreat + 0.32);
        },
        hasActiveBurst() {
          return ebbRetreat > 0.04;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;

          if (dt > 0) {
            ebbRetreat = Math.max(0, ebbRetreat - dt * 0.65);
          }

          const isLight = themeMode === 'light';
          const naturalTide = 0.5 + 0.5 * Math.sin(nowSec * 1.05);
          const tideLevel = clamp01(naturalTide * (1 - ebbRetreat * 0.75) * presence);

          // Wet sand sheen follows peak tide and dries slowly
          if (dt > 0) {
            if (tideLevel > wetSand) wetSand = tideLevel;
            else wetSand = lerp(wetSand, tideLevel, Math.min(1, dt * 0.75));
          }

          // 1. Warm sandy shore ridge + glistening wet-sand margin
          if (presence > 0.05) {
            ctx.beginPath();
            ctx.moveTo(ledge.x + 18, ledge.y + cornerY[18] + 0.8);
            for (let i = 18; i < n - 18; i += 4) {
              const fade = clamp01((Math.min(i, n - 1 - i) - 18) / 26);
              const h = (2.1 + 0.65 * Math.sin(i * 0.035 + 0.8) + 0.35 * Math.sin(i * 0.11 + 2.1)) * fade * presence;
              ctx.lineTo(ledge.x + i, ledge.y + cornerY[i] - h);
            }
            for (let i = n - 19; i >= 18; i -= 4) ctx.lineTo(ledge.x + i, ledge.y + cornerY[i] + 0.8);
            ctx.closePath();
            const sg = ctx.createLinearGradient(0, ledge.y - 4.5, 0, ledge.y + 2);
            sg.addColorStop(0, isLight ? 'rgba(218,184,126,0.74)' : 'rgba(238,210,158,0.6)');
            sg.addColorStop(1, isLight ? 'rgba(186,148,88,0.45)' : 'rgba(196,162,108,0.3)');
            ctx.fillStyle = sg;
            ctx.fill();

            // Wet-sand specular reflection strip that dries smoothly as tide recedes
            if (wetSand > 0.08) {
              ctx.beginPath();
              for (let i = 20; i < n - 20; i += 4) {
                const fade = clamp01((Math.min(i, n - 1 - i) - 18) / 26);
                const h = (2.2 + 0.65 * Math.sin(i * 0.035 + 0.8)) * fade * presence;
                const y = ledge.y + cornerY[i] - h;
                if (i === 20) ctx.moveTo(ledge.x + i, y);
                else ctx.lineTo(ledge.x + i, y);
              }
              ctx.strokeStyle = isLight
                ? `rgba(116,184,202,${0.36 * wetSand})`
                : `rgba(196,238,248,${0.34 * wetSand})`;
              ctx.lineWidth = 1.1;
              ctx.stroke();
            }

            ctx.fillStyle = isLight ? 'rgba(182,138,68,0.5)' : 'rgba(255,238,202,0.55)';
            for (const sd of sandDots) {
              if (sd.lx < 18 || sd.lx >= n - 18) continue;
              ctx.globalAlpha = clamp01(sd.a * presence);
              ctx.beginPath();
              ctx.arc(ledge.x + sd.lx, ledge.y + cornerY[sd.lx] + sd.yOff * presence, sd.r, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }

          // 2. Dual-layer rhythmic turquoise tide wash with pronounced surge & delicate seafoam lace
          const backTide = clamp01((0.5 + 0.5 * Math.sin(nowSec * 1.05 - 1.15)) * (1 - ebbRetreat * 0.65) * presence);
          if (backTide > 0.04) {
            ctx.beginPath();
            ctx.moveTo(ledge.x + 18, ledge.y + cornerY[18] + 0.5);
            for (let i = 18; i < n - 18; i += 4) {
              const fade = clamp01((Math.min(i, n - 1 - i) - 18) / 28);
              const waveH = (1.5 + 6.4 * backTide + Math.sin(i * 0.032 - nowSec * 1.45) * 1.8) * fade;
              ctx.lineTo(ledge.x + i, ledge.y + cornerY[i] - waveH);
            }
            for (let i = n - 19; i >= 18; i -= 4) ctx.lineTo(ledge.x + i, ledge.y + cornerY[i] + 0.5);
            ctx.closePath();
            const bg = ctx.createLinearGradient(0, ledge.y - 10, 0, ledge.y + 1);
            bg.addColorStop(0, isLight ? `rgba(56,176,204,${0.32 * backTide})` : `rgba(116,216,238,${0.26 * backTide})`);
            bg.addColorStop(1, isLight ? `rgba(38,142,174,${0.12 * backTide})` : `rgba(76,184,212,${0.08 * backTide})`);
            ctx.fillStyle = bg;
            ctx.fill();
          }

          if (tideLevel > 0.04) {
            ctx.beginPath();
            ctx.moveTo(ledge.x + 18, ledge.y + cornerY[18] + 0.5);
            for (let i = 18; i < n - 18; i += 4) {
              const fade = clamp01((Math.min(i, n - 1 - i) - 18) / 28);
              const waveH = (1.4 + 6.8 * tideLevel + Math.sin(i * 0.04 + nowSec * 1.8) * 1.7 + Math.cos(i * 0.085 - nowSec * 1.2) * 0.6) * fade;
              ctx.lineTo(ledge.x + i, ledge.y + cornerY[i] - waveH);
            }
            for (let i = n - 19; i >= 18; i -= 4) ctx.lineTo(ledge.x + i, ledge.y + cornerY[i] + 0.5);
            ctx.closePath();
            const wg = ctx.createLinearGradient(0, ledge.y - 11, 0, ledge.y + 1);
            wg.addColorStop(0, isLight ? `rgba(48,168,198,${0.58 * tideLevel})` : `rgba(122,220,240,${0.48 * tideLevel})`);
            wg.addColorStop(1, isLight ? `rgba(38,142,174,${0.24 * tideLevel})` : `rgba(76,184,212,${0.18 * tideLevel})`);
            ctx.fillStyle = wg;
            ctx.fill();

            ctx.beginPath();
            for (let i = 20; i < n - 20; i += 4) {
              const fade = clamp01((Math.min(i, n - 1 - i) - 18) / 28);
              const waveH = (1.4 + 6.8 * tideLevel + Math.sin(i * 0.04 + nowSec * 1.8) * 1.7 + Math.cos(i * 0.085 - nowSec * 1.2) * 0.6) * fade;
              const y = ledge.y + cornerY[i] - waveH;
              if (i === 20) ctx.moveTo(ledge.x + i, y);
              else ctx.lineTo(ledge.x + i, y);
            }
            ctx.strokeStyle = isLight
              ? `rgba(255,255,255,${0.88 * tideLevel})`
              : `rgba(240,252,255,${0.8 * tideLevel})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        },
      };
    }

    // 8. SUMMER STARRY NIGHT & METEORS (Upgraded with optical diffraction stars & stellar color temperatures)
    function createSummerMeteorEngine() {
      const rnd = mulberry32(977);
      const stars = [];
      const meteors = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      let nextMeteorIn = 1.6;

      function spawnMeteor(fast = false) {
        if (W <= 60 || meteors.length >= 12) return;
        const startX = W * (0.28 + rnd() * 0.66);
        const startY = 6 + rnd() * 34;
        const spd = (fast ? 260 : 190) + rnd() * 110;
        const ang = Math.PI * (0.76 + rnd() * 0.12);
        meteors.push({
          x: startX,
          y: startY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          tail: 42 + rnd() * 36,
          life: 0,
          max: 0.55 + rnd() * 0.35,
        });
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
          }
          if (stars.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < 24; i++) {
              stars.push({
                x: 20 + rnd() * Math.max(10, W - 40),
                y: 12 + rnd() * Math.max(10, ledge.y - 22),
                r: 0.55 + rnd() * 1.05,
                ph: rnd() * Math.PI * 2,
                spd: 0.9 + rnd() * 1.8,
                sparkle: rnd() < 0.22,
                tempIdx: Math.floor(rnd() * 3),
                glint: 0,
              });
            }
          }
        },
        triggerType() {
          // Subtle celestial response: 1~2 random stars softly flare with a brief pinpoint glint
          if (stars.length > 0) {
            const picks = rnd() < 0.5 ? 1 : 2;
            for (let i = 0; i < picks; i++) {
              const s = stars[Math.floor(rnd() * stars.length)];
              s.glint = Math.max(s.glint, 0.85 + rnd() * 0.15);
            }
          }
        },
        triggerSend() {
          for (let i = 0; i < 3; i++) spawnMeteor(true);
        },
        hasActiveBurst() {
          return meteors.length > 0;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;
          const isLight = themeMode === 'light';

          // 1. Whisper-soft starlight horizon rim (keeps top edge calm; brightens locally when meteors pass)
          if (presence > 0.05) {
            ctx.beginPath();
            for (let i = 20; i < n - 20; i += 4) {
              const y = ledge.y + cornerY[i];
              if (i === 20) ctx.moveTo(ledge.x + i, y);
              else ctx.lineTo(ledge.x + i, y);
            }
            ctx.strokeStyle = isLight
              ? `rgba(88,118,210,${0.12 * presence})`
              : `rgba(186,204,255,${0.12 * presence})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }

          // 2. Astronomical stars with tapered 4-point diffraction spikes & stellar temperatures
          const tempsDark = ['196,220,255', '238,244,255', '255,230,192'];
          const tempsLight = ['72,102,196', '92,122,212', '186,142,74'];
          const temps = isLight ? tempsLight : tempsDark;

          for (let idx = 0; idx < stars.length; idx++) {
            const s = stars[idx];
            if (dt > 0 && s.glint > 0) s.glint = Math.max(0, s.glint - dt * 1.9);
            const vis = clamp01((presence * stars.length - idx) * 0.5 + 0.08);
            const tw = (0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(nowSec * s.spd + s.ph), 1.8)) * vis;
            const power = clamp01(tw * 0.92 + s.glint * 0.55);
            if (power < 0.025) continue;
            drawAstronomicalStar(ctx, s.x, s.y, s.r * (1 + s.glint * 0.25), power, temps[s.tempIdx], s.sparkle || s.glint > 0.35);
          }

          // 3. Occasional tapered shooting stars + localized starlight reflection sweeping along the top border
          if (dt > 0 && presence > 0.3) {
            nextMeteorIn -= dt;
            if (nextMeteorIn <= 0) {
              spawnMeteor(false);
              nextMeteorIn = 2.6 + rnd() * 2.8;
            }
          }
          const meteorRgb = isLight ? '74,104,196' : '236,244,255';
          for (let i = meteors.length - 1; i >= 0; i--) {
            const m = meteors[i];
            if (dt > 0) {
              m.life += dt;
              m.x += m.vx * dt;
              m.y += m.vy * dt;
            }
            if (m.life >= m.max || m.y > ledge.y + 4) {
              meteors.splice(i, 1);
              continue;
            }
            const env = Math.sin((m.life / m.max) * Math.PI);

            // Localized cool starlight reflection gliding along the composer top edge beneath the meteor
            const lxCenter = Math.round(m.x - ledge.x);
            const halfSpan = 52;
            const startI = Math.max(20, lxCenter - halfSpan);
            const endI = Math.min(n - 20, lxCenter + halfSpan);
            if (endI > startI) {
              const rg = ctx.createLinearGradient(ledge.x + startI, 0, ledge.x + endI, 0);
              rg.addColorStop(0, `rgba(${meteorRgb},0)`);
              rg.addColorStop(0.5, `rgba(${meteorRgb},${env * (isLight ? 0.38 : 0.52) * presence})`);
              rg.addColorStop(1, `rgba(${meteorRgb},0)`);
              ctx.strokeStyle = rg;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              for (let lx = startI; lx <= endI; lx += 4) {
                const py = ledge.y + cornerY[lx];
                if (lx === startI) ctx.moveTo(ledge.x + lx, py);
                else ctx.lineTo(ledge.x + lx, py);
              }
              ctx.stroke();
            }

            const mag = Math.hypot(m.vx, m.vy) || 1;
            const tx = m.x - (m.vx / mag) * m.tail;
            const ty = m.y - (m.vy / mag) * m.tail;
            const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
            g.addColorStop(0, `rgba(255,255,255,${env * 0.96})`);
            g.addColorStop(0.28, `rgba(${meteorRgb},${env * 0.5})`);
            g.addColorStop(1, `rgba(${meteorRgb},0)`);
            ctx.strokeStyle = g;
            ctx.lineWidth = 1.25;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(m.x, m.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            // Tiny bright head glint
            drawAstronomicalStar(ctx, m.x, m.y, 0.8, env * 0.85, meteorRgb, false);
          }
        },
      };
    }

    // 9. WINTER NEW-YEAR FIREWORKS (Layered willow / dual-ring peony / starburst / crackle micro-fireworks)
    function createWinterFireworksEngine() {
      const rnd = mulberry32(1319);
      const rockets = [];
      const sparks = [];
      const embers = [];  // delicate falling dust motes shed by rising rockets
      const pops = [];    // brief 4-point diffraction star flash at apex ignition
      const flashes = []; // localized reflection glints on the composer top border beneath each burst
      const queued = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      let nextAutoLaunch = 0.75;
      let typeCooldown = 0;
      let lastShape = '';
      let lastColor = -1;

      const DARK_PALETTES = [
        '255,204,96',  // 0: champagne amber gold
        '116,214,255', // 1: glacier ice cyan-blue
        '244,148,212', // 2: twilight rose-violet
        '255,242,208', // 3: warm champagne ivory
        '128,236,212', // 4: cool jade mint
      ];
      const LIGHT_PALETTES = [
        '214,138,24',  // 0: warm amber gold
        '42,134,218',  // 1: crisp sapphire blue
        '204,78,154',  // 2: refined orchid rose
        '188,152,96',  // 3: antique champagne
        '36,158,136',  // 4: muted jade teal
      ];
      const CORE_PAIR = [3, 3, 0, 0, 3];
      const SHAPES = ['willow', 'ring', 'burst', 'crackle'];

      function pickShape() {
        const candidates = SHAPES.filter((s) => s !== lastShape);
        const next = candidates[Math.floor(rnd() * candidates.length)];
        lastShape = next;
        return next;
      }

      function pickColor() {
        // Favor gold, ice-blue, rose, and jade for primary shells; keep ivory mostly as accent/core
        const pool = [0, 1, 2, 4, 0, 1].filter((c) => c !== lastColor);
        const next = pool[Math.floor(rnd() * pool.length)];
        lastColor = next;
        return next;
      }

      function launchRocket(targetU, mini = false, opts = {}) {
        const n = cornerY.length;
        if (n <= 72 || rockets.length >= 12) return;
        const u = typeof targetU === 'number' ? clamp01(targetU) : 0.14 + rnd() * 0.72;
        const lx = Math.round(32 + u * (n - 64));
        const startX = ledge.x + lx;
        const startY = ledge.y + (cornerY[lx] || 0) - 1;
        const scale = typeof opts.scale === 'number' ? opts.scale : mini ? 0.72 : 0.92 + rnd() * 0.18;
        const apexY = typeof opts.apexY === 'number'
          ? opts.apexY
          : mini
            ? 28 + rnd() * 26
            : (scale < 0.8 ? 28 + rnd() * 24 : 15 + rnd() * 26);
        const travel = Math.max(22, startY - apexY);
        const dur = mini ? 0.34 + rnd() * 0.12 : 0.44 + rnd() * 0.16;
        const colorIdx = typeof opts.colorIdx === 'number' && opts.colorIdx >= 0
          ? opts.colorIdx % DARK_PALETTES.length
          : pickColor();
        const coreColorIdx = typeof opts.coreColorIdx === 'number' && opts.coreColorIdx >= 0
          ? opts.coreColorIdx % DARK_PALETTES.length
          : CORE_PAIR[colorIdx];
        const shape = opts.shape || (mini ? (rnd() < 0.4 ? 'burst' : 'ring') : pickShape());
        rockets.push({
          x: startX,
          y: startY,
          startX,
          startY,
          driftX: (rnd() - 0.5) * 14,
          travel,
          t: 0,
          dur,
          mini,
          scale,
          shape,
          colorIdx,
          coreColorIdx,
          emberTimer: 0.05 + rnd() * 0.04,
          trail: [{ x: startX, y: startY }],
        });
      }

      function pushSpark(x, y, vx, vy, colorIdx, opts = {}) {
        if (sparks.length >= 240) return;
        sparks.push({
          x,
          y,
          vx,
          vy,
          colorIdx,
          life: 0,
          max: opts.max || 1.2,
          grav: opts.grav !== undefined ? opts.grav : 22,
          dragBase: opts.dragBase !== undefined ? opts.dragBase : 0.16,
          maxTrail: opts.maxTrail || 8,
          width: opts.width || 0.82,
          headScale: opts.headScale || 1,
          twinklePh: rnd() * Math.PI * 2,
          crackleFlicker: opts.crackleFlicker !== false,
          splitAt: opts.splitAt || 0,
          splitDone: false,
          isChild: !!opts.isChild,
          trail: [{ x, y }],
        });
      }

      function burstAt(rk) {
        const { x, y, mini, scale, shape, colorIdx, coreColorIdx } = rk;
        const s = mini ? 0.68 : scale;

        if (flashes.length < 18) {
          flashes.push({
            x,
            colorIdx,
            life: 0,
            max: mini ? 0.65 : 1.15 * Math.max(0.85, s),
            halfSpan: mini ? 46 : Math.round(56 * Math.max(0.85, s)),
          });
        }

        // Brief 4-point diffraction star flash right at ignition
        if (pops.length < 12) {
          pops.push({
            x,
            y,
            colorIdx: coreColorIdx,
            life: 0,
            max: mini ? 0.14 : 0.2,
            r: mini ? 0.9 : 1.35 * Math.max(0.85, s),
          });
        }

        if (mini) {
          const count = 10;
          const baseSpeed = 24 + rnd() * 12;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.24;
            const spd = baseSpeed * (shape === 'burst' && i % 2 === 1 ? 0.58 : 0.72 + rnd() * 0.36);
            pushSpark(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.85, i % 3 === 0 ? coreColorIdx : colorIdx, {
              max: 0.78 + rnd() * 0.32,
              grav: shape === 'burst' ? 14 : 18,
              dragBase: 0.18,
              maxTrail: 6,
              width: 0.74,
              headScale: 0.88,
            });
          }
          return;
        }

        if (shape === 'willow') {
          const count = Math.round(20 * Math.max(0.85, s));
          const baseSpeed = (44 + rnd() * 16) * s;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
            const spd = baseSpeed * (0.68 + rnd() * 0.42);
            pushSpark(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.82, i % 5 === 0 ? coreColorIdx : colorIdx, {
              max: 1.55 + rnd() * 0.48,
              grav: 27,
              dragBase: 0.14,
              maxTrail: 10,
              width: 0.82,
            });
          }
        } else if (shape === 'ring') {
          const outerCount = Math.round(18 * Math.max(0.85, s));
          const outerSpeed = (48 + rnd() * 14) * s;
          for (let i = 0; i < outerCount; i++) {
            const ang = (i / outerCount) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
            const spd = outerSpeed * (0.9 + rnd() * 0.16);
            pushSpark(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.86, colorIdx, {
              max: 1.25 + rnd() * 0.35,
              grav: 17,
              dragBase: 0.18,
              maxTrail: 8,
              width: 0.84,
            });
          }
          const innerCount = Math.round(10 * Math.max(0.85, s));
          const innerSpeed = outerSpeed * 0.48;
          const offset = rnd() * Math.PI * 2;
          for (let i = 0; i < innerCount; i++) {
            const ang = offset + (i / innerCount) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
            const spd = innerSpeed * (0.86 + rnd() * 0.24);
            pushSpark(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.86, coreColorIdx, {
              max: 0.88 + rnd() * 0.24,
              grav: 13,
              dragBase: 0.2,
              maxTrail: 6,
              width: 0.72,
              headScale: 0.9,
            });
          }
        } else if (shape === 'burst') {
          const pairs = Math.round(11 * Math.max(0.85, s));
          const total = pairs * 2;
          const baseSpeed = (52 + rnd() * 14) * s;
          for (let i = 0; i < total; i++) {
            const isLong = i % 2 === 0;
            const ang = (i / total) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
            const spd = baseSpeed * (isLong ? 0.92 + rnd() * 0.18 : 0.48 + rnd() * 0.16);
            pushSpark(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.84, isLong ? colorIdx : coreColorIdx, {
              max: (isLong ? 1.15 : 0.82) + rnd() * 0.28,
              grav: isLong ? 13 : 10,
              dragBase: 0.22,
              maxTrail: isLong ? 9 : 5,
              width: isLong ? 0.86 : 0.68,
              headScale: isLong ? 1.05 : 0.85,
            });
          }
        } else {
          // crackle: sparser primary rays where a few tips split into delicate secondary sparks
          const count = Math.round(15 * Math.max(0.85, s));
          const baseSpeed = (44 + rnd() * 14) * s;
          const splitPick = new Set();
          const targetSplits = Math.min(5, Math.max(3, Math.round(count * 0.3)));
          while (splitPick.size < targetSplits) {
            splitPick.add(Math.floor(rnd() * count));
          }
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
            const spd = baseSpeed * (0.76 + rnd() * 0.34);
            pushSpark(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.84, colorIdx, {
              max: 1.2 + rnd() * 0.34,
              grav: 19,
              dragBase: 0.16,
              maxTrail: 8,
              width: 0.8,
              splitAt: splitPick.has(i) ? 0.54 + rnd() * 0.14 : 0,
            });
          }
        }
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
          }
        },
        triggerType() {
          // Restrained mini micro-burst on typing (throttled so it stays classy)
          if (typeCooldown <= 0 && rockets.length < 3) {
            typeCooldown = 0.72;
            launchRocket(0.16 + rnd() * 0.68, true);
          }
        },
        triggerSend() {
          // Festive New Year mini-finale: balanced wing volleys leading into a centered dual-ring crown
          const finale = [
            { delay: 0.0, u: 0.18 + rnd() * 0.06, shape: 'willow', colorIdx: 0, coreColorIdx: 3, scale: 0.88 },
            { delay: 0.14, u: 0.78 + rnd() * 0.06, shape: 'burst', colorIdx: 1, coreColorIdx: 3, scale: 0.9 },
            { delay: 0.28, u: 0.34 + rnd() * 0.05, shape: 'crackle', colorIdx: 2, coreColorIdx: 0, scale: 0.86 },
            { delay: 0.42, u: 0.63 + rnd() * 0.05, shape: 'willow', colorIdx: 4, coreColorIdx: 3, scale: 0.88 },
            { delay: 0.58, u: 0.49 + rnd() * 0.04, shape: 'ring', colorIdx: 0, coreColorIdx: 2, scale: 1.16, apexY: 16 },
          ];
          for (let i = 0; i < finale.length && queued.length < 12; i++) {
            queued.push({ mini: false, ...finale[i] });
          }
        },
        hasActiveBurst() {
          return rockets.length > 0 || sparks.length > 0 || embers.length > 0 || pops.length > 0 || flashes.length > 0 || queued.length > 0;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;

          const isLight = themeMode === 'light';
          const palette = isLight ? LIGHT_PALETTES : DARK_PALETTES;

          if (dt > 0) {
            if (typeCooldown > 0) typeCooldown = Math.max(0, typeCooldown - dt);

            // Process staggered send / paired idle queue
            for (let i = queued.length - 1; i >= 0; i--) {
              queued[i].delay -= dt;
              if (queued[i].delay <= 0) {
                const q = queued.splice(i, 1)[0];
                launchRocket(q.u, q.mini, q);
              }
            }

            // Rhythmic idle launches, occasionally paired in depth (lead + smaller companion)
            nextAutoLaunch -= dt;
            if (nextAutoLaunch <= 0 && rockets.length <= 1 && sparks.length < 56) {
              const leadU = 0.16 + rnd() * 0.68;
              launchRocket(leadU, false);
              if (rnd() < 0.38 && queued.length < 10) {
                const companionU = leadU < 0.5
                  ? Math.min(0.84, leadU + 0.24 + rnd() * 0.22)
                  : Math.max(0.16, leadU - 0.24 - rnd() * 0.22);
                queued.push({
                  delay: 0.28 + rnd() * 0.24,
                  u: companionU,
                  mini: false,
                  scale: 0.72 + rnd() * 0.12,
                  apexY: 28 + rnd() * 20,
                });
              }
              nextAutoLaunch = 2.0 + rnd() * 1.4;
            }
          }

          // 1. Subtle localized reflection shimmer along the top border directly under active bursts
          for (let i = flashes.length - 1; i >= 0; i--) {
            const fl = flashes[i];
            if (dt > 0) fl.life += dt;
            if (fl.life >= fl.max) {
              flashes.splice(i, 1);
              continue;
            }
            const k = 1 - fl.life / fl.max;
            const rgb = palette[fl.colorIdx];
            const lxCenter = Math.round(fl.x - ledge.x);
            const halfSpan = fl.halfSpan || 56;
            const startI = Math.max(20, lxCenter - halfSpan);
            const endI = Math.min(n - 20, lxCenter + halfSpan);
            if (endI > startI) {
              const rg = ctx.createLinearGradient(ledge.x + startI, 0, ledge.x + endI, 0);
              rg.addColorStop(0, `rgba(${rgb},0)`);
              rg.addColorStop(0.5, `rgba(${rgb},${k * k * (isLight ? 0.45 : 0.62) * presence})`);
              rg.addColorStop(1, `rgba(${rgb},0)`);
              ctx.strokeStyle = rg;
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              for (let lx = startI; lx <= endI; lx += 4) {
                const py = ledge.y + cornerY[lx];
                if (lx === startI) ctx.moveTo(ledge.x + lx, py);
                else ctx.lineTo(ledge.x + lx, py);
              }
              ctx.stroke();
            }
          }

          // 2. Rising hairline rockets + sparse falling ember motes
          ctx.lineCap = 'round';
          for (let i = rockets.length - 1; i >= 0; i--) {
            const rk = rockets[i];
            if (dt > 0) {
              rk.t += dt / rk.dur;
              const k = easeOutCubic(rk.t);
              rk.x = rk.startX + rk.driftX * k;
              rk.y = rk.startY - rk.travel * k;
              rk.trail.push({ x: rk.x, y: rk.y });
              if (rk.trail.length > 7) rk.trail.shift();

              // Shed tiny drifting gold dust embers while climbing
              rk.emberTimer -= dt;
              if (rk.emberTimer <= 0 && rk.t < 0.88 && embers.length < 48) {
                rk.emberTimer = rk.mini ? 0.14 + rnd() * 0.08 : 0.075 + rnd() * 0.05;
                embers.push({
                  x: rk.x + (rnd() - 0.5) * 1.4,
                  y: rk.y + 1,
                  vx: (rnd() - 0.5) * 7,
                  vy: 7 + rnd() * 10,
                  colorIdx: rk.colorIdx,
                  life: 0,
                  max: 0.34 + rnd() * 0.22,
                  r: 0.48 + rnd() * 0.36,
                });
              }
            }
            if (rk.t >= 1) {
              burstAt(rk);
              rockets.splice(i, 1);
              continue;
            }
            const rgb = palette[rk.colorIdx];
            if (rk.trail.length > 1) {
              const first = rk.trail[0];
              const tg = ctx.createLinearGradient(first.x, first.y, rk.x, rk.y);
              tg.addColorStop(0, `rgba(${rgb},0)`);
              tg.addColorStop(1, `rgba(${rgb},${0.68 * presence})`);
              ctx.strokeStyle = tg;
              ctx.lineWidth = rk.mini ? 0.72 : 0.86;
              ctx.beginPath();
              ctx.moveTo(first.x, first.y);
              for (let j = 1; j < rk.trail.length; j++) ctx.lineTo(rk.trail[j].x, rk.trail[j].y);
              ctx.stroke();
            }
            drawAstronomicalStar(ctx, rk.x, rk.y, rk.mini ? 0.58 : 0.74, 0.9 * presence, rgb, false);
          }

          // Falling ember motes from rocket ascent
          for (let i = embers.length - 1; i >= 0; i--) {
            const em = embers[i];
            if (dt > 0) {
              em.life += dt;
              em.x += em.vx * dt;
              em.y += em.vy * dt;
              em.vx *= Math.pow(0.4, dt);
            }
            if (em.life >= em.max || em.y > ledge.y + 2) {
              embers.splice(i, 1);
              continue;
            }
            const k = 1 - em.life / em.max;
            const rgb = palette[em.colorIdx];
            ctx.fillStyle = `rgba(${rgb},${k * k * 0.75 * presence})`;
            ctx.beginPath();
            ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
            ctx.fill();
          }

          // 3. Brief 4-point diffraction star flash at apex ignition
          for (let i = pops.length - 1; i >= 0; i--) {
            const p = pops[i];
            if (dt > 0) p.life += dt;
            if (p.life >= p.max) {
              pops.splice(i, 1);
              continue;
            }
            const u = p.life / p.max;
            const alpha = (u < 0.25 ? u / 0.25 : Math.pow(1 - (u - 0.25) / 0.75, 1.5)) * presence;
            const radius = p.r * (0.65 + 0.5 * easeOutCubic(u));
            drawAstronomicalStar(ctx, p.x, p.y, radius, alpha, palette[p.colorIdx], true);
          }

          // 4. Hairline gravity-drooping willow, dual-ring, starburst & crackle filaments
          for (let i = sparks.length - 1; i >= 0; i--) {
            const sp = sparks[i];
            if (dt > 0) {
              sp.life += dt;
              const drag = Math.pow(sp.dragBase, dt);
              sp.vx *= drag;
              sp.vy = sp.vy * drag + sp.grav * dt;
              sp.x += sp.vx * dt;
              sp.y += sp.vy * dt;
              sp.trail.push({ x: sp.x, y: sp.y });
              if (sp.trail.length > sp.maxTrail) sp.trail.shift();

              // Secondary miniature crackle split near the tip
              if (sp.splitAt > 0 && !sp.splitDone && sp.life / sp.max >= sp.splitAt) {
                sp.splitDone = true;
                const subCount = 3;
                const subOffset = rnd() * Math.PI * 2;
                for (let s = 0; s < subCount; s++) {
                  const sa = subOffset + (s / subCount) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
                  const ss = 10 + rnd() * 9;
                  pushSpark(sp.x, sp.y, Math.cos(sa) * ss, Math.sin(sa) * ss, 3, {
                    max: 0.36 + rnd() * 0.18,
                    grav: 16,
                    dragBase: 0.22,
                    maxTrail: 4,
                    width: 0.56,
                    headScale: 0.72,
                    isChild: true,
                  });
                }
                if (pops.length < 12) {
                  pops.push({ x: sp.x, y: sp.y, colorIdx: 3, life: 0, max: 0.09, r: 0.55 });
                }
              }
            }
            if (sp.life >= sp.max || sp.y > ledge.y + 4) {
              sparks.splice(i, 1);
              continue;
            }
            const progress = sp.life / sp.max;
            const fade = Math.pow(1 - progress, sp.isChild ? 1.5 : 1.32);
            const crackle = sp.crackleFlicker && progress > 0.52
              ? 0.52 + 0.48 * Math.sin(nowSec * 30 + sp.twinklePh)
              : 1;
            const a = fade * crackle * 0.92 * presence;
            if (a < 0.02) continue;

            const rgb = palette[sp.colorIdx];
            if (sp.trail.length > 1) {
              const tail = sp.trail[0];
              const sg = ctx.createLinearGradient(tail.x, tail.y, sp.x, sp.y);
              sg.addColorStop(0, `rgba(${rgb},0)`);
              sg.addColorStop(0.5, `rgba(${rgb},${a * 0.72})`);
              sg.addColorStop(0.88, `rgba(${rgb},${a * 0.96})`);
              sg.addColorStop(1, `rgba(255,252,246,${a * 0.92})`);
              ctx.strokeStyle = sg;
              ctx.lineWidth = sp.width;
              ctx.beginPath();
              ctx.moveTo(tail.x, tail.y);
              for (let j = 1; j < sp.trail.length; j++) ctx.lineTo(sp.trail[j].x, sp.trail[j].y);
              ctx.stroke();
            }

            // Crisp pinpoint spark head (subtle tinted glow + white pinpoint)
            const hs = sp.headScale;
            ctx.fillStyle = `rgba(${rgb},${clamp01(a * 0.65)})`;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, (progress < 0.25 ? 1.55 : 1.12) * hs, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(255,252,246,${clamp01(a * 1.1)})`;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, (progress < 0.25 ? 0.72 : 0.5) * hs, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      };
    }

    // 10. WINTER FAIRY LIGHTS (Delicate catenary wire + crisp champagne-gold micro bulbs with living idle breeze & shimmer)
    function createWinterLightsEngine() {
      const rnd = mulberry32(1451);
      const bulbs = [];
      const motes = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);
      let swayPos = 0;
      let swayVel = 0;
      let waveSweep = -1;
      let idleSweep = -1;
      let nextIdleSweepIn = 2.4;

      function spawnMote(m, fromTop) {
        m.x = 18 + rnd() * Math.max(10, W - 36);
        m.y = fromTop ? -4 - rnd() * 14 : rnd() * Math.max(12, ledge.y + 4);
        m.vy = 5.5 + rnd() * 7.5;
        m.vx = -3 + rnd() * 6;
        m.r = 0.55 + rnd() * 0.6;
        m.ph = rnd() * Math.PI * 2;
        m.a = 0.28 + rnd() * 0.34;
        return m;
      }

      function seedBulbs() {
        bulbs.length = 0;
        const n = cornerY.length;
        if (n <= 64) return;
        const count = Math.max(7, Math.min(13, Math.round(n / 60)));
        const span = n - 56;
        for (let i = 0; i < count; i++) {
          const u = count === 1 ? 0.5 : i / (count - 1);
          bulbs.push({
            u,
            lx: Math.round(28 + u * span),
            ph: rnd() * Math.PI * 2,
            spd: 1.15 + rnd() * 1.45,
            warm: i % 2 === 0,
            glint: 0,
          });
        }
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
            seedBulbs();
          }
          if (motes.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < 10; i++) motes.push(spawnMote({}, false));
          }
        },
        triggerType() {
          // Gentle elastic spring nudge along the fairy-light wire + subtle 1-2 bulb twinkle
          swayVel += (rnd() < 0.5 ? -1 : 1) * 14;
          if (bulbs.length > 0) {
            const picks = rnd() < 0.5 ? 1 : 2;
            for (let i = 0; i < picks; i++) {
              const b = bulbs[Math.floor(rnd() * bulbs.length)];
              b.glint = Math.max(b.glint, 0.72 + rnd() * 0.24);
            }
          }
        },
        triggerSend() {
          swayVel += 26;
          waveSweep = 0;
        },
        hasActiveBurst() {
          return Math.abs(swayPos) > 0.05 || Math.abs(swayVel) > 0.1 || waveSweep >= 0;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32 || bulbs.length === 0) return;

          if (dt > 0) {
            // Damped harmonic spring for natural wire sway
            const subDt = Math.min(0.03, dt);
            swayVel += (-42 * swayPos - 5.2 * swayVel) * subDt;
            swayPos = Math.max(-5, Math.min(5, swayPos + swayVel * subDt));
            if (waveSweep >= 0) {
              waveSweep += dt * 1.35;
              if (waveSweep > 1.25) waveSweep = -1;
            }
            // Gentle periodic ambient shimmer wave while idle
            if (idleSweep >= 0) {
              idleSweep += dt * 0.42;
              if (idleSweep > 1.25) {
                idleSweep = -1;
                nextIdleSweepIn = 3.8 + rnd() * 2.8;
              }
            } else {
              nextIdleSweepIn -= dt;
              if (nextIdleSweepIn <= 0) idleSweep = -0.15;
            }
          }

          const isLight = themeMode === 'light';
          const wireCol = isLight ? 'rgba(92,102,118,0.42)' : 'rgba(196,204,218,0.28)';

          // 0. Sparse winter night dust / micro snow motes gently drifting in the warm light
          const moteRgb = isLight ? '196,158,86' : '248,236,206';
          for (const m of motes) {
            if (dt > 0) {
              m.y += m.vy * dt;
              m.x += (m.vx + Math.sin(nowSec * 0.9 + m.ph) * 4.5) * dt;
              if (m.y > ledge.y + 12 || m.x < 8 || m.x > W - 8) spawnMote(m, true);
            }
            const nearWire = clamp01(1 - Math.abs(m.y - ledge.y) / 36);
            const fade = clamp01(m.y / 18) * clamp01((ledge.y + 12 - m.y) / 14);
            const twinkle = 0.65 + 0.35 * Math.sin(nowSec * 2.2 + m.ph);
            const a = m.a * (0.55 + 0.45 * nearWire) * fade * twinkle * presence;
            if (a < 0.015) continue;
            ctx.fillStyle = `rgba(${moteRgb},${a})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
          }

          // Helper: scalloped catenary sag with subtle idle breeze + interactive spring sway
          const segments = 3;
          const breezeAt = (u) => {
            const segIdx = Math.min(segments - 1, Math.floor(u * segments));
            return (
              Math.sin(nowSec * 0.85 + segIdx * 1.35) * 0.9 +
              Math.sin(nowSec * 1.45 + u * 4.2) * 0.35
            );
          };
          const wireYAt = (lx, u) => {
            const segU = (u * segments) % 1;
            const arch = Math.sin(segU * Math.PI);
            const sag = arch * 5.2;
            const dyn = arch * (swayPos * 0.55 + breezeAt(u) * 0.65);
            return ledge.y + (cornerY[Math.min(n - 1, Math.max(0, Math.round(lx)))] || 0) + sag + dyn;
          };

          // 1. Hairline catenary wire draped gracefully along the top edge
          ctx.strokeStyle = wireCol;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          const startX = 22;
          const endX = n - 22;
          for (let lx = startX; lx <= endX; lx += 4) {
            const u = (lx - startX) / Math.max(1, endX - startX);
            const wy = wireYAt(lx, u);
            if (lx === startX) ctx.moveTo(ledge.x + lx, wy);
            else ctx.lineTo(ledge.x + lx, wy);
          }
          ctx.stroke();

          // 2. Crisp miniature champagne-gold & warm-white glass bulbs
          for (const b of bulbs) {
            if (dt > 0 && b.glint > 0) b.glint = Math.max(0, b.glint - dt * 1.9);
            const breezeX = breezeAt(b.u) * 0.85;
            const x = ledge.x + b.lx + swayPos * 0.32 + breezeX;
            const wy = wireYAt(b.lx, b.u);
            const by = wy + 3.0;

            const baseTw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(nowSec * b.spd + b.ph));
            const idleBoost = idleSweep >= 0 ? Math.max(0, 1 - Math.abs(b.u - idleSweep) * 3.6) * 0.42 : 0;
            const sweepBoost = waveSweep >= 0 ? Math.max(0, 1 - Math.abs(b.u - waveSweep) * 4.5) : 0;
            const power = clamp01((baseTw * 0.82 + idleBoost + sweepBoost * 0.65 + b.glint * 0.5) * presence);
            const rgb = b.warm
              ? isLight ? '218,152,36' : '255,216,138'
              : isLight ? '196,162,78' : '255,244,214';

            // Tiny dark socket cap
            ctx.fillStyle = isLight ? 'rgba(84,92,106,0.65)' : 'rgba(176,184,198,0.45)';
            ctx.fillRect(x - 1.0, wy, 2.0, 1.6);

            // Crisp glass bulb outline + warm fill
            ctx.fillStyle = `rgba(${rgb},${0.32 + power * 0.58})`;
            ctx.beginPath();
            ctx.ellipse(x, by + 0.8, 1.75, 2.3, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(255,252,238,${0.28 + power * 0.48})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();

            // Sharp astronomical pinpoint filament sparkle (breathes & glints naturally even while idle)
            const showSpikes = sweepBoost > 0.22 || idleBoost > 0.18 || b.glint > 0.28 || baseTw > 0.78;
            drawAstronomicalStar(
              ctx,
              x,
              by + 0.7,
              0.7 + idleBoost * 0.22 + sweepBoost * 0.36 + b.glint * 0.24,
              power * 0.94,
              rgb,
              showSpikes
            );
          }
        },
      };
    }

    // 10. AUTUMN SKY LANTERNS
    // Refined curved rice-paper sky lanterns with inner-flame translucency, subtle ribs, gentle sway, and localized rim glow.
    function createAutumnLanternEngine() {
      const rnd = mulberry32(1091);
      const lanterns = [];
      const bursts = [];
      let W = 0;
      let H = 0;
      let ledge = { x: 0, y: 0, w: 0 };
      let cornerY = new Float32Array(0);

      function spawnLantern(lt, fromBottom) {
        const n = Math.max(48, cornerY.length);
        const lx = 28 + rnd() * (n - 56);
        const depth = 0.55 + rnd() * 0.45; // 0.55 (far) .. 1.0 (near)
        lt.x = ledge.x + lx;
        lt.y = fromBottom ? ledge.y + (cornerY[Math.floor(lx)] || 0) - 2 : 14 + rnd() * Math.max(12, ledge.y - 20);
        lt.vy = -(5.5 + depth * 6.5 + rnd() * 2.5);
        lt.w = (4.8 + rnd() * 2.6) * depth;
        lt.h = lt.w * 1.32;
        lt.depth = depth;
        lt.ph = rnd() * Math.PI * 2;
        lt.sw = 0.55 + rnd() * 0.75;
        lt.flickerSpd = 3.2 + rnd() * 3.4;
        return lt;
      }

      function drawLantern(ctx, x, y, w, h, alpha, tilt, flicker, isLight) {
        if (alpha < 0.02 || w < 1.2) return;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);

        // 1. Tight, exponential-falloff warm inner aura (never a muddy big yellow disc)
        const haloR = w * 2.05;
        const hg = ctx.createRadialGradient(0, h * 0.12, 0, 0, h * 0.12, haloR);
        const haloRgb = isLight ? '234,142,42' : '255,176,78';
        hg.addColorStop(0, `rgba(${haloRgb},${alpha * flicker * (isLight ? 0.24 : 0.34)})`);
        hg.addColorStop(0.42, `rgba(${haloRgb},${alpha * flicker * (isLight ? 0.08 : 0.11)})`);
        hg.addColorStop(1, `rgba(${haloRgb},0)`);
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, h * 0.12, haloR, 0, Math.PI * 2);
        ctx.fill();

        // 2. Curved, full-bodied rice-paper lantern dome silhouette
        ctx.beginPath();
        ctx.moveTo(-w * 0.28, h * 0.48);
        ctx.bezierCurveTo(-w * 0.58, h * 0.08, -w * 0.56, -h * 0.42, 0, -h * 0.52);
        ctx.bezierCurveTo(w * 0.56, -h * 0.42, w * 0.58, h * 0.08, w * 0.28, h * 0.48);
        ctx.closePath();

        // Translucent rice-paper glow: hot incandescent core at bottom -> warm amber -> deeper burnt-orange crown
        const lg = ctx.createRadialGradient(0, h * 0.28, w * 0.06, 0, -h * 0.04, h * 0.78);
        lg.addColorStop(0, `rgba(255,250,224,${alpha * 0.98})`);
        lg.addColorStop(0.32, `rgba(255,214,124,${alpha * 0.94})`);
        lg.addColorStop(0.72, `rgba(${isLight ? '224,116,32' : '242,134,48'},${alpha * 0.88})`);
        lg.addColorStop(1, `rgba(${isLight ? '176,72,22' : '188,76,28'},${alpha * 0.78})`);
        ctx.fillStyle = lg;
        ctx.fill();

        // Subtle warm edge definition
        ctx.strokeStyle = `rgba(${isLight ? '164,68,20' : '255,198,118'},${alpha * 0.32})`;
        ctx.lineWidth = 0.45;
        ctx.stroke();

        // 3. Whisper-thin vertical bamboo paper ribs (adds miniature craftsmanship)
        if (w > 3.6) {
          ctx.strokeStyle = `rgba(${isLight ? '148,62,20' : '168,68,24'},${alpha * 0.28})`;
          ctx.lineWidth = 0.4;
          ctx.beginPath();
          ctx.moveTo(-w * 0.14, h * 0.46);
          ctx.quadraticCurveTo(-w * 0.28, -h * 0.04, 0, -h * 0.5);
          ctx.moveTo(w * 0.14, h * 0.46);
          ctx.quadraticCurveTo(w * 0.28, -h * 0.04, 0, -h * 0.5);
          ctx.stroke();
        }

        // 4. Tiny dark-bronze bottom collar rim + luminous inner flame bead
        ctx.strokeStyle = `rgba(${isLight ? '118,52,18' : '132,58,24'},${alpha * 0.65})`;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(-w * 0.28, h * 0.48);
        ctx.lineTo(w * 0.28, h * 0.48);
        ctx.stroke();

        ctx.fillStyle = `rgba(255,253,238,${clamp01(alpha * flicker * 1.1)})`;
        ctx.beginPath();
        ctx.ellipse(0, h * 0.34, Math.max(0.55, w * 0.14), Math.max(0.75, h * 0.14), 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      function drawRimReflection(ctx, x, strength, n, isLight) {
        if (strength < 0.03) return;
        const lxCenter = Math.round(x - ledge.x);
        const halfSpan = 34;
        const startI = Math.max(20, lxCenter - halfSpan);
        const endI = Math.min(n - 20, lxCenter + halfSpan);
        if (endI <= startI) return;
        const rgb = isLight ? '224,132,38' : '255,196,104';
        const rg = ctx.createLinearGradient(ledge.x + startI, 0, ledge.x + endI, 0);
        rg.addColorStop(0, `rgba(${rgb},0)`);
        rg.addColorStop(0.5, `rgba(${rgb},${strength * (isLight ? 0.38 : 0.52)})`);
        rg.addColorStop(1, `rgba(${rgb},0)`);
        ctx.strokeStyle = rg;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let lx = startI; lx <= endI; lx += 4) {
          const py = ledge.y + cornerY[lx];
          if (lx === startI) ctx.moveTo(ledge.x + lx, py);
          else ctx.lineTo(ledge.x + lx, py);
        }
        ctx.stroke();
      }

      return {
        resize(w, h, l) {
          W = w;
          H = h;
          ledge = l;
          const n = Math.max(2, Math.round(ledge.w));
          if (n !== cornerY.length) {
            cornerY = new Float32Array(n);
            for (let i = 0; i < n; i++) cornerY[i] = computeCornerDrop(i, n, 26);
          }
          if (lanterns.length === 0 && W > 0 && H > 0) {
            for (let i = 0; i < 7; i++) lanterns.push(spawnLantern({}, false));
          }
        },
        triggerType() {
          // Gentle warm updraft lifts lanterns slightly faster
          for (const lt of lanterns) lt.y -= 1.0 * lt.depth;
        },
        triggerSend() {
          const n = cornerY.length;
          if (n <= 56) return;
          for (let i = 0; i < 4 && bursts.length < 24; i++) {
            const lx = 32 + Math.floor(((i + 0.3 + rnd() * 0.4) / 4) * (n - 64));
            bursts.push({
              x: ledge.x + lx,
              y: ledge.y + cornerY[lx] - 2,
              vx: (rnd() - 0.5) * 12,
              vy: -(16 + rnd() * 14),
              w: 5.4 + rnd() * 2.2,
              ph: rnd() * Math.PI * 2,
              life: 0,
              max: 1.9 + rnd() * 0.7,
            });
          }
        },
        hasActiveBurst() {
          return bursts.length > 0;
        },
        stepAndDraw(ctx, nowSec, dt, themeMode, presence = 1) {
          ctx.clearRect(0, 0, W, H);
          const n = cornerY.length;
          if (W <= 0 || H <= 0 || n <= 32) return;
          const isLight = themeMode === 'light';

          // 1. Ambient rising rice-paper lanterns + localized warm reflection on the top border when launching
          for (let idx = 0; idx < lanterns.length; idx++) {
            const lt = lanterns[idx];
            const swayVel = Math.sin(nowSec * lt.sw + lt.ph) * 5.2;
            if (dt > 0) {
              lt.y += lt.vy * dt;
              lt.x += swayVel * dt;
              if (lt.y < -14) spawnLantern(lt, true);
            }
            const heightRatio = clamp01(lt.y / Math.max(1, ledge.y));
            const scale = 0.66 + 0.34 * heightRatio;
            const edgeFade = clamp01(lt.y / 22) * clamp01((ledge.y - lt.y + 6) / 14);
            const nearLedge = clamp01(1 - Math.max(0, ledge.y - lt.y) / 34);
            const flicker = 0.88 + 0.12 * Math.sin(nowSec * lt.flickerSpd + lt.ph);
            const tilt = swayVel * 0.018;
            const alpha = (0.55 + 0.4 * lt.depth) * edgeFade * presence;

            if (nearLedge > 0.04) {
              drawRimReflection(ctx, lt.x, nearLedge * alpha * 0.9, n, isLight);
            }
            drawLantern(ctx, lt.x, lt.y, lt.w * scale, lt.h * scale, alpha, tilt, flicker, isLight);
          }

          // 2. Released burst lanterns on send
          for (let i = bursts.length - 1; i >= 0; i--) {
            const b = bursts[i];
            if (dt > 0) {
              b.life += dt;
              b.x += (b.vx + Math.sin(nowSec * 1.4 + b.ph) * 6) * dt;
              b.y += b.vy * dt;
            }
            if (b.life >= b.max) {
              bursts.splice(i, 1);
              continue;
            }
            const k = 1 - b.life / b.max;
            const scale = 0.68 + 0.32 * k;
            const nearLedge = clamp01(1 - Math.max(0, ledge.y - b.y) / 36);
            const flicker = 0.9 + 0.1 * Math.sin(nowSec * 5.2 + b.ph);
            if (nearLedge > 0.04) {
              drawRimReflection(ctx, b.x, nearLedge * k, n, isLight);
            }
            drawLantern(ctx, b.x, b.y, b.w * scale, b.w * 1.32 * scale, k * 0.94, b.vx * 0.01, flicker, isLight);
          }
        },
      };
    }

    function createTopLayerEngine(presetId) {
      switch (presetId) {
        case 'winter-snow':
          return createWinterSnowTopEngine();
        case 'winter-fireworks':
          return createWinterFireworksEngine();
        case 'winter-lights':
          return createWinterLightsEngine();
        case 'spring-sakura':
        case 'autumn-maple':
        case 'autumn-ginkgo':
          return createFallingBotanicalEngine(presetId);
        case 'spring-rain':
          return createRainEngine(presetId);
        case 'spring-dandelion':
          return createDandelionEngine();
        case 'summer-firefly':
          return createFireflyEngine();
        case 'summer-tide':
          return createSummerTideEngine();
        case 'summer-meteor':
          return createSummerMeteorEngine();
        case 'autumn-lantern':
          return createAutumnLanternEngine();
        default:
          return createWinterSnowTopEngine();
      }
    }

    // END AGY seasonal engine

    // An ordinary send freezes the draft until acceptance. Failure leaves it intact.
    function acceptedSend(previous, current) {
      return !!previous?.sending && (previous.length > 0 || previous.attached) &&
        !current.sending && !current.length && !current.attached
    }

    const cornerRestore = 900
    function smooth(t) {
      t = clamp01(t)
      return t * t * (3 - 2 * t)
    }

    function clearingDuration(from) {
      return Math.round(lerp(240, cornerRestore, clamp01((1 - from) / .94)))
    }

    function cornerTransition(from, goal, start, previous) {
      // Retyping a few characters during recovery should cap the original sweep,
      // not restart it with the faster backspace curve.
      if (previous?.clearing && from < previous.goal && goal > from) {
        return { ...previous, goal, start: Math.min(previous.start, start) }
      }
      return { from, goal, start, clearing: goal === 1 }
    }

    function cornerGrowth({ from, goal, start, clearing }, now) {
      const duration = clearing ? clearingDuration(from) : goal > from ? 460 : 240
      const t = clamp01((now - start) / duration)
      if (t === 1) return goal
      if (clearing) return Math.min(goal, lerp(from, 1, smooth(t)))
      return lerp(from, goal, easeOutCubic(t))
    }

    function cornerMotion(win, canAnimate, draw) {
      const queue = frameQueue(win, step)
      let grow, goal, transition, last = 0
      function settle() {
        queue.cancel()
        transition = undefined
        grow = goal
        draw(grow)
      }
      function step(now) {
        last = now
        const next = cornerGrowth(transition, now)
        if (next !== grow) { grow = next; draw(grow) }
        if (grow !== goal) queue.request(now + 1000 / 30)
      }
      function update(length) {
        const next = targetGrowFromTextLen(length)
        if (next === goal) return
        goal = next
        if (grow === goal) { queue.cancel(); transition = undefined; return }
        if (grow === undefined || !canAnimate()) return settle()
        const now = win.performance.now()
        transition = cornerTransition(grow, goal, now, transition)
        queue.request(Math.max(last + 1000 / 30, transition.start))
      }
      function snap(length) {
        goal = targetGrowFromTextLen(length)
        settle()
      }
      return {
        update, snap, settle, redraw: () => draw(grow), dispose: queue.cancel,
        blur() { if (grow !== goal) settle() },
      }
    }

    // Only drive the settings canvases. No editor, message or session is involved.
    function previewPlayback(win, level, update, setPlaying) {
      let timer = null
      function dispose() {
        if (timer !== null) win.clearTimeout(timer)
        timer = null
      }
      function edit(length) {
        if (timer !== null) {
          dispose()
          setPlaying(false)
        }
        update(length, false)
      }
      function play(length) {
        if (timer !== null || level === 'still') return false
        setPlaying(true)
        update(0, true)
        const restore = length ? clearingDuration(targetGrowFromTextLen(length)) : 900
        timer = win.setTimeout(() => {
          timer = null
          setPlaying(false)
        }, Math.max(700, restore) + 50)
        return true
      }
      return {
        play, edit, dispose,
        cancel() { if (timer !== null) edit(0) },
      }
    }

    // Overhanging top canvas dimensions mirroring agy-seasonal-touches's flush-edge alignment.
    const topGeo = {
      composer: { side: 16, above: 96, below: 28, topOffset: -96.5 },
      preview: { side: 12, above: 84, below: 28, topOffset: -84.5 },
    }

    function warmEngine(engine, ctx, themeMode, steps, stepDt = .05) {
      let sec = 0
      for (let i = 0; i < steps; i++) {
        sec += stepDt
        engine.stepAndDraw(ctx, sec, stepDt, themeMode, 1)
      }
      return sec
    }

    // Keep one live composer top-layer engine per window so switching sessions
    // (whether remounted or revealed from cache) continues seamlessly without resetting particles.
    const sharedEngines = new WeakMap()
    function getSharedEngine(doc, scene, now) {
      let entry = sharedEngines.get(doc)
      if (entry?.scene === scene) {
        const continuous = entry.visible > 0 || now - entry.at < 1500
        entry.at = now
        return { entry, continuous }
      }
      entry = {
        scene,
        engine: createTopLayerEngine(cornerPresets[scene]),
        phase: 0,
        warmed: false,
        cardW: 0,
        visible: 0,
        at: now,
      }
      sharedEngines.set(doc, entry)
      return { entry, continuous: false }
    }

    function isSharedContinuous(doc, scene, now) {
      const entry = sharedEngines.get(doc)
      return !!entry && entry.scene === scene && (entry.visible > 0 || now - entry.at < 1500)
    }

    function animateTop(canvas, card, scene, dark, level, { shared, viewport = canvas, preview = false, onPause } = {}) {
      const doc = canvas.ownerDocument, win = doc.defaultView, ctx = canvas.getContext('2d')
      if (!ctx) return
      const still = level === 'still', lively = level === 'lively'
      const themeMode = dark ? 'dark' : 'light'
      const geo = preview ? topGeo.preview : topGeo.composer
      const totalH = geo.above + geo.below
      const state = shared ?? {
        scene,
        engine: createTopLayerEngine(cornerPresets[scene]),
        phase: 0,
        warmed: false,
        cardW: 0,
        visible: 0,
        at: 0,
      }
      const { engine } = state
      let cardW = 0, visible = false, painted = false, countedVisible = false
      let lastLength = 0, lastTypeAt = 0
      function setVisibleState(next) {
        if (next === countedVisible) return
        countedVisible = next
        state.visible = max(0, (state.visible || 0) + (next ? 1 : -1))
        state.at = win.performance.now()
      }
      function draw(dt) {
        if (!cardW) return
        engine.stepAndDraw(ctx, state.phase, dt, themeMode, 1)
        painted = true
      }
      const loop = motionLoop(win, level, dt => {
        const step = min(.05, dt)
        state.phase += step * (lively ? 1.15 : .88)
        state.at = win.performance.now()
        draw(step)
      })
      const events = ['pointermove', 'pointerdown', 'keydown', 'wheel']
      let listening = false, disposed = false
      function setActive(active) {
        if (still || active === listening) return
        listening = active
        loop.setActive(active)
        if (!active) {
          state.at = win.performance.now()
          if (!disposed) onPause?.()
        }
        for (const event of events) {
          if (active) win.addEventListener(event, loop.wake, { passive: true, capture: true })
          else win.removeEventListener(event, loop.wake, true)
        }
      }
      function sync() {
        if (disposed) return
        const ready = cardW > 0 && !doc.hidden
        setActive(ready && visible && doc.hasFocus())
        if (ready && !painted) {
          if (!state.warmed) {
            state.warmed = true
            state.phase = max(state.phase, warmEngine(engine, ctx, themeMode, still ? 32 : 8, .05))
          } else {
            draw(0)
          }
          state.at = win.performance.now()
          painted = true
        }
      }
      function applyWidth(rawW) {
        const nextW = Math.round(rawW)
        if (nextW <= 0) return
        const canvasW = nextW + geo.side * 2
        const ratio = min(2, win.devicePixelRatio || 1)
        const pxW = Math.max(1, Math.round(canvasW * ratio))
        const pxH = Math.max(1, Math.round(totalH * ratio))
        const bitmapChanged = canvas.width !== pxW || canvas.height !== pxH
        if (bitmapChanged) {
          canvas.width = pxW
          canvas.height = pxH
        }
        canvas.style.width = canvasW + 'px'
        canvas.style.height = totalH + 'px'
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        cardW = nextW
        if (state.cardW !== cardW) {
          state.cardW = cardW
          engine.resize(canvasW, totalH, { x: geo.side - 5, y: geo.above, w: cardW + 10 })
          painted = false
        } else if (bitmapChanged) {
          painted = false
        }
        sync()
      }
      // Measure and paint synchronously before the first browser frame to prevent a 1-frame blank flash.
      applyWidth(card.getBoundingClientRect().width)
      const resize = new win.ResizeObserver(([entry]) => applyWidth(entry.borderBoxSize[0].inlineSize))
      const view = still ? null : new win.IntersectionObserver(([entry]) => {
        const nextVisible = entry.isIntersecting
        if (nextVisible && !visible) painted = false
        visible = nextVisible
        setVisibleState(nextVisible)
        sync()
      })
      resize.observe(card, { box: 'border-box' })
      view?.observe(viewport)
      doc.addEventListener('visibilitychange', sync)
      if (!still) { win.addEventListener('focus', sync); win.addEventListener('blur', sync) }
      return {
        get phase() { return state.phase },
        syncLength(length) { lastLength = length },
        input(length, sent, changed) {
          if (still) return
          const added = length > lastLength
          lastLength = length
          if (!listening) return
          if (sent) {
            engine.triggerSend()
            loop.wake()
          } else if (changed && added) {
            const now = win.performance.now()
            const gap = lively ? 110 : 180
            if (now - lastTypeAt >= gap) {
              lastTypeAt = now
              engine.triggerType(1)
            }
            loop.wake()
          }
        },
        dispose() {
          disposed = true
          setVisibleState(false)
          setActive(false)
          state.at = win.performance.now()
          view?.disconnect(); resize.disconnect(); doc.removeEventListener('visibilitychange', sync)
          win.removeEventListener('focus', sync); win.removeEventListener('blur', sync)
        },
      }
    }

    // DSH's overlay anchor has zero height. Observe the owning card's border box,
    // not the editor or any of the controls. Only the decoration canvas is resized.
    function CornerLayer({ scene, level, dark, inputRef, preview = false }) {
      const ref = useRef(null)
      useLayoutEffect(() => {
        const canvas = ref.current, win = canvas.ownerDocument.defaultView
        const card = preview ? canvas.parentElement : canvas.closest('[data-composer-card]')
        const ctx = canvas.getContext('2d')
        if (!card || !ctx) return
        let width = 0, height = 0, topRightRadius, bottomLeftRadius
        const doc = canvas.ownerDocument
        const motion = cornerMotion(win, () => level !== 'still' && width && height && !doc.hidden && doc.hasFocus(), draw)
        function draw(grow) {
          if (!width || !height || grow === undefined || doc.hidden) return
          renderCornerLayer({ ctx, width, height, grow, topRightRadius, bottomLeftRadius,
            presetId: cornerPresets[scene], themeMode: dark ? 'dark' : 'light' })
        }
        function applyBox(nextW, nextH) {
          const style = win.getComputedStyle(card)
          const nextTR = parseFloat(style.borderTopRightRadius) || 0
          const nextBL = parseFloat(style.borderBottomLeftRadius) || 0
          const ratio = min(2, win.devicePixelRatio || 1)
          const px = Math.round(nextW * ratio), py = Math.round(nextH * ratio)
          const changed = canvas.width !== px || canvas.height !== py ||
            width !== nextW || height !== nextH || topRightRadius !== nextTR || bottomLeftRadius !== nextBL
          width = nextW; height = nextH
          topRightRadius = nextTR; bottomLeftRadius = nextBL
          canvas.style.borderRadius = style.borderRadius
          if (canvas.width !== px) canvas.width = px
          if (canvas.height !== py) canvas.height = py
          canvas.style.height = height + 'px'
          ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
          if (!width || !height) motion.settle()
          else if (changed) motion.redraw()
        }
        if (preview) motion.update(0)
        inputRef.current = motion
        // Measure synchronously before the first paint so corners never blink empty on mount.
        const rect = card.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) applyBox(rect.width, rect.height)
        const observer = new win.ResizeObserver(([entry]) => {
          const box = entry.borderBoxSize[0]
          applyBox(box.inlineSize, box.blockSize)
        })
        doc.addEventListener('visibilitychange', motion.settle)
        win.addEventListener('blur', motion.blur)
        observer.observe(card, { box: 'border-box' })
        return () => {
          doc.removeEventListener('visibilitychange', motion.settle)
          win.removeEventListener('blur', motion.blur)
          observer.disconnect(); motion.dispose()
          inputRef.current = null
        }
      }, [scene, dark, level, preview, inputRef])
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

    function Scenery({ useInput, sessionId, scene, level, dark }) {
      const root = useRef(null), canvas = useRef(null), engine = useRef(null)
      const previous = useRef(null), sessionRef = useRef(sessionId), continuousScene = useRef(null)
      const corners = useRef(null)
      const length = useInput(s => s.draft.length)
      const sending = useInput(s => s.phase === 'sending')
      const attached = useInput(s => s.attachmentIds.length > 0)
      if (continuousScene.current !== scene && isSharedContinuous(window.document, scene, window.performance.now())) {
        continuousScene.current = scene
      }
      useLayoutEffect(() => {
        const el = canvas.current, card = el.closest('[data-composer-card]')
        if (!card) return
        const doc = el.ownerDocument, clock = doc.defaultView.performance
        const { entry, continuous } = getSharedEngine(doc, scene, clock.now())
        if (continuous) continuousScene.current = scene
        root.current.toggleAttribute('data-sst-continuous', continuousScene.current === scene)
        const instance = animateTop(el, card, scene, dark, level, { shared: entry })
        engine.current = instance
        return () => {
          if (!instance) return
          instance.dispose()
        }
      }, [scene, dark, level])
      useLayoutEffect(() => {
        const current = { length, sending, attached }
        if (sessionRef.current !== sessionId || previous.current === null) {
          sessionRef.current = sessionId
          engine.current?.syncLength(length)
          corners.current?.snap(length)
        } else {
          const prev = previous.current
          const sent = acceptedSend(prev, current)
          engine.current?.input(length, sent, length !== prev.length)
          corners.current?.update(length)
        }
        previous.current = current
      }, [sessionId, length, sending, attached, scene, dark, level])
      return h('div', {
        ref: root, style: { display: 'contents' },
        'data-sst-continuous': continuousScene.current === scene ? '' : undefined,
        // A cached composer can be shown again without remounting Scenery.
        onAnimationEnd(e) {
          if (e.animationName === 'sst-enter') {
            continuousScene.current = scene
            e.currentTarget.setAttribute('data-sst-continuous', '')
          }
        },
      },
        h('style', null, entranceCss), h(CornerLayer, { scene, level, dark, inputRef: corners }),
        h('canvas', { ref: canvas, ...layerProps(scene, level), style: {
          position: 'absolute', left: -topGeo.composer.side, top: topGeo.composer.topOffset,
          zIndex: 2, display: 'block', pointerEvents: 'none', userSelect: 'none',
        } }))
    }

    function Preview({ scene, dark }) {
      const ref = useRef(null)
      useLayoutEffect(() => {
        const c = ref.current.getContext('2d')
        if (!c) return
        const w = 108, height = 42, ledgeY = 33
        c.setTransform(2, 0, 0, 2, 0, 0)
        const eng = createTopLayerEngine(cornerPresets[scene])
        eng.resize(w, height, { x: 4, y: ledgeY, w: w - 8 })
        warmEngine(eng, c, dark ? 'dark' : 'light', 36, .05)
      }, [scene, dark])
      return h('canvas', { ref, width: 216, height: 84, 'aria-hidden': true })
    }

    function LivePreview({ scene, dark, level, reduced, label, t }) {
      const ref = useRef(null), cardRef = useRef(null), corners = useRef(null), playback = useRef(null)
      const editor = useRef(null)
      const [playing, setPlaying] = useState(false)
      const still = level === 'still'
      useLayoutEffect(() => {
        const win = ref.current.ownerDocument.defaultView
        const instance = animateTop(ref.current, cardRef.current, scene, dark, level, {
          preview: true,
          viewport: cardRef.current.parentElement,
          onPause() {
            playback.current?.cancel()
            corners.current?.blur()
          },
        })
        playback.current = previewPlayback(win, level, (length, sent) => {
          instance?.input(length, sent, true)
          corners.current?.update(length)
        }, setPlaying)
        setPlaying(false)
        // Keep test text in this one native field when comparing scenes.
        if (editor.current.value.length) playback.current.edit(editor.current.value.length)
        return () => {
          playback.current.dispose(); playback.current = null
          instance?.dispose()
        }
      }, [scene, dark, level])
      return h('div', { className: 'sst-live-stage' },
        h('label', { ref: cardRef, className: 'sst-status sst-try' },
          h(CornerLayer, { scene, level, dark, preview: true, inputRef: corners }),
          h('canvas', { ref, ...layerProps(scene, level), style: {
            position: 'absolute', left: -topGeo.preview.side, top: topGeo.preview.topOffset,
            zIndex: 2, display: 'block', pointerEvents: 'none', userSelect: 'none',
          } }),
          h('span', { role: 'status' }, label),
          h('textarea', { ref: editor, rows: 2, placeholder: t('tryText'), 'aria-label': t('testLabel'),
            autoComplete: 'off', spellCheck: false,
            onKeyDown: e => { if (e.key === 'Enter') e.stopPropagation() },
            onInput: e => playback.current?.edit(e.currentTarget.value.length) })),
        h('div', { className: 'sst-row sst-actions' },
          h('button', { type: 'button', disabled: still, 'aria-disabled': still || playing,
            onClick: () => {
              if (still || playing) return
              cardRef.current.parentElement.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
              const field = editor.current
              if (playback.current?.play(field.value.length)) field.value = ''
            } },
            h('span', { 'aria-hidden': true }, '▶'), t(playing ? 'playing' : 'previewSend')),
          h('small', null, t(reduced ? 'reduced' : still ? 'previewStill' : 'previewHint'))))
    }

    const css = `
      ${entranceCss}
      .sst-panel { color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.5; min-width:0; }
      .sst-panel .sst-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      .sst-panel strong { margin-inline-end:auto; font-size:14px; font-weight:600; }
      .sst-panel .sst-live-stage { position:relative; padding-top:86px; }
      .sst-panel .sst-status { display:grid; position:relative; place-items:center; min-height:70px; padding:0 14px;
        background:var(--dsw-alias-bg-layer-1); border-radius:16px; font-size:13px; color:var(--dsw-alias-label-primary); }
      .sst-panel .sst-try { display:block; cursor:text; margin:0 12px; padding:12px 18px; box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1); }
      .sst-panel .sst-try span { position:relative; z-index:1; font-size:12px; color:var(--dsw-alias-label-secondary); }
      .sst-panel .sst-try:focus-within span { color:var(--dsw-alias-label-primary); text-decoration:underline; text-underline-offset:3px; }
      .sst-panel .sst-try textarea { display:block; position:relative; z-index:1; width:100%; box-sizing:border-box; resize:none;
        padding:0; margin:5px 0 0; background:transparent; font:inherit; color:inherit; border:0; outline:none; }
      .sst-panel .sst-try textarea:focus { outline:none; box-shadow:none; }
      .sst-panel .sst-try textarea::placeholder { color:var(--dsw-alias-label-secondary); }
      .sst-panel .sst-resume { display:flex; align-items:center; min-height:42px; margin:8px 2px 6px; color:var(--dsw-alias-label-secondary); }
      .sst-panel button { font:inherit; color:inherit; cursor:pointer; border:1px solid var(--dsw-alias-border-l1);
        background:var(--dsw-alias-bg-layer-1); border-radius:9px; box-sizing:border-box; min-height:32px; padding:4px 10px; }
      .sst-panel .sst-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin:12px 0 16px; }
      .sst-panel .sst-grid button { position:relative; min-width:0; padding:5px 3px 7px; overflow-wrap:anywhere; }
      .sst-panel button canvas { display:block; width:min(100%,108px); height:42px; margin:0 auto 3px; pointer-events:none; }
      @media (hover:hover) { .sst-panel button:hover:not(:disabled,[aria-disabled=true]) { background:var(--dsw-alias-bg-layer-2); } }
      .sst-panel button[aria-pressed=true] { border-color:var(--dsw-alias-brand-primary); font-weight:600;
        background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent); }
      .sst-panel .sst-grid button[aria-pressed=true]::after { position:absolute; content:'✓'; top:2px; right:6px; color:var(--dsw-alias-brand-primary); }
      .sst-panel button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .sst-panel button:disabled { opacity:.5; cursor:default; }
      .sst-panel .sst-foot { border-top:1px solid var(--dsw-alias-border-l1); padding-top:14px; }
      .sst-panel small { display:block; margin-top:8px; font-size:12px; color:var(--dsw-alias-label-secondary); }
      .sst-panel .sst-actions { margin-top:10px; gap:6px 10px; }
      .sst-panel .sst-actions button { display:inline-flex; align-items:center; gap:6px; min-width:7em; justify-content:center; }
      .sst-panel .sst-actions button[aria-disabled=true] { cursor:default; }
      .sst-panel .sst-actions button span { font-size:10px; }
      .sst-panel .sst-actions small { margin:0; flex:1 1 12em; }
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
        scene === 'off' ? h('div', null,
          h('div', { className: 'sst-resume' }, t('resume')),
          h('div', { className: 'sst-status', role: 'status' }, label))
          : h(LivePreview, { scene, level, dark, reduced, label, t }),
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
          return view.scene === 'off' ? null : h(Scenery, { ...view, useInput: props.useInput, sessionId: props.sessionId })
        }
        function ConfigPage(props) {
          const view = useView(props)
          return props.view === 'summary' ? props.t(view.scene === 'off' ? 'disabled' : view.scene)
            : h(Picker, { ...view, prefs, t: props.t })
        }
        ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay', id: 'seasonal-touches', order: -5,
        }, Overlay))
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config', key: '@local/seasonal-touches', locale: NS,
        }, ConfigPage))
      },
    }
  },
})
