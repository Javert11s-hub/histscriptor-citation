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

test('Lite Markdown keeps the actionable citation contract', () => {
  const lite = fs.readFileSync(path.join(root, 'tools', 'lite-template.md'), 'utf8')
  for (const requirement of ['不替用户创造证据', '《历史研究》', '《世界历史》', '《近代史研究》', '馆藏档案', '首次引用', 'PDF 页序', '转引', '联合国文件', '缺失或待核验字段', '问题位置—问题—建议']) {
    assert.match(lite, new RegExp(requirement, 'u'))
  }
  const bytes = Buffer.byteLength(lite.replaceAll('{{version}}', '0.0.0'))
  assert.ok(bytes >= 12000, `Lite Markdown is too small: ${bytes} bytes`)
  assert.ok(bytes <= 30000, `Lite Markdown exceeds 30000 bytes: ${bytes}`)
})

test('GitHub Actions use immutable commit SHAs', () => {
  for (const name of ['test.yml', 'release-build.yml']) {
    const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', name), 'utf8')
    const actions = [...workflow.matchAll(/uses:\s+actions\/[^@\s]+@([^\s#]+)/gu)]
    assert.ok(actions.length > 0, `${name} has no GitHub Actions dependencies`)
    for (const [, ref] of actions) assert.match(ref, /^[0-9a-f]{40}$/u, `${name} uses mutable ref ${ref}`)
  }
})

test('tagged builds publish every release artifact', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-build.yml'), 'utf8')
  assert.match(workflow, /contents:\s+write/u)
  assert.match(workflow, /release_tag/u)
  assert.match(workflow, /RELEASE_TAG/u)
  assert.match(workflow, /gh release (?:create|upload)/u)
  assert.match(workflow, /release\/\*/u)
})

test('citation metadata points to the canonical repository', () => {
  const citation = fs.readFileSync(path.join(root, 'CITATION.cff'), 'utf8')
  assert.match(citation, /repository-code:\s+"https:\/\/github\.com\/Javert11s-hub\/histscriptor-citation"/u)
})
