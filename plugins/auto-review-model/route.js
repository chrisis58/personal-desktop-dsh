// DSH 0.3 invokes the reviewer with a frozen GenerateOptions. next() has no
// replacement argument, so re-enter the normal service with the new route.
// Never handle tool execution, override a decision, or retry on a different model.
export function installReviewRoute(ctx, config) {
  const forwarded = new WeakSet()
  ctx.on('llm/stream', (options, next) => {
    if (options.purpose !== 'auto-review' || forwarded.has(options)) return next()
    if (options.provider !== 'openai-codex' && !config.allProviders.get()) return next()

    const provider = config.provider.get().trim()
    const model = config.model.get().trim()
    if (!provider || !model) throw new Error('auto-review-model: missing reviewer provider or model')
    const omitTemperature = provider === 'openai-codex' && options.temperature !== undefined
    if (options.provider === provider && options.model === model && !omitTemperature) return next()

    const review = { ...options, provider, model }
    // Codex rejects even temperature: 0. Preserve DSH's choice for DeepSeek.
    if (omitTemperature) delete review.temperature
    forwarded.add(review)
    return ctx.llm.stream(Object.freeze(review))
  }, { prepend: true })
}
