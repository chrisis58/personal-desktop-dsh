import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

// Inspect the view model and pure Canvas engine inside the single-file client.
const source = readFileSync(new URL('../plugins/seasonal-touches/client.js', import.meta.url), 'utf8')
const start = source.indexOf('const NS =')
const engineStart = source.indexOf('// BEGIN AGY seasonal engine')
const cornerLayerStart = source.indexOf('function CornerLayer(')
assert.ok(start > 0 && engineStart > start && cornerLayerStart > engineStart)

const model = vm.runInNewContext(source.slice(start, engineStart) +
  '\n;({ preferences, resolveView, layerProps, frameQueue, motionLoop, scenes, cornerPresets, en, zh, KEY })')
const { preferences, resolveView, layerProps, scenes, cornerPresets, en, zh, KEY } = model

class MockPath2D {
  moveTo(...args) { for (const n of args) assert.ok(Number.isFinite(n)) }
  lineTo(...args) { for (const n of args) assert.ok(Number.isFinite(n)) }
  closePath() {}
}

const agy = vm.runInNewContext(source.slice(engineStart, cornerLayerStart) +
  '\n;({ targetGrowFromTextLen, CORNER_PALETTES, getWinterCornerData, renderCornerLayer, createTopLayerEngine,' +
  ' acceptedSend, clearingDuration, cornerTransition, cornerGrowth, cornerMotion, previewPlayback, topGeo, warmEngine, sharedEngines, getSharedEngine, isSharedContinuous })',
  { frameQueue: model.frameQueue, cornerPresets, Path2D: MockPath2D, min: Math.min, max: Math.max })

test('all DSH scenes map to unique AGY corner palettes for both themes', () => {
  assert.deepEqual(Object.keys(cornerPresets), Array.from(scenes))
  assert.deepEqual(Object.values(cornerPresets).sort(), Object.keys(agy.CORNER_PALETTES).sort())
  assert.equal(cornerPresets.seeds, 'spring-dandelion')
  for (const palette of Object.values(agy.CORNER_PALETTES)) {
    for (const mode of ['light', 'dark']) assert.ok(palette[mode].rimAlpha > 0)
  }
})

