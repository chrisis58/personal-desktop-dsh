import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmod, lstat, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const win = process.platform === 'win32'
const releases = 'https://github.com/Fission-AI/OpenSpec/releases/download/'
const api = 'https://api.github.com/repos/Fission-AI/OpenSpec/releases/latest'
export const binaryPath = win
  ? join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Programs', 'openspec', 'openspec.exe')
  : join(homedir(), '.local', 'bin', 'openspec')

export function assetName(platform, arch, musl = false) {
  if (!['x64', 'arm64'].includes(arch)) return
  if (platform === 'win32') return 'openspec-windows-' + arch + '.zip'
  if (platform === 'darwin') return 'openspec-darwin-' + arch + '.tar.gz'
  if (platform === 'linux') return 'openspec-linux-' + arch + (musl ? '-musl' : '') + '.tar.gz'
}

function asset() {
  const musl = process.platform === 'linux' && process.report?.getReport &&
    !process.report.getReport().header.glibcVersionRuntime
  return assetName(process.platform, process.arch, musl)
}

export function newer(version, installed) {
  const current = installed.split('.').map(Number)
  for (const [i, value] of version.split('.').map(Number).entries()) {
    if (value !== current[i]) return value > current[i]
  }
  return false
}

async function download(url, timeout = 20000) {
  const response = await fetch(url, { headers: { 'User-Agent': 'DSH-Spec-Board' },
    signal: AbortSignal.timeout(timeout) })
  if (!response.ok) throw new Error('OpenSpec download failed: HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}

export async function latestRelease(get = download) {
  const file = asset()
  if (!file) throw new Error('unsupported')
  const { tag_name: tag, assets } = JSON.parse(await get(api))
  if (!/^v\d+\.\d+\.\d+$/.test(tag) || ![file, 'SHA256SUMS'].every(name =>
    assets.some(item => item.name === name))) throw new Error('incomplete')
  return tag.slice(1)
}

function powershell(script, vars) {
  const path = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  return exec(path, ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop'; " + script],
    { windowsHide: true, timeout: 30000, env: { ...process.env, ...vars } })
}

async function unpack(archive, output) {
  if (win) {
    await powershell(`
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      $zip = [IO.Compression.ZipFile]::OpenRead($env:SPEC_ARCHIVE)
      try {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry('openspec.exe'), $env:SPEC_OUTPUT)
      } finally { $zip.Dispose() }
    `, { SPEC_ARCHIVE: archive, SPEC_OUTPUT: output })
  } else {
    const { stdout } = await exec('/usr/bin/tar', ['-tzf', archive])
    const entry = stdout.split('\n').find(name => name === 'openspec' || name === './openspec')
    if (!entry) throw new Error('invalid archive')
    await exec('/usr/bin/tar', ['-xzf', archive, '-C', dirname(output), entry])
    if (!(await lstat(output)).isFile()) throw new Error('invalid executable')
    await chmod(output, 0o755)
  }
}

async function addUserPath(folder) {
  if (!win) return
  await powershell(`
    $path = [Environment]::GetEnvironmentVariable('Path','User')
    if (($path -split ';') -notcontains $env:SPEC_FOLDER) {
      [Environment]::SetEnvironmentVariable('Path', (($path, $env:SPEC_FOLDER | Where-Object { $_ }) -join ';'), 'User')
    }
  `, { SPEC_FOLDER: folder })
}

// Stage and verify on the destination volume. A failed download, extraction,
// validation or rename leaves the previous executable in place.
export async function installBinary(version, execute, { destination = binaryPath, get = download,
  extract = unpack, addPath = addUserPath } = {}) {
  const file = asset()
  if (!file || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('unsupported')
  const base = releases + 'v' + version + '/'
  const sums = (await get(base + 'SHA256SUMS')).toString('utf8')
  const entry = sums.split(/\r?\n/).map(line => line.trim().split(/\s+\*?/)).find(parts => parts[1] === file)
  if (!entry || !/^[a-f0-9]{64}$/i.test(entry[0])) throw new Error('checksum')
  const bytes = await get(base + file, 120000)
  if (createHash('sha256').update(bytes).digest('hex') !== entry[0].toLowerCase()) throw new Error('checksum')
  const folder = dirname(destination)
  await mkdir(folder, { recursive: true })
  const stage = await mkdtemp(join(folder, '.spec-board-'))
  try {
    const archive = join(stage, file)
    const output = join(stage, win ? 'openspec.exe' : 'openspec')
    await writeFile(archive, bytes)
    await extract(archive, output)
    if (await execute(output, ['--version']) !== version) throw new Error('version')
    await rename(output, destination)
  } finally { await rm(stage, { recursive: true, force: true }) }
  await addPath(folder)
}
