#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const version = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')).version
const output = process.argv.includes('--verify') ? await fs.mkdtemp(path.join(os.tmpdir(), 'histscriptor-release-')) : path.join(root, 'release')
const skill = path.join(root, 'skills', 'histscriptor-citation')
const blocked = /(?:C:\\Users\\|\/Users\/|BEGIN (?:RSA |OPENSSH )?PRIVATE KEY|\b(?:password|api[_-]?key|secret)\s*[:=]|用户上传：)/iu
const forbiddenNames = /(?:\.env(?:\.|$)|\.pdf$|\.(?:png|jpe?g|gif)$|private|thesis|research)/iu

async function files(dir, prefix = '') {
  const result = []
  for (const item of await fs.readdir(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, item.name)
    const relative = path.join(prefix, item.name)
    if (item.isDirectory()) result.push(...await files(absolute, relative))
    else result.push({ name: relative.replace(/\\/gu, '/'), data: await fs.readFile(absolute) })
  }
  return result
}

function crc32(data) {
  let crc = 0xffffffff
  for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)) }
  return (crc ^ 0xffffffff) >>> 0
}

function zip(entries) {
  const local = []; const central = []; let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name); const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data); const crc = crc32(data)
    const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6); header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26)
    const directory = Buffer.alloc(46); directory.writeUInt32LE(0x02014b50, 0); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6); directory.writeUInt16LE(0x0800, 8); directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(data.length, 24); directory.writeUInt16LE(name.length, 28); directory.writeUInt32LE(offset, 42)
    local.push(header, name, data); central.push(directory, name); offset += header.length + name.length + data.length
  }
  const size = central.reduce((sum, item) => sum + item.length, 0); const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, ...central, end])
}

function audit(entries) {
  for (const entry of entries) {
    if (forbiddenNames.test(entry.name)) throw new Error(`公开审计拒绝文件：${entry.name}`)
    if (blocked.test(entry.data.toString('utf8'))) throw new Error(`公开审计发现敏感内容：${entry.name}`)
  }
}

function redSkill() {
  return `---\nname: histscriptor-citation-redskill\ndescription: 为历史学研究生成、修改、检查和统一脚注、尾注与参考文献；在用户明确要求处理引注、书目信息或来源身份时使用。\n---\n\n# HistScriptor Citation（RedSkill版）\n\n- 保留用户提供的作者、题名、版本、页码和档号；不得补造缺失信息或把转引写成直接查阅。\n- 修改解释性或混合脚注时，仅调整书目信息，保留原有论证和限定语。\n- 用户要求修改时，保留原稿并交付修订文本和简明 Markdown 说明；检查时只报告问题。\n- 本版不含规则脚本、联网核验、OCR、Word 写回或期刊专属格式承诺。无法确认时标记待核，不猜测。\n\n版本：${version}\n`
}

function lite() {
  return `# HistScriptor Citation Lite\n\n用于历史学脚注和参考文献的安全提示词。\n\n1. 先判断来源类型和用户实际使用版本。\n2. 不补造作者、出版项、页码、DOI、档号或访问经历。\n3. 不混用原著、译本、再版、卷册或电子载体信息。\n4. 保留解释性文字、转引关系和复合脚注中的连接语。\n5. 缺项、冲突或推断字段必须标为待确认。\n6. 用户说“修改”时给出修订副本与修改说明；说“检查”时仅给简明检查结果。\n\n版本：${version}\n`
}

async function main() {
  const full = (await files(skill)).map((entry) => ({ ...entry, name: `histscriptor-citation/${entry.name}` }))
  audit(full)
  const plugin = [{ name: 'histscriptor-citation/.codex-plugin/plugin.json', data: await fs.readFile(path.join(root, '.codex-plugin', 'plugin.json')) }, ...full.map((entry) => ({ ...entry, name: `histscriptor-citation/skills/${entry.name}` }))]
  const red = [{ name: 'histscriptor-citation-redskill/SKILL.md', data: redSkill() }]
  audit(plugin); audit(red); audit([{ name: 'histscriptor-citation-lite.md', data: lite() }])
  await fs.mkdir(output, { recursive: true })
  const artifacts = {
    [`histscriptor-citation-full-v${version}.zip`]: zip(full),
    [`histscriptor-citation-codex-plugin-v${version}.zip`]: zip(plugin),
    [`histscriptor-citation-redskill-v${version}.zip`]: zip(red),
    [`histscriptor-citation-lite-v${version}.md`]: Buffer.from(lite()),
  }
  for (const [name, data] of Object.entries(artifacts)) await fs.writeFile(path.join(output, name), data)
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  const filesMeta = Object.entries(artifacts).map(([name, data]) => ({ name, sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length }))
  await fs.writeFile(path.join(output, 'SHA256SUMS.txt'), filesMeta.map((item) => `${item.sha256}  ${item.name}`).join('\n') + '\n')
  await fs.writeFile(path.join(output, 'release-manifest.json'), JSON.stringify({ name: 'histscriptor-citation', version, commit, files: filesMeta }, null, 2) + '\n')
  const check = JSON.parse(execFileSync(process.execPath, [path.join(skill, 'scripts', 'histscriptor.mjs'), 'self-check'], { encoding: 'utf8' }))
  if (!check.ok) throw new Error(`Skill self-check failed: ${check.errors.join('；')}`)
  if (process.argv.includes('--verify')) await fs.rm(output, { recursive: true, force: true })
  process.stdout.write(JSON.stringify({ ok: true, output: process.argv.includes('--verify') ? 'temporary-cleaned' : output, files: filesMeta.map(({ name }) => name) }) + '\n')
}

main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1 })
