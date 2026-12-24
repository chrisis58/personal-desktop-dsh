// Adapted from dsh-antigravity-preset 0.8.7 (MIT). See LICENSE.
import { normalizeRoute } from './projections.js';
export function parseRouteSpec(raw, fallbackProvider) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) {
    throw new Error('Route specification must not be empty. Expected `provider/model` or `provider/model@effort`.');
  }

  let base = text;
  let reasoningEffort;
  const atIndex = text.lastIndexOf('@');
  if (atIndex !== -1) {
    const effort = text.slice(atIndex + 1).trim();
    if (!effort) {
      throw new Error(`Invalid route "${text}": reasoning effort after "@" must not be empty.`);
    }
    base = text.slice(0, atIndex).trim();
    reasoningEffort = effort;
  }

  const slashIndex = base.indexOf('/');
  let provider;
  let model;
  if (slashIndex !== -1) {
    provider = base.slice(0, slashIndex).trim();
    model = base.slice(slashIndex + 1).trim();
  } else if (typeof fallbackProvider === 'string' && fallbackProvider.trim() !== '') {
    provider = fallbackProvider.trim();
    model = base;
  } else {
    throw new Error(`Invalid route "${text}": missing provider prefix. Expected \`provider/model\` or \`provider/model@effort\`.`);
  }

  if (!provider || !model) {
    throw new Error(`Invalid route "${text}": both provider and model must be non-empty.`);
  }

  return normalizeRoute({ provider, model, reasoningEffort });
}

/**
 * Validate a route against the live `ctx.llm` runtime.
 * @param llm - DSH LLM service.
 * @param route - route to validate.
 * @param signal - optional abort signal.
 * @returns normalized route on success.
 */
export async function validateRoute(llm, route, signal) {
  const normalized = normalizeRoute(route);
  if (typeof llm?.resolveCallConfig === 'function') {
    await llm.resolveCallConfig(normalized, signal);
    return normalized;
  }
  if (typeof llm?.listProviders === 'function') {
    const providers = llm.listProviders();
    if (!providers.some((p) => p.id === normalized.provider)) {
      throw new Error(`LLM provider "${normalized.provider}" is not registered.`);
    }
  }
  return normalized;
}

/**
 * Discover available providers and listable models from `ctx.llm`.
 * @param llm - DSH LLM service.
 * @returns array of `{ provider, providerName, models: [{ id, name }] }`.
 */
export async function listAvailableRoutes(llm) {
  if (typeof llm?.listProviders !== 'function') return [];
  const providers = llm.listProviders();
  const catalog = [];
  for (const provider of providers) {
    let models = [];
    if (typeof llm.listModels === 'function') {
      try {
        const listed = await llm.listModels(provider.id);
        models = Array.isArray(listed) ? listed : [];
      } catch {
        models = [];
      }
    }
    catalog.push({
      provider: provider.id,
      providerName: provider.name ?? provider.id,
      models: models.map((m) => ({
        id: m.id,
        name: m.name ?? m.id,
      })),
    });
  }
  return catalog;
}

/**
 * Format discovered LLM catalog for `/orchestrator models` and error hints.
 * @param catalog - output from `listAvailableRoutes`.
 * @param maxModelsPerProvider - cap models shown per provider.
 * @returns plain text block.
 */
export function formatAvailableRoutes(catalog, maxModelsPerProvider = 20) {
  if (!Array.isArray(catalog) || catalog.length === 0) {
    return '(No LLM providers are currently registered.)';
  }
  const withModels = catalog.filter((entry) => Array.isArray(entry.models) && entry.models.length > 0);
  const withoutModels = catalog.filter((entry) => !Array.isArray(entry.models) || entry.models.length === 0);
  const lines = [];

  for (const entry of withModels) {
    lines.push(`${entry.provider} (${entry.providerName}):`);
    const shown = entry.models.slice(0, maxModelsPerProvider);
    for (const model of shown) {
      const label = model.name && model.name !== model.id ? `  — ${model.name}` : '';
      lines.push(`  ${entry.provider}/${model.id}${label}`);
    }
    if (entry.models.length > maxModelsPerProvider) {
      lines.push(`  ... and ${entry.models.length - maxModelsPerProvider} more`);
    }
  }

  if (withModels.length === 0) {
    lines.push('(No providers currently advertise listable models; you can still pass explicit provider/model IDs.)');
  }

  if (withoutModels.length > 0) {
    lines.push(`Providers with no listable models: ${withoutModels.map((entry) => entry.provider).join(', ')}`);
  }

  return lines.join('\n');
}
