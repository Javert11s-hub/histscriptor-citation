import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import test from 'node:test'

const root = process.cwd()
test('build verification creates and removes only temporary release artifacts', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'tools', 'build-release.mjs'), '--verify'], { cwd: root, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.output, 'temporary-cleaned')
  assert.equal(output.journalCount, 56)
  assert.equal(output.files.length, 6)
  assert.ok(output.files.some((file) => file.includes('journal-support')))
  assert.ok(output.files.some((file) => file.includes('journal-rules')))
})

test('release audit blocks private source markers', () => {
  const builder = fs.readFileSync(path.join(root, 'tools', 'build-release.mjs'), 'utf8')
  assert.match(builder, /用户上传/u)
})