test('all twelve upstream top-overlay engines render full, thumbnail, typing and send frames with finite calls', () => {
  const finite = (...args) => { for (const v of args) if (typeof v === 'number') assert.ok(Number.isFinite(v)) }
  let drawCalls = 0
  const ctx = {
    canvas: { ownerDocument: { defaultView: { Path2D: MockPath2D } } },
    save() {}, restore() {}, beginPath() {}, closePath() {},
    fill() { drawCalls++ }, stroke() { drawCalls++ },
    clearRect: finite, translate: finite, rotate: finite, scale: finite,
    moveTo: finite, lineTo: finite, arc: finite, ellipse: finite,
    bezierCurveTo: finite, quadraticCurveTo: finite, roundRect: finite, fillRect: finite,
    createLinearGradient(...args) {
      finite(...args)
      return { addColorStop(stop, color) { assert.ok(Number.isFinite(stop) && typeof color === 'string') } }
    },
    createRadialGradient(...args) {
      finite(...args)
      return { addColorStop(stop, color) { assert.ok(Number.isFinite(stop) && typeof color === 'string') } }
    },
  }
  for (const scene of scenes) {
    const presetId = cornerPresets[scene]
    for (const themeMode of ['dark', 'light']) {
      // Full composer overhang
      const eng = agy.createTopLayerEngine(presetId)
      eng.resize(672, 124, { x: 11, y: 96, w: 650 })
      const t0 = agy.warmEngine(eng, ctx, themeMode, 8, .05)
      eng.triggerType(1)
      eng.stepAndDraw(ctx, t0 + .05, .05, themeMode, 1)
      eng.triggerSend()
      eng.stepAndDraw(ctx, t0 + .1, .05, themeMode, 1)
      assert.equal(typeof eng.hasActiveBurst(), 'boolean')

      // Settings grid thumbnail
      const thumb = agy.createTopLayerEngine(presetId)
      thumb.resize(108, 42, { x: 4, y: 33, w: 100 })
      agy.warmEngine(thumb, ctx, themeMode, 36, .05)

      // Corner underlay
      agy.renderCornerLayer({ ctx, width: 640, height: 110, grow: .8, presetId, themeMode })
    }
  }
  assert.ok(drawCalls > 500)

  // Summer tide treats send the same as typing ebb, avoiding an abrupt jump up on send.
  const tide = agy.createTopLayerEngine('summer-tide')
  tide.resize(672, 124, { x: 11, y: 96, w: 650 })
  for (let i = 0; i < 4; i++) tide.triggerType(1)
  let minYBefore = Infinity, minYAfter = Infinity
  const probe = (onY) => ({
    ...ctx,
    lineTo(x, y) { finite(x, y); onY(y) },
  })
  tide.stepAndDraw(probe(y => { if (y < minYBefore) minYBefore = y }), 1.5, .05, 'dark', 1)
  tide.triggerSend()
  tide.stepAndDraw(probe(y => { if (y < minYAfter) minYAfter = y }), 1.55, .05, 'dark', 1)
  assert.ok(Math.abs(minYAfter - minYBefore) < 1.5, `tide jumped abruptly on send: ${minYBefore} -> ${minYAfter}`)

  // Zero-dt redraws (used on session reveal, mount, resize and still mode) must keep rendering snowflakes and particles.
  const snow = agy.createTopLayerEngine('winter-snow')
  snow.resize(672, 124, { x: 11, y: 96, w: 650 })
  const snowPhase = agy.warmEngine(snow, ctx, 'light', 12, .05)
  let arcsDt0 = 0, arcsStep = 0
  snow.stepAndDraw({ ...ctx, arc(...args) { finite(...args); arcsDt0++ } }, snowPhase, 0, 'light', 1)
  snow.stepAndDraw({ ...ctx, arc(...args) { finite(...args); arcsStep++ } }, snowPhase + .05, .05, 'light', 1)
  assert.ok(arcsDt0 >= 15, `expected falling snowflakes to render at dt=0, got ${arcsDt0} arc calls`)
  assert.ok(Math.abs(arcsDt0 - arcsStep) <= 4, `dt=0 flake count (${arcsDt0}) diverged from stepped frame (${arcsStep})`)

  for (const scene of scenes) {
    const presetId = cornerPresets[scene]
    const eng = agy.createTopLayerEngine(presetId)
    eng.resize(672, 124, { x: 11, y: 96, w: 650 })
    const t0 = agy.warmEngine(eng, ctx, 'dark', 20, .05)
    let drawsAt0 = 0
    const counter = { ...ctx, fill() { drawsAt0++ }, stroke() { drawsAt0++ }, fillRect(...args) { finite(...args); drawsAt0++ } }
    eng.stepAndDraw(counter, t0, 0, 'dark', 1)
    assert.ok(drawsAt0 > 0, `${presetId} rendered blank frame at dt=0`)
  }
})

test('AGY growth shrinks over 24 characters, and clearing restores the original pattern', () => {
  const grow = agy.targetGrowFromTextLen
  assert.equal(grow(0), 1)
  assert.equal(grow(12), .53)
  assert.ok(Math.abs(grow(24) - .06) < 1e-6)
  assert.equal(grow(5000), grow(24))
  assert.equal(grow(0), 1)
  const large = agy.getWinterCornerData(7, 1, 20)
  const small = agy.getWinterCornerData(23, .36, 20)
  assert.equal(large.specks.length, 1150)
  assert.equal(small.specks.length, 414)
  assert.ok(large.ferns.length > small.ferns.length)
  assert.equal(large.ferns, agy.getWinterCornerData(7, 1, 20).ferns)
})

