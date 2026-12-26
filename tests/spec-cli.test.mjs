import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCli } from '../plugins/task-board/cli.js'
import { assetName, installBinary, latestRelease, newer } from '../plugins/task-board/binary.js'

async function machine(t, { external, broken, fail, transient } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'spec cli-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'openspec.exe')
  const installs = [], inits = [], lookups = []
  const cli = createCli({
    path,
    async latest() { lookups.push(true); return '2.4.2' },
    async install(version, execute, { destination }) {
      assert.equal(destination, path)
      installs.push(version)
      if (fail) throw new Error('checksum')
      await writeFile(path, version)
    },
    async execute(name, args, options) {
      if (name === 'where.exe') return 'openspec.cmd'
      assert.ok(name === path || name === 'openspec')
      if (broken) throw Object.assign(new Error('bad executable'), { code: 1 })
      if (name === 'openspec' && !external) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      if (args[0] === '--version') return external || readFile(path, 'utf8')
      inits.push({ args, options })
      if (transient && inits.length === 1) {
        throw Object.assign(new Error('init failed'), { stderr: 'Insufficient permissions to write' })
      }
      for (const name of ['openspec-explore', 'openspec-verify-change']) {
        const folder = join(options.cwd, '.agents', 'skills', name)
        await mkdir(folder, { recursive: true })
        await writeFile(join(folder, 'SKILL.md'), [
          '---', 'name: ' + name, 'description: Example', '---', 'CLI instructions',
        ].join('\r\n'))
      }
    },
  })
  t.after(cli.dispose)
  return { cli, installs, inits, lookups, path }
}

test('local detection is offline, explicit installs coalesce and skills load from the installed binary', async t => {
  const { cli, installs, inits, lookups } = await machine(t)
  let revision = 0
  const provider = cli.provider({ signal: new AbortController().signal, invalidate() { revision++ } })
  assert.deepEqual(await cli.request('checkCli'), { state: 'missing' })
  assert.deepEqual(await provider.list({}), [])
  assert.equal(lookups.length, 0)
  assert.equal(installs.length, 0)
  const [first, second] = await Promise.all([cli.request('installCli'), cli.request('installCli')])
  assert.equal(first.version, '2.4.2')
  assert.ok(first.managed)
  assert.deepEqual(second, first)
  assert.equal(revision, 1)
  await cli.request('installCli')
  assert.deepEqual(installs, ['2.4.2'])
  assert.deepEqual(await provider.list({ host: 'remote' }), [])
  assert.equal(inits.length, 0)
  const [entries] = await Promise.all([provider.list({}), provider.list({})])
  assert.equal(inits.length, 1)
  const [{ args, options }] = inits
  assert.deepEqual(args, ['init', '--tools', 'agents', '--profile', 'custom', '--scope', 'project'])
  assert.deepEqual(entries.map(entry => entry.name), ['openspec-explore', 'openspec-verify-change'])
  const profile = JSON.parse(await readFile(join(options.cwd, 'home', 'openspec', 'config.json')))
  assert.equal(profile.profile, 'custom')
  assert.ok(profile.workflows.includes('verify'))
  assert.notEqual(options.cwd, process.cwd())
  assert.equal(options.env.XDG_CONFIG_HOME, join(options.cwd, 'home'))
  assert.equal(entries[0].name, 'openspec-explore')
  assert.equal((await provider.get(entries[0])).content, 'CLI instructions')
  const manager = cli.provider({ signal: new AbortController().signal, invalidate() {} }, true)
  const managerEntries = await manager.list({})
  assert.ok(managerEntries.every(item => item.invocation.modelInvocable && !item.invocation.userInvocable))
  assert.ok((await provider.list({})).every(item => item.invocation.userInvocable))
  await cli.dispose()
  await assert.rejects(access(options.cwd), { code: 'ENOENT' })
})

test('strict validation targets a single change and forwards diagnostics, cancellation and workspace', async t => {
  const calls = []
  const cli = createCli({ path: join(tmpdir(), 'absent-opsx-validation-binary'), async execute(file, args, options) {
    if (args[0] === '--version') return '2.4.2'
    calls.push({ file, args, options })
    throw Object.assign(new Error('failed'), { stdout: 'invalid change', stderr: 'missing scenario' })
  } })
  t.after(cli.dispose)
  const controller = new AbortController()
  const validate = id => cli.validate(tmpdir(), id, controller.signal)
  await assert.rejects(validate('../project'), /Change ID/)
  await assert.rejects(validate('add-import'), /invalid change\nmissing scenario/)
  controller.abort()
  await assert.rejects(validate('add-import'), { name: 'AbortError' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].file, 'openspec')
  assert.deepEqual(calls[0].args, ['validate', 'add-import', '--type', 'change', '--strict', '--no-interactive'])
  assert.equal(calls[0].options.cwd, tmpdir())
  assert.equal(calls[0].options.signal, controller.signal)
})

