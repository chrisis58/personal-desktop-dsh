// Keep DSH's camelCase selection local to the model API. Do not expose
// adapter configuration, credential references, or raw provider errors.
export function modelInfo(selection) {
  if (!selection) return undefined
  const { provider, model, reasoningEffort } = selection
  return { provider, model, ...(reasoningEffort === undefined ? {} : { reasoning_effort: reasoningEffort }) }
}

export async function modelCatalog(ctx) {
  try {
    const catalog = await ctx.get('modelController').catalog()
    return {
      default_model: modelInfo(catalog.default),
      available_models: catalog.groups.flatMap(group => group.models.map(item => ({
        provider: group.id, model: item.id, name: item.name,
        reasoning_efforts: (item.reasoning?.efforts ?? []).map(effort => effort.id),
        ...(item.reasoning?.defaultEffort ? { default_effort: item.reasoning.defaultEffort } : {}),
      }))),
      ...(catalog.failures.length ? { unavailable_providers: catalog.failures.map(group => group.id) } : {}),
    }
  } catch {
    return { available_models: [], model_catalog_unavailable: true }
  }
}

export async function spawnModel(ctx, args, signal) {
  if ((args.provider === undefined) !== (args.model === undefined)) {
    throw new Error('Specify provider and model together. See spec_context for available_models.')
  }
  // An explicit route never inherits an effort from another model. An
  // effort-only override uses the role route or the current DSH default.
  const role = args.model || args.preset === 'spec-planner' ? undefined : ctx.specBoard.roleModels()
    .find(item => item.role.toLowerCase() === args.role.trim().toLowerCase())
  if (!args.model && !role && !args.reasoning_effort) return undefined
  const route = args.model ? args : role ?? ctx.get('agentDefaultModel')?.currentSelection()
  if (!route) throw new Error('No default model. Specify provider and model.')
  const { provider, model } = route
  const effort = args.reasoning_effort ?? role?.reasoning_effort
  const selection = { provider, model, ...(effort ? { reasoningEffort: effort } : {}) }
  try {
    const llm = ctx.get('llm')
    if (!await llm.isModelInCatalog(provider, model)) throw new Error('Unavailable')
    await llm.resolveCallConfig(selection, signal)
  } catch {
    signal.throwIfAborted()
    throw new Error('Unavailable model or unsupported reasoning_effort. Check spec_context before retrying. No session created.')
  }
  return selection
}