test('clearing eases in and out over 900 ms without slowing partial edits or retyping', () => {
  const { targetGrowFromTextLen: grow, cornerGrowth, cornerTransition } = agy
  const at = (from, goal, ms) => cornerGrowth(cornerTransition(from, goal, 0), ms)
  const low = grow(24), full = grow(0), half = grow(12)
  const progress = ms => (at(low, full, ms) - low) / (full - low)
  assert.equal(progress(0), 0)
  assert.ok(Math.abs(progress(225) - .15625) < 1e-6)
  assert.ok(Math.abs(progress(450) - .5) < 1e-6)
  assert.ok(Math.abs(progress(675) - .84375) < 1e-6)
  assert.equal(at(low, full, 900), full)
  assert.equal(at(low, full, 1200), full)
  assert.equal(at(low, half, 460), half)
  const interrupted = at(low, full, 450)
  assert.equal(at(interrupted, low, 0), interrupted)
  assert.ok(at(interrupted, low, 120) < interrupted)
  assert.equal(at(interrupted, low, 240), low)
})

test('a short edit during recovery caps the same curve instead of accelerating it', () => {
  const { targetGrowFromTextLen: grow, cornerGrowth: at, cornerTransition: start } = agy
  const clearing = start(grow(24), grow(0), 0)
  const short = start(at(clearing, 100), grow(1), 100, clearing)
  assert.equal(at(short, 330), at(clearing, 330))
  assert.equal(at(short, 900), grow(1))
  const typing = start(at(short, 330), grow(24), 330, short)
  assert.equal(at(typing, 330), at(short, 330))
  assert.equal(at(typing, 570), grow(24))
})

function device(raw = null) {
  const storage = new Map([[KEY, raw]]), events = new Map(), timers = new Set()
  const win = {
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    addEventListener: (name, cb) => events.set(name, cb), removeEventListener: name => events.delete(name),
    setTimeout(fn, delay) { assert.ok(delay > 0 && delay < 26*3600*1000); timers.add(fn); return fn },
    clearTimeout: id => timers.delete(id),
  }
  return { win, storage, events, timers, store: preferences(win) }
}

test('existing toolbar preferences are read unchanged by the new settings page', () => {
  const { win, storage } = device()
  const raw = JSON.stringify({ scene: 'ginkgo', level: 'still' })
  storage.set('local.seasonal-touches.view.v1', raw)
  const view = resolveView(preferences(win).get(), true, false)
  assert.equal(view.scene, 'ginkgo')
  assert.equal(view.level, 'still')
  assert.equal(storage.get(KEY), raw)
})

test('register settings and decoration without a toolbar button or dock spacer', () => {
  const { win } = device()
  let plugin
  win.__ModuleLoader__ = { load: entry => { plugin = entry } }
  vm.runInNewContext(source, { window: win })
  const slots = new Map()
  plugin.factory(() => ({})).apply({
    effect() {},
    slots: {
      inject: (name, register) => register(),
      register: (options, component) => {
        assert.equal(typeof component, 'function')
        slots.set(options.name, options)
      },
    },
  })
  assert.deepEqual([...slots.keys()].sort(), ['conversation.input.overlay', 'plugins.bundle.config'])
  const config = slots.get('plugins.bundle.config')
  assert.equal(config.key, plugin.id)
  assert.equal(config.locale, 'local.seasonal-touches')
})

test('monthly mode covers twelve illustrated, bilingual scenes and follows local December', () => {
  const state = device().store.get()
  assert.equal(state.scene, 'auto')
  const months = Array.from({ length: 12 }, (_, month) => resolveView({ ...state, month }, true, false).scene)
  assert.equal(months[11], 'snow')
  assert.equal(new Set(months).size, 12)
  assert.deepEqual(new Set(months), new Set(scenes))
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const name of scenes) assert.ok(en[name] && zh[name])
})

