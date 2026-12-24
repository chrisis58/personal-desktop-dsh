import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installReviewRoute } from '../plugins/auto-review-model/route.js'

const original = Object.freeze({
  provider: 'openai-codex', model: 'gpt-6.3-astra', purpose: 'auto-review',
  messages: Object.freeze([{ role: 'user', text: 'pending skill' }]),
  system: 'review policy', temperature: 0, sessionId: 'example', signal: new AbortController().signal,
})

function fixture() {
  const settings = { provider: 'deepseek-account', model: 'deepseek-flash', allProviders: false }
  const config = Object.fromEntries(Object.keys(settings).map(k => [k, { get: () => settings[k] }]))
  const calls = []
  let listener
  const ctx = {
    on(event, fn, options) {
      assert.equal(event, 'llm/stream')
      assert.equal(options.prepend, true)
      listener = fn
    },
    llm: {
      stream(options) {
        return listener(options, () => {
          calls.push(options)
          return options
        })
      },
    },
  }
  installReviewRoute(ctx, config)
  return { ctx, settings, calls, run: ctx.llm.stream }
}

test('routes exactly one frozen review, keeping policy, user facts, abort signal and session', () => {
  const { run, calls } = fixture()
  const review = run(original)
  assert.deepEqual(review, { ...original, provider: 'deepseek-account', model: 'deepseek-flash' })
  assert.equal(review.messages, original.messages)
  assert.equal(review.signal, original.signal)
  assert.ok(Object.isFrozen(review))
  assert.equal(calls.length, 1)
})

test('leaves main calls, titles, compaction and other providers untouched by default', () => {
  const { run } = fixture()
  for (const purpose of [undefined, 'agent', 'session-title', 'compaction', 'auto-review-other']) {
    const call = Object.freeze({ ...original, purpose })
    assert.equal(run(call), call)
  }
  const other = { ...original, provider: 'other' }
  assert.equal(run(other), other)
})

test('live reviewer selection and broader scope take effect on the next call only', () => {
  const { run, settings } = fixture()
  const before = run(original)
  Object.assign(settings, { allProviders: true, provider: 'deepseek-api-key', model: 'other' })
  const after = run({ ...original, provider: 'other' })
  assert.equal(before.model, 'deepseek-flash')
  assert.equal(after.model, 'other')
  assert.equal(after.provider, 'deepseek-api-key')
  assert.equal(run(after), after)
})

test('Codex as reviewer omits temperature, even if it already owns the turn', () => {
  const { run, settings, calls } = fixture()
  Object.assign(settings, { provider: original.provider, model: original.model })
  assert.equal('temperature' in run(original), false)
  assert.equal(original.temperature, 0)
  assert.equal(calls.length, 1)
  settings.model = 'gpt-6.2-astra'
  const changed = run(original)
  assert.equal(changed.model, settings.model)
  assert.equal('temperature' in changed, false)
})

test('invalid configuration and reviewer failures never fall back or approve', () => {
  const { run, ctx, settings, calls } = fixture()
  settings.model = '  '
  assert.throws(() => run(original), /missing reviewer/)
  settings.model = 'missing-model'
  ctx.llm.stream = () => { throw new Error('review unavailable') }
  assert.throws(() => run(original), /review unavailable/)
  assert.equal(calls.length, 0)
})
