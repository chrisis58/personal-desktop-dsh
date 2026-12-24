import assert from 'node:assert/strict'
import test from 'node:test'
import { access, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createCli } from '../plugins/task-board/cli.js'

function machine(node, { fail, noNpm, broken } = {}) {
  const installs = [], inits = []
  let version
  const cli = createCli(async (name, args, options) => {
    if (name === 'node') return node
    if (name === 'npm' && args[0] === '--version') return noNpm ? '' : '10.9.0'
    if (name === 'npm') {
      installs.push(args)
      if (fail) throw new Error('network')
      version = args[2].split('@').at(-1)
      return ''
    }
    if (name === 'where.exe') return 'openspec.cmd'
    assert.equal(name, 'openspec')
    if (broken) throw Object.assign(new Error('bad executable'), { code: 1 })
    if (!version) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
    if (args[0] === '--version') return version
    inits.push({ args, options })
    const folder = join(options.cwd, '.agents', 'skills', 'openspec-explore')
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'SKILL.md'), [
      '---', 'name: openspec-explore', 'description: Explore', '---', 'CLI instructions',
    ].join('\r\n'))
  })
  return { cli, installs, inits }
}

for (const [node, version] of [['v20.19.6', '1.15.0'], ['v22.20.0', '2.4.2'], ['v24.13.0', '2.4.2']]) {
  test('Node ' + node + ' checks without installing, installs once on request and loads isolated CLI skills', async t => {
    const { cli, installs, inits } = machine(node)
    t.after(cli.dispose)
    let revision = 0
    const provider = cli.provider({ signal: new AbortController().signal, invalidate() { revision++ } })
    assert.deepEqual(await cli.check(), { state: 'missing', installVersion: version })
    assert.deepEqual(await provider.list({}), [])
    assert.equal(installs.length, 0)
    const [first, second] = await Promise.all([cli.install(), cli.install()])
    assert.deepEqual(first, { state: 'ready', version })
    assert.deepEqual(second, first)
    assert.equal(revision, 1)
    assert.deepEqual(await cli.install(), first)
    assert.deepEqual(installs, [['install', '-g', '@fission-ai/openspec@' + version,
      '--ignore-scripts', '--no-audit', '--no-fund']])
    assert.deepEqual(await provider.list({ host: 'remote' }), [])
    assert.equal(inits.length, 0)
    const [entries] = await Promise.all([provider.list({}), provider.list({})])
    assert.equal(inits.length, 1)
    const [{ args, options }] = inits
    assert.deepEqual(args.slice(0, 5), ['init', '--tools', 'agents', '--profile', 'core'])
    assert.deepEqual(args.slice(5), version.startsWith('2.') ? ['--scope', 'project'] : [])
    assert.notEqual(options.cwd, process.cwd())
    assert.equal(options.env.XDG_CONFIG_HOME, join(options.cwd, 'home'))
    assert.equal(entries[0].name, 'openspec-explore')
    assert.equal((await provider.get(entries[0])).content, 'CLI instructions')
    await cli.dispose()
    await assert.rejects(access(options.cwd), { code: 'ENOENT' })
  })
}

test('unavailable prerequisites or broken binaries never trigger installation', async () => {
  for (const [node, flags, expected] of [['v20.18.0', {}, 'node'], ['v24.0.0', { noNpm: true }, 'npm'],
    ['v24.0.0', { broken: true }, 'broken']]) {
    const { cli, installs } = machine(node, flags)
    assert.equal((await cli.install()).state, expected)
    assert.equal(installs.length, 0)
  }
  const { cli } = machine('v20.19.6', { fail: true })
  assert.deepEqual(await cli.install(), { state: 'failed', installVersion: '1.15.0' })
  assert.equal((await cli.check()).state, 'missing')
})
