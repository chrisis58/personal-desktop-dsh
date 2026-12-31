import { createRequire } from 'node:module'
import { join } from 'node:path'
import { install, modes } from './preferences.js'

// A linked bundle resolves the same schema runtime as the desktop or CLI Host.
function hostSchema() {
  const desktop = process.resourcesPath && join(process.resourcesPath, 'app.asar', 'dsh', 'package.json')
  for (const root of [desktop, process.argv[1], import.meta.url].filter(Boolean)) {
    try { return createRequire(root)('@deepseek-ai/schemastery') }
    catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error }
  }
  throw new Error('Permission Preferences requires the DSH schema runtime')
}

const z = hostSchema()
export const Config = z.object({
  mode: z.union(['remember', ...modes]).default('auto').volatile(),
  last: z.union([...modes]).volatile(),
})

export const inject = ['permissionPresets']
export const apply = install