test('entrance follows scene identity and respects still and reduced motion', () => {
  function layer(scene, level, reduced = false) {
    const view = resolveView({ scene, level, month: 11 }, true, reduced)
    return layerProps(view.scene, view.level)
  }
  const snow = layer('auto', 'soft')
  assert.equal(snow['data-sst-enter'], '')
  assert.deepEqual(layer('snow', 'lively'), snow)
  assert.notEqual(layer('rain', 'soft').key, snow.key)
  assert.equal(layer('snow', 'still')['data-sst-enter'], undefined)
  assert.equal(layer('snow', 'lively', true)['data-sst-enter'], undefined)
})

test('switch sessions seamlessly by reusing the live engine and resume after visiting other panels', () => {
  const doc = {}, otherDoc = {}
  const first = agy.getSharedEngine(doc, 'snow', 100)
  assert.equal(first.continuous, false)
  first.entry.phase = 8.4
  first.entry.warmed = true

  // Switching to another session in the same window reuses the exact engine instance without restarting.
  assert.equal(agy.isSharedContinuous(doc, 'snow', 120), true)
  assert.equal(agy.isSharedContinuous(doc, 'rain', 120), false)
  assert.equal(agy.isSharedContinuous(doc, 'snow', 3600000), false)
  const next = agy.getSharedEngine(doc, 'snow', 120)
  assert.equal(next.continuous, true)
  assert.equal(next.entry, first.entry)
  assert.equal(next.entry.engine, first.entry.engine)
  assert.equal(next.entry.phase, 8.4)
  assert.equal(next.entry.warmed, true)

  // Another window gets its own independent engine.
  const isolated = agy.getSharedEngine(otherDoc, 'snow', 125)
  assert.equal(isolated.continuous, false)
  assert.notEqual(isolated.entry.engine, first.entry.engine)

  // While another session is still visibly mounted (even after 30s idle), switching stays continuous.
  first.entry.visible = 1
  assert.equal(agy.isSharedContinuous(doc, 'snow', 3600000), true)
  const idleSwitch = agy.getSharedEngine(doc, 'snow', 3600000)
  assert.equal(idleSwitch.continuous, true)
  first.entry.visible = 0
  first.entry.at = 120

  // Returning after visiting another main panel (> 1.5s) preserves the engine state but lets entrance fade in.
  const resumed = agy.getSharedEngine(doc, 'snow', 3600000)
  assert.equal(resumed.continuous, false)
  assert.equal(resumed.entry.engine, first.entry.engine)
  assert.equal(resumed.entry.phase, 8.4)

  // Switching to a different scene creates a fresh engine.
  const changed = agy.getSharedEngine(doc, 'rain', 3600050)
  assert.equal(changed.continuous, false)
  assert.notEqual(changed.entry.engine, first.entry.engine)
  assert.equal(changed.entry.warmed, false)
})

// Deterministic timer and display ticks only; no DOM or simulated canvas.
function clock(hz) {
  const tasks = new Map()
  let now = 0, id = 0, frames = 0, timers = 0
  function at(time, fn) { tasks.set(++id, { time, fn }); return id }
  return {
    performance: { now: () => now },
    setTimeout: (fn, delay) => at(now + delay, () => { timers++; fn() }),
    clearTimeout: key => tasks.delete(key),
    requestAnimationFrame(fn) {
      const next = Math.floor(now * hz / 1000 + 1e-6) + 1
      return at(next * 1000 / hz, () => { frames++; fn(now) })
    },
    cancelAnimationFrame: key => tasks.delete(key),
    until(end) {
      while (tasks.size) {
        assert.equal(tasks.size, 1, 'only one outstanding timer or display callback')
        const [key, { time, fn }] = tasks.entries().next().value
        if (time > end) break
        tasks.delete(key); now = time; fn()
      }
      now = end
    },
    get pending() { return tasks.size },
    get frames() { return frames },
    get timers() { return timers },
  }
}

