import { createRequire } from 'node:module'
import { join } from 'node:path'
import { installReviewRoute } from './route.js'

// Resolve Schemastery from the host. Linked bundles need not have a node_modules.
function hostSchema() {
  const roots = [
    process.resourcesPath && join(process.resourcesPath, 'app.asar', 'dsh', 'package.json'),
    process.env.DSH_INSTALL_DIR && join(process.env.DSH_INSTALL_DIR, 'package.json'),
    process.argv[1], import.meta.url,
  ]
  for (const root of roots.filter(Boolean)) {
    try {
      return createRequire(root)('@deepseek-ai/schemastery')
    } catch (err) {
      if (err.code !== 'MODULE_NOT_FOUND') throw err
    }
  }
  throw new Error('auto-review-model requires the DSH Schemastery runtime')
}

const z = hostSchema()
export const inject = ['llm']
export const Config = z.object({
  provider: z.string().default('deepseek-account').volatile(),
  model: z.string().default('deepseek-flash').volatile(),
  allProviders: z.boolean().default(false).volatile(),
})

export function apply(ctx, config) {
  ctx.inject(['settings'], child => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
  installReviewRoute(ctx, config)
}
