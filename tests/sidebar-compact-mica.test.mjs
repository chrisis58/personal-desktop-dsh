// Set DSH_STOCK_ASAR to an original release archive to run the integration test.
// Only disposable copies are patched.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdtemp, open, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { applyMica, inspectMica } from '../plugins/sidebar-compact/mica-installer.js'
import { micaPatches } from '../plugins/sidebar-compact/mica-patch-data.js'

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sidebar-compact-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return join(dir, 'app.asar')
}

test('unique release identities and ordered edits', () => {
  const versions = new Set()
  const hashes = new Set()
  for (const patch of micaPatches) {
    versions.add(patch.version)
    for (const hash of [patch.originalArchiveHash, patch.patchedArchiveHash]) {
      assert.match(hash, /^[0-9a-f]{64}$/)
      hashes.add(hash)
    }
    for (const entry of Object.values(patch.entries)) {
      let cursor = 0
      for (const { start, end } of entry.edits) {
        assert.ok(cursor <= start && start <= end)
        cursor = end
      }
    }
  }
  assert.equal(versions.size, micaPatches.length)
  assert.equal(hashes.size, versions.size * 2)
})

test('missing and unknown archives are left untouched', async t => {
  const path = await fixture(t)
  assert.equal((await applyMica(path)).status, 'unavailable')
  await writeFile(path, 'unknown')
  assert.equal((await applyMica(path)).status, 'unsupported')
  assert.equal(await readFile(path, 'utf8'), 'unknown')
})

const stock = process.env.DSH_STOCK_ASAR
test('stock copy, backup, syntax, idempotence and pending recovery', { skip: !stock }, async t => {
  const path = await fixture(t)
  await copyFile(stock, path)
  const ready = await inspectMica(path)
  assert.equal(ready.status, 'ready')
  const version = ready.supportedVersion
  const backup = path + '.sidebar-compact-' + version + '.bak'
  const pending = path + '.sidebar-compact-' + version + '.pending'
  const installed = { status: 'installed', supportedVersion: version }
  assert.deepEqual(await applyMica(path), installed)
  assert.deepEqual(await inspectMica(backup), ready)
  assert.deepEqual(await applyMica(path), installed)
  const data = await readFile(path)
  const start = 8 + data.readUInt32LE(4)
  const entries = JSON.parse(data.subarray(16, 16 + data.readUInt32LE(12))).files.lib.files
  for (const [name, mode] of [['main.js', 'module'], ['preload-app.cjs', 'commonjs']]) {
    const entry = entries[name]
    const pos = start + Number(entry.offset)
    const input = data.subarray(pos, pos + entry.size).toString()
    assert.match(input, /--dsh-windows-mica/)
    assert.match(input, mode === 'module' ? /backgroundMaterial: "mica"/ : /data-dsh-windows-mica/)
    const check = spawnSync(process.execPath, ['--input-type=' + mode, '--check'], { input, encoding: 'utf8' })
    assert.equal(check.status, 0, check.stderr)
  }

  await rename(path, pending)
  await copyFile(backup, path)
  assert.equal((await inspectMica(path)).status, 'pending')
  await writeFile(backup, 'invalid backup')
  assert.equal((await applyMica(path)).status, 'error')
  assert.equal((await inspectMica(path)).status, 'pending')
  await copyFile(stock, backup)
  assert.deepEqual(await applyMica(path), installed)
  await copyFile(backup, path)
  assert.deepEqual(await inspectMica(path), ready)
  const file = await open(path, 'r+')
  try { await file.write(Buffer.from([255]), 0, 1, 0) } finally { await file.close() }
  assert.equal((await applyMica(path)).status, 'unsupported')
})
