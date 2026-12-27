import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

// Inspect the view model inside the single-file client without rendering a synthetic UI.
const source = readFileSync(new URL('../plugins/seasonal-touches/client.js', import.meta.url), 'utf8')
const start = source.indexOf('const NS =')
const end = source.indexOf('function dot(')
assert.ok(start > 0 && end > start)
const model = vm.runInNewContext(source.slice(start, end) +
  '\n;({ preferences, resolveView, layerProps, handoffs, takePhase, frameQueue, motionLoop, scenes, cornerPresets, ink, en, zh, KEY })')
const { preferences, resolveView, layerProps, scenes, cornerPresets, ink, en, zh, KEY } = model
const agy = vm.runInNewContext(source.slice(source.indexOf('// BEGIN AGY corners'), source.indexOf('// END AGY corners')) +
  '\n;({ targetGrowFromTextLen, CORNER_PALETTES, getWinterCornerData })')

test('all DSH scenes map to unique AGY corner palettes for both themes', () => {
  assert.deepEqual(Object.keys(cornerPresets), Array.from(scenes))
  assert.deepEqual(Object.values(cornerPresets).sort(), Object.keys(agy.CORNER_PALETTES).sort())
  assert.equal(cornerPresets.seeds, 'spring-dandelion')
  for (const palette of Object.values(agy.CORNER_PALETTES)) {
    for (const mode of ['light', 'dark']) assert.ok(palette[mode].rimAlpha > 0)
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

test('register settings, decoration and clearance without a toolbar button', () => {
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
  assert.deepEqual([...slots.keys()].sort(), ['conversation.input.dock', 'conversation.input.overlay', 'plugins.bundle.config'])
  assert.ok(slots.get('conversation.input.dock').order > 20)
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
  for (const name of scenes) {
    assert.ok(en[name] && zh[name]); assert.equal(ink[name].length, 2)
  }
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

test('switch sessions seamlessly and resume a paused phase after visiting other panels', () => {
  const doc = {}, prior = { scene: 'snow', phase: 8.4, at: 100 }
  model.handoffs.set(doc, prior)
  assert.equal(model.takePhase({}, 'snow', 120), undefined)
  assert.deepEqual({ ...model.takePhase(doc, 'snow', 120) }, { phase: 8.4, continuous: true })
  assert.equal(model.takePhase(doc, 'snow', 130), undefined)
  model.handoffs.set(doc, prior)
  assert.equal(model.takePhase(doc, 'rain', 150), undefined)
  model.handoffs.set(doc, prior)
  assert.deepEqual({ ...model.takePhase(doc, 'snow', 3600000) }, { phase: 8.4, continuous: false })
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
