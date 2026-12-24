import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const windows = process.platform === 'win32'
const system = windows ? process.env.SystemRoot : '/'
const workflows = ['openspec', 'openspec-explore', 'openspec-propose', 'openspec-apply-change',
  'openspec-update-change', 'openspec-sync-specs', 'openspec-archive-change']

// npm and openspec are .cmd shims on Windows. Only fixed arguments constructed
// here reach cmd.exe. Never look up commands in the selected workspace.
async function run(command, args, { cwd = system, env, timeout = 6000 } = {}) {
  const options = { cwd, timeout, windowsHide: true,
    env: { ...process.env, OPENSPEC_TELEMETRY: '0', CI: '1', ...env } }
  const { stdout } = windows && command !== 'node'
    ? await exec(join(system, 'System32', 'cmd.exe'), ['/d', '/c', command, ...args], options)
    : await exec(command, args, options)
  return stdout.trim()
}

function target(node) {
  const [major, minor] = node.replace(/^v/, '').split('.').map(Number)
  if (major > 22 || major === 22 && minor >= 20) return '2.4.2'
  if (major > 20 || major === 20 && minor >= 19) return '1.15.0'
}

async function probe(execute) {
  try {
    const output = await execute('openspec', ['--version'])
    const version = output.match(/\b\d+\.\d+\.\d+\b/)?.[0]
    return version ? { state: 'ready', version } : { state: 'broken' }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      if (!windows || error.killed) return { state: 'broken' }
      try {
        await execute('where.exe', ['openspec'])
        return { state: 'broken' }
      } catch { /* no executable on PATH */ }
    }
  }
  const node = await execute('node', ['--version']).catch(() => '')
  const installVersion = target(node)
  if (!installVersion) return { state: 'node' }
  const npm = await execute('npm', ['--version']).catch(() => '')
  return npm ? { state: 'missing', installVersion } : { state: 'npm' }
}

// Generate the installed CLI's own templates once per Host and version. Keep
// relative resources next to SKILL.md and isolate init from real projects.
async function generate(execute, version, root) {
  const home = join(root, 'home')
  const args = ['init', '--tools', 'agents', '--profile', 'core']
  if (Number(version.split('.')[0]) >= 2) args.push('--scope', 'project')
  await execute('openspec', args, { cwd: root, timeout: 15000,
    env: { HOME: home, USERPROFILE: home, APPDATA: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home } })
  const entries = []
  for (const name of workflows) {
    const dir = join(root, '.agents', 'skills', name)
    const path = join(dir, 'SKILL.md')
    const text = await readFile(path, 'utf8').catch(() => '')
    const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text)?.[1]
    const description = header?.match(/^description: (.+)$/m)?.[1]
    if (!description || header.match(/^name: (.+)$/m)?.[1] !== name) continue
    entries.push({ name, description, provider: 'spec-board-openspec', source: 'bundled', rank: 600,
      invocation: { modelInvocable: true, userInvocable: true }, path, locator: path,
      resourceBase: { kind: 'directory', path: dir } })
  }
  if (!entries.length) throw new Error('CLI did not generate OpenSpec skills')
  return entries
}

export function createCli(execute = run) {
  let checking, installing, current, generated
  const roots = new Set()
  const listeners = new Set()
  function check() {
    return installing ?? (checking ??= probe(execute).then(next => {
      const skillError = current?.skillError && current.version === next.version
      if (current && (next.version !== current.version || skillError)) {
        generated = undefined
        for (const invalidate of listeners) invalidate()
      }
      current = next
      return skillError ? { ...next, skillError } : next
    }).finally(() => { checking = undefined }))
  }
  function install() {
    if (installing) return installing
    const before = check()
    installing = before.then(async status => {
      if (status.state !== 'missing') return status
      try {
        await execute('npm', ['install', '-g', '@fission-ai/openspec@' + status.installVersion,
          '--ignore-scripts', '--no-audit', '--no-fund'], { timeout: 120000 })
      } catch { return { ...status, state: 'failed' } }
      const next = await probe(execute)
      current = next
      for (const invalidate of listeners) invalidate()
      return next.state === 'missing' ? { state: 'path' } : next
    }).finally(() => { installing = undefined })
    return installing
  }
  function provider({ signal, invalidate }) {
    listeners.add(invalidate)
    signal.addEventListener('abort', () => listeners.delete(invalidate), { once: true })
    return {
      name: 'spec-board-openspec',
      async list({ host }) {
        if (host !== undefined || signal.aborted) return []
        const status = checking ? await checking : current ?? await check()
        if (!status.version) return []
        return generated ??= mkdtemp(join(tmpdir(), 'spec-board-')).then(root => {
          roots.add(root)
          return generate(execute, status.version, root)
        }).catch(error => {
          console.warn('Spec Board: OpenSpec skills unavailable', error.message)
          status.skillError = true
          return []
        })
      },
      async get(candidate) {
        const text = await readFile(candidate.path, 'utf8')
        return { ...candidate, content: text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '') }
      },
    }
  }
  async function dispose() {
    await generated
    await Promise.all([...roots].map(root => rm(root, { recursive: true, force: true })))
  }
  return { check, install, provider, dispose }
}