test('only a completed send that clears the draft or attachments triggers send burst', () => {
  const empty = { length: 0, sending: false, attached: false }
  const draft = { ...empty, length: 38 }, pending = { ...draft, sending: true }
  assert.equal(agy.acceptedSend(undefined, empty), false)
  assert.equal(agy.acceptedSend(draft, empty), false)
  assert.equal(agy.acceptedSend(draft, pending), false)
  assert.equal(agy.acceptedSend(pending, draft), false)
  assert.equal(agy.acceptedSend(pending, empty), true)
  assert.equal(agy.acceptedSend(empty, empty), false)
  const file = { ...empty, sending: true, attached: true }
  assert.equal(agy.acceptedSend(file, { ...file, sending: false }), false)
  assert.equal(agy.acceptedSend(file, empty), true)
})

test('short drafts clear proportionally and simulated send replays cleanly for empty and short text', () => {
  assert.equal(agy.clearingDuration(agy.targetGrowFromTextLen(24)), 900)
  assert.ok(agy.clearingDuration(agy.targetGrowFromTextLen(2)) < 350)
  for (const hz of [60, 120, 144]) {
    const win = clock(hz), draws = []
    const corners = agy.cornerMotion(win, () => true, value => draws.push(value))
    corners.update(2); win.until(300)
    const faded = draws.at(-1)
    assert.ok(faded > .9 && faded < 1)
    corners.update(0); win.until(350)
    assert.ok(draws.at(-1) > faded)
    win.until(700)
    assert.equal(draws.at(-1), 1)
    assert.equal(win.pending, 0)
  }

  const win = clock(120), updates = [], playing = []
  const preview = agy.previewPlayback(win, 'soft', (length, sent) => updates.push([length, sent]), state => playing.push(state))
  assert.equal(preview.play(0), true)
  assert.equal(preview.play(0), false)
  assert.deepEqual(updates, [[0, true]])
  win.until(900)
  assert.deepEqual(playing, [true])
  win.until(1000)
  assert.deepEqual(playing, [true, false])
  assert.equal(win.pending, 0)

  assert.equal(preview.play(2), true)
  assert.deepEqual(updates.at(-1), [0, true])
  win.until(1800)
  assert.deepEqual(playing, [true, false, true, false])
  preview.play(0); win.until(1900); preview.edit(5)
  assert.deepEqual(updates.at(-1), [5, false])
  assert.equal(win.pending, 0)
  preview.dispose()

  const still = agy.previewPlayback(clock(60), 'still', () => {}, () => assert.fail('unexpected playback'))
  assert.equal(still.play(0), false)
  assert.equal(still.play(4), false)
})

test('blur, teardown and still mode leave no pending corner work', () => {
  const win = clock(120), draws = []
  const corners = agy.cornerMotion(win, () => true, value => draws.push(value))
  corners.update(12); win.until(100); corners.update(24)
  win.until(190); assert.ok(draws.at(-1) < draws[0])
  win.until(600); assert.equal(draws.at(-1), agy.targetGrowFromTextLen(24))
  assert.equal(win.pending, 0)
  corners.update(0); win.until(700); corners.blur()
  assert.equal(draws.at(-1), 1); assert.equal(win.pending, 0)
  corners.update(24); win.until(900); corners.update(0)
  corners.snap(12); assert.equal(draws.at(-1), agy.targetGrowFromTextLen(12)); assert.equal(win.pending, 0)
  corners.dispose(); assert.equal(win.pending, 0)
  const still = agy.cornerMotion(win, () => false, value => draws.push(value))
  still.update(12); still.update(0)
  assert.equal(draws.at(-1), 1); assert.equal(win.pending, 0)
})

