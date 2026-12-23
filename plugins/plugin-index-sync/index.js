import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, statSync, truncateSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))

const DEFAULTS = Object.freeze({
  scriptPath: resolve(HERE, '..', '..', 'tools', 'plugin-index', 'build.ps1'),
  shell: 'pwsh.exe',
  debounceMs: 8000,
  timeoutMs: 180000,
  logFile: resolve(HERE, 'sync.log'),
  maxLogBytes: 256 * 1024,
})

// The build uses the same desktop runtime as the running Host.
function childEnvironment() {
  return { ...process.env, DSH_NODE_EXECUTABLE: process.env.DSH_NODE_EXECUTABLE || process.execPath }
}

function text(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

function milliseconds(value, fallback) {
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

/**
 * Watch Plugin Manager changes and rebuild the local catalog a moment later.
 *
 * Only `install` and `remove` changes schedule work: an update replaces the
 * bundle, so it produces both. Rapid changes collapse into one run, and a
 * change that arrives while a run is in flight queues exactly one rerun.
 */
export function apply(ctx, config = {}) {
  const settings = {
    scriptPath: resolve(HERE, text(config.scriptPath, DEFAULTS.scriptPath)),
    shell: text(config.shell, DEFAULTS.shell),
    debounceMs: milliseconds(config.debounceMs, DEFAULTS.debounceMs),
    timeoutMs: milliseconds(config.timeoutMs, DEFAULTS.timeoutMs),
    logFile: resolve(HERE, text(config.logFile, DEFAULTS.logFile)),
    maxLogBytes: milliseconds(config.maxLogBytes, DEFAULTS.maxLogBytes),
  }

  let timer
  let running = false
  let queued = false
  let disposed = false

  const log = (message) => {
    const line = `${new Date().toISOString()} ${message}`
    console.log(`[plugin-index-sync] ${message}`)
    try {
      mkdirSync(dirname(settings.logFile), { recursive: true })
      if (statSync(settings.logFile).size > settings.maxLogBytes) truncateSync(settings.logFile, 0)
    } catch {
      // A missing or partially written log must never block a local build.
    }
    try {
      appendFileSync(settings.logFile, `${line}\n`)
    } catch {
      // Logging is best effort.
    }
  }

  // A Git subdirectory install does not include the checkout's build tools.
  if (!existsSync(settings.scriptPath)) {
    console.warn('[plugin-index-sync] Set scriptPath to tools/plugin-index/build.ps1 in your local checkout.')
    return
  }

  const schedule = (delay = settings.debounceMs) => {
    if (disposed) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      run()
    }, delay)
    timer.unref?.()
  }

  const run = () => {
    if (disposed || running) {
      if (running) queued = true
      return
    }
    running = true
    const started = Date.now()
    log(`run started (${settings.scriptPath})`)

    let child
    try {
      child = spawn(settings.shell, [
        '-NoProfile',
        '-NonInteractive',
        '-File',
        settings.scriptPath,
      ], {
        cwd: dirname(settings.scriptPath),
        env: childEnvironment(),
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      running = false
      log(`spawn failed: ${error?.message ?? error}`)
      return
    }

    let stdout = ''
    let stderr = ''
    let settled = false
    let timerId

    const finish = (code, note = '') => {
      if (settled) return
      settled = true
      running = false
      if (timerId) clearTimeout(timerId)
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      const detail = (note || stderr || stdout).trim().split(/\r?\n/).slice(-4).join(' | ')
      if (code === 0) log(`run ok in ${seconds}s`)
      else log(`run failed (exit ${code ?? 'none'}) in ${seconds}s${detail ? `: ${detail}` : ''}`)
      if (queued && !disposed) {
        queued = false
        schedule(1500)
      }
    }

    timerId = setTimeout(() => {
      log(`run timed out after ${settings.timeoutMs} ms; stopping`)
      try {
        child.kill()
      } catch {
        // The process may already be gone.
      }
      finish(null, 'timed out')
    }, settings.timeoutMs)
    timerId.unref?.()

    child.stdout?.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr?.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', (error) => finish(null, String(error?.message ?? error)))
    child.on('close', (code) => finish(code))
  }

  ctx.effect(() => {
    // `global` bypasses the emitting context's isolation filter: the manager
    // emits from its own service scope, and an unfiltered listener could be
    // scoped out of that scope depending on how the profile loads bundles.
    const off = ctx.on('plugin-manager/changed', (change) => {
      const reason = change?.reason
      if (reason !== 'install' && reason !== 'remove') return
      log(`scheduled after ${reason}`)
      schedule()
    }, { global: true })
    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      off?.()
    }
  }, 'plugin-index-sync: rebuild after plugin changes')
}
