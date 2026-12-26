import { execFile } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { binaryPath, installBinary, latestRelease, newer } from './binary.js'
import { changeName } from './openspec.js'
import { workflows } from './workflows.js'

const exec = promisify(execFile)
const windows = process.platform === 'win32'
const system = windows ? process.env.SystemRoot : '/'

// PATH installs may be .cmd shims. Run standalone binaries directly, including
// when DSH started before the Windows user PATH was updated.
async function run(command, args, { cwd = system, env, timeout = 6000, signal } = {}) {
  const options = { cwd, timeout, signal, windowsHide: true,
    env: { ...process.env, OPENSPEC_TELEMETRY: '0', CI: '1', ...env } }
  const { stdout } = windows && command === 'openspec'
    ? await exec(join(system, 'System32', 'cmd.exe'), ['/d', '/c', command, ...args], options)
    : await exec(command, args, options)
  return stdout.trim()
}

async function probe(execute, path) {
  const file = await lstat(path).catch(error => error.code === 'ENOENT' ? null : false)
  const standalone = !!file
  try {
    const output = await execute(standalone ? path : 'openspec', ['--version'])
    const version = output.match(/\b\d+\.\d+\.\d+\b/)?.[0]
    return version ? { state: 'ready', version, standalone, managed: standalone && file.isFile() } : { state: 'broken' }
  } catch (error) {
    if (file !== null) return { state: 'broken' }
    if (error.code !== 'ENOENT') {
      if (!windows || error.killed) return { state: 'broken' }
      try {
        await execute('where.exe', ['openspec'])
        return { state: 'broken' }
      } catch { /* no executable on PATH */ }
    }
  }
  return { state: 'missing' }
}

// Generate the installed CLI's own templates once per Host and version. Keep
// relative resources next to SKILL.md and isolate init from real projects.
async function generate(execute, command, version, root) {
  const home = join(root, 'home')
  // Verify is optional in the CLI. Select it without changing the user's profile.
  const config = join(home, 'openspec')
  await mkdir(config, { recursive: true })
  await writeFile(join(config, 'config.json'), JSON.stringify({ profile: 'custom', workflows: Object.keys(workflows) }))
  const args = ['init', '--tools', 'agents', '--profile', 'custom']
  if (Number(version.split('.')[0]) >= 2) args.push('--scope', 'project')
  const options = { cwd: root, timeout: 15000, env: { HOME: home, USERPROFILE: home, APPDATA: home,
    LOCALAPPDATA: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home } }
  try {
    await execute(command, args, options)
  } catch (error) {
    if (!/profile|workflows?/i.test(error.stderr ?? '')) throw error
    await execute(command, args.map(arg => arg === 'custom' ? 'core' : arg), options)
  }
  const entries = []
  for (const name of ['openspec', ...Object.values(workflows).map(flow => flow.skill)]) {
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

export function createCli({ execute = run, path = binaryPath, latest = latestRelease, install = installBinary } = {}) {
  let checking, installing, current, generated
  const roots = new Set()
  const listeners = new Set()
  async function templates(status) {
    // A newly extracted Windows executable can transiently fail its first
    // write probe. Only retry that failure, in a fresh, empty directory.
    for (let attempt = 0; ; attempt++) {
      const root = await mkdtemp(join(tmpdir(), 'spec-board-'))
      roots.add(root)
      try {
        return await generate(execute, status.standalone ? path : 'openspec', status.version, root)
      } catch (error) {
        if (attempt || !error.stderr?.includes('Insufficient permissions to write')) throw error
      }
    }
  }
  function check() {
    return checking ??= probe(execute, path).then(next => {
      const skillError = current?.skillError && current.version === next.version
      if (current && (next.version !== current.version || next.standalone !== current.standalone || skillError)) {
        generated = undefined
        for (const invalidate of listeners) invalidate()
      }
      current = next
      return skillError ? { ...next, skillError } : next
    }).finally(() => { checking = undefined })
  }
  async function request(action, requested) {
    if (installing) return installing
    if (action === 'checkCli') return check()
    installing = check().then(async status => {
      const initial = action === 'installCli' && status.state === 'missing'
      const update = action === 'updateCli' && status.managed
      const lookup = action === 'checkCliUpdate' && status.state === 'ready'
      if (!initial && !update && !lookup) return status
      try {
        const version = await latest()
        if (!initial && !newer(version, status.version)) return { ...status, message: 'cliLatest' }
        if (lookup || update && requested !== version) return { ...status, latest: version }
        await install(version, execute, { destination: path })
        const next = await check()
        return { ...next, message: next.version === version ? 'cliInstalled' : 'cliFailed' }
      } catch (error) {
        const message = { checksum: 'cliChecksum', unsupported: 'cliUnsupported' }[error.message]
        return { ...await check(), message: message || (lookup ? 'cliCheckFailed' : 'cliFailed') }
      }
    }).finally(() => { installing = undefined })
    return installing
  }
  async function validate(cwd, id, signal) {
    if (!changeName(id)) throw new Error('无效的 Change ID。')
    signal.throwIfAborted()
    const status = await check()
    signal.throwIfAborted()
    if (status.state !== 'ready') throw new Error('OpenSpec CLI 不可用，请在规格看板检查安装。')
    const args = ['validate', id, '--type', 'change', '--strict', '--no-interactive']
    try {
      return await execute(status.standalone ? path : 'openspec', args,
        { cwd, signal, timeout: 30000, env: { NoDefaultCurrentDirectoryInExePath: '1', NO_COLOR: '1' } })
    } catch (error) {
      signal.throwIfAborted()
      const details = [error.stdout, error.stderr].filter(Boolean).join('\n').trim()
      throw new Error(details || error.message)
    }
  }
  function provider({ signal, invalidate }, shortcuts = false) {
    listeners.add(invalidate)
    signal.addEventListener('abort', () => listeners.delete(invalidate), { once: true })
    return {
      name: 'spec-board-openspec',
      async list({ host }) {
        if (host !== undefined || signal.aborted) return []
        const status = checking ? await checking : current ?? await check()
        if (!status.version) return []
        const entries = await (generated ??= templates(status).catch(error => {
          console.warn('Spec Board: OpenSpec skills unavailable', error.message)
          status.skillError = true
          return []
        }))
        // Only the Manager has shortcuts. Role Library shares the original candidates.
        return shortcuts ? entries.map(item => item.name === 'openspec' ? item :
          { ...item, invocation: { modelInvocable: true, userInvocable: false } }) : entries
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
  return { request, provider, validate, dispose }
}