test('a transient init permission failure retries once outside the project', async t => {
  const { cli, inits } = await machine(t, { transient: true, external: '2.4.2' })
  const provider = cli.provider({ signal: new AbortController().signal, invalidate() {} })
  assert.equal((await provider.list({}))[0].name, 'openspec-explore')
  assert.equal(inits.length, 2)
  assert.notEqual(inits[0].options.cwd, inits[1].options.cwd)
})

test('manual upgrades require the displayed version, preserve current releases and refresh skill templates', async t => {
  const { cli, installs, path, inits } = await machine(t)
  await writeFile(path, '1.15.0')
  const provider = cli.provider({ signal: new AbortController().signal, invalidate() {} })
  await provider.list({})
  assert.equal((await cli.request('checkCliUpdate')).latest, '2.4.2')
  assert.equal((await cli.request('updateCli', '2.4.1')).latest, '2.4.2')
  assert.equal(installs.length, 0)
  assert.equal((await cli.request('updateCli', '2.4.2')).version, '2.4.2')
  assert.equal((await cli.request('updateCli', '2.4.2')).message, 'cliLatest')
  await provider.list({})
  assert.deepEqual(inits.map(item => item.args.includes('--scope')), [false, true])
  assert.deepEqual(installs, ['2.4.2'])
})

test('external, damaged and unverified installations are never overwritten', async t => {
  for (const flags of [{ external: '1.15.0' }, { broken: true }]) {
    const { cli, installs } = await machine(t, flags)
    assert.equal((await cli.request('installCli')).state, flags.broken ? 'broken' : 'ready')
    const result = await cli.request('checkCliUpdate')
    if (flags.external) assert.equal(result.latest, '2.4.2')
    await cli.request('updateCli', '2.4.2')
    assert.equal(installs.length, 0)
  }
  const { cli, path } = await machine(t, { fail: true })
  await writeFile(path, '2.4.1')
  assert.equal((await cli.request('updateCli', '2.4.2')).message, 'cliChecksum')
  assert.equal((await cli.request('checkCli')).version, '2.4.1')
})

test('official release platform mapping, complete metadata and numeric version ordering', async () => {
  assert.equal(assetName('win32', 'x64'), 'openspec-windows-x64.zip')
  assert.equal(assetName('win32', 'arm64'), 'openspec-windows-arm64.zip')
  assert.equal(assetName('linux', 'x64', true), 'openspec-linux-x64-musl.tar.gz')
  assert.equal(assetName('darwin', 'arm64'), 'openspec-darwin-arm64.tar.gz')
  assert.equal(assetName('win32', 'ia32'), undefined)
  assert.ok(newer('2.10.0', '2.9.9'))
  assert.equal(newer('1.15.0', '2.0.0'), false)
  await assert.rejects(latestRelease(async () => JSON.stringify({ tag_name: 'v2.4.2', assets: [] })), /incomplete/)
})

test('checksum and staged version checks precede replacement and leave no partial install', async t => {
  const root = await mkdtemp(join(tmpdir(), 'spec install-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const destination = join(root, 'openspec')
  await writeFile(destination, 'old')
  const name = assetName(process.platform, process.arch,
    process.platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime)
  let bytes = Buffer.from('not verified')
  let extracted = 0
  const hash = createHash('sha256').update('verified').digest('hex')
  const options = {
    destination, async addPath() {},
    async get(url) { return url.endsWith('SHA256SUMS') ? hash + '  ' + name + '\n' : bytes },
    async extract(file, output) { extracted++; await writeFile(output, 'new') },
  }
  const attempt = () => installBinary('2.4.2', async () => '2.4.2', options)
  await assert.rejects(attempt(), /checksum/)
  assert.equal(extracted, 0)
  bytes = Buffer.from('verified')
  await assert.rejects(installBinary('2.4.2', async () => '1.0.0', options), /version/)
  assert.equal(await readFile(destination, 'utf8'), 'old')
  await attempt()
  assert.equal(await readFile(destination, 'utf8'), 'new')
  assert.deepEqual(await readdir(root), ['openspec'])
})
