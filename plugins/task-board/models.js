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