test('animation limits drawing on fast displays, coasts, parks and wakes without a time jump', t => {
  for (const hz of [60, 120, 144]) for (const level of ['soft', 'lively']) {
    const win = clock(hz), times = [], fps = level === 'soft' ? 20 : 30
    const loop = model.motionLoop(win, level, dt => times.push(dt))
    loop.setActive(true)
    win.until(8000)
    const active = times.length
    assert.ok(active <= fps * 8 + 1 && active >= fps * 6.5)
    win.until(16000)
    assert.ok(times.length - active <= fps * 4 + 1)
    win.until(30100)
    assert.equal(win.pending, 0)
    const stopped = times.length
    t.diagnostic(`${hz} Hz ${level}, 30 s unattended: ${stopped} advances, ${win.frames} frame callbacks, ${win.timers} timers`)
    assert.ok(win.frames + win.timers < hz * 30)
    win.until(90000)
    assert.equal(times.length, stopped)
    loop.wake(); loop.wake(); win.until(90100)
    assert.ok(times.length > stopped && times[stopped] < .08)
    loop.setActive(false); loop.wake()
    assert.equal(win.pending, 0)
    assert.ok(win.frames < hz * 30 / 2)
  }
  const win = clock(120), still = model.motionLoop(win, 'still', () => assert.fail())
  still.setActive(true); still.wake()
  assert.equal(win.pending, 0)
})

test('teardown cancels both delayed and ready frames, including rapid panel changes', () => {
  const win = clock(120)
  const loop = model.motionLoop(win, 'soft', () => assert.fail('background animation'))
  for (let i = 0; i < 100; i++) {
    loop.setActive(true)
    win.until(i * 100 + (i % 2 ? 45 : 10))
    loop.setActive(false)
    assert.equal(win.pending, 0)
    win.until(i * 100 + 100)
  }
})

test('rapid draft changes share one pending corner redraw', () => {
  const win = clock(144)
  let paints = 0
  const queue = model.frameQueue(win, () => paints++)
  for (let i = 0; i < 24; i++) queue.request(1000 / 30)
  win.until(45)
  assert.equal(paints, 1)
  assert.equal(win.pending, 0)
})

test('fixed, off, automatic and reduced motion do not overwrite each other', () => {
  const { store, win, storage } = device()
  store.save({ scene: 'tide', level: 'lively', draft: 'ignored' })
  assert.deepEqual(JSON.parse(storage.get(KEY)), { scene: 'tide', level: 'lively' })
  const restored = preferences(win)
  assert.equal(resolveView(restored.get(), false, true).level, 'still')
  assert.equal(resolveView(restored.get(), true, false).level, 'lively')
  assert.equal(resolveView({ ...restored.get(), month: 11 }, true, true).scene, 'tide')
  restored.save({ scene: 'off' })
  assert.equal(preferences(win).get().scene, 'off')
  restored.save({ scene: 'auto' })
  assert.equal(restored.get().level, 'lively')
  assert.equal(restored.get().scene, 'auto')
})

test('corrupted or inaccessible preferences degrade to a working in-memory view', () => {
  for (const raw of ['bad', 'null', '{"scene":"__proto__","level":"unknown"}']) {
    const { win, store } = device(raw)
    assert.equal(store.get().scene, 'auto'); assert.equal(store.get().level, 'soft')
    win.localStorage = null
    store.save({ scene: 'rain' })
    assert.equal(store.get().temporary, true); assert.equal(store.get().scene, 'rain')
  }
})

test('window sync, listener removal and calendar cleanup', () => {
  const { store, events, timers, storage } = device()
  const stop = store.start()
  let updates = 0
  const unsubscribe = store.subscribe(() => updates++)
  events.get('focus')(); assert.equal(timers.size, 1)
  storage.set(KEY, '{"scene":"sakura"}')
  events.get('storage')({ key: 'other' }); assert.equal(updates, 0)
  events.get('storage')({ key: KEY }); assert.equal(store.get().scene, 'sakura')
  unsubscribe(); store.save({ scene: 'snow' }); assert.equal(updates, 1)
  stop(); assert.equal(events.size, 0); assert.equal(timers.size, 0)
})
