import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { applyMica, desktopHostArchive, inspectMica } from './mica-installer.js'

export function apply(ctx) {
  const archive = desktopHostArchive()
  if (!archive) return

  let installation
  let pendingCommit
  async function install() {
    const status = await applyMica(archive)
    if (status.status !== 'pending' || pendingCommit) return status
    const helper = spawn(process.execPath, [fileURLToPath(new URL('./mica-commit.js', import.meta.url))], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
    })
    pendingCommit = helper
    helper.once('exit', () => { pendingCommit = undefined })
    try {
      await new Promise((resolve, reject) => {
        helper.once('spawn', resolve)
        helper.once('error', reject)
      })
      helper.unref()
      return status
    } catch {
      pendingCommit = undefined
      return { ...status, status: 'error' }
    }
  }
  ctx.inject(['connection'], (scope) => {
    scope.effect(() => scope.connection.fetch.register({
      path: '/api/sidebar-compact/windows-mica',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (request.headers.get('x-sidebar-compact-mica') !== '1') return new Response(null, { status: 403 })
        if (request.method === 'POST' && !installation) {
          installation = install().finally(() => { installation = undefined })
        }
        const status = await (installation ?? inspectMica(archive))
        return Response.json(status, { headers: { 'Cache-Control': 'no-store' } })
      },
    }), 'sidebar-compact: Windows Mica installation')
  })
}
