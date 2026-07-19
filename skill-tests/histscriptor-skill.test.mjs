import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()
const script = path.join(root, 'skills', 'histscriptor-citation', 'scripts', 'histscriptor.mjs')

function run(command, input) {
  const result = spawnSync(process.execPath, [script, command], {
    cwd: root,
    input: input === undefined ? undefined : JSON.stringify(input),
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

function extractStoredZip(buffer, destination) {
  let offset = 0
  while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
    assert.equal(buffer.readUInt16LE(offset + 8), 0, 'release ZIP must use stored entries')
    const size = buffer.readUInt32LE(offset + 18)
    const nameLength = buffer.readUInt16LE(offset + 26)
    const extraLength = buffer.readUInt16LE(offset + 28)
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString('utf8')
    const target = path.resolve(destination, name)
    assert.ok(target.startsWith(`${path.resolve(destination)}${path.sep}`), `unsafe ZIP path: ${name}`)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    const start = offset + 30 + nameLength + extraLength
    fs.writeFileSync(target, buffer.subarray(start, start + size))
    offset = start + size
  }
}

test('lists all 56 journals with honest support counts', () => {
  const result = run('list')
  assert.equal(result.total, 56)
  assert.deepEqual(result.support, { complete: 31, basic: 19, listed: 6 })
})

test('lists bibliography and exchange formats with current GB/T variants', () => {
  const result = run('formats', { mode: 'performance' })
  assert.ok(result.formats.some((format) => format.id === 'gbt7714-2025-numeric'))
  assert.ok(result.formats.some((format) => format.id === 'gbt7714-2025-authoryear'))
  assert.ok(result.formats.some((format) => format.id === 'gbt7714-2015-numeric' && format.status === 'superseded'))
  assert.ok(result.formats.some((format) => format.id === 'noteexpress'))
  assert.ok(result.gbt7714_2025.importantChanges.some((item) => item.includes('预印本')))
})

test('builds a deduplicated GB/T numeric list in actual note order', () => {
  const b = { sourceId: 'b', sourceType: 'book', authors: ['乙'], title: '乙书', place: '北京', publisher: '甲社', year: '2020' }
  const a = { sourceId: 'a', sourceType: 'book', authors: ['甲'], title: '甲书', place: '北京', publisher: '乙社', year: '2021' }
  const result = run('bibliography', { format: 'gbt7714-2025-numeric', items: [{ ...b, noteNumber: 3 }, { ...a, noteNumber: 1 }, { ...b, noteNumber: 4 }] })
  assert.equal(result.sourceCount, 2)
  assert.deepEqual(result.results.map((item) => item.noteNumber), [1, 3])
  assert.match(result.text, /^\[1\] 甲．甲书\[M\]/u)
})

test('keeps every endnote occurrence and ignores unsafe reordering', () => {
  const book = { sourceId: 'book', sourceType: 'book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020' }
  const result = run('bibliography', { format: 'gbt7714-2025-numeric', output: 'endnotes', sort: 'author', items: [{ ...book, noteNumber: 2 }, { ...book, noteNumber: 1 }] })
  assert.equal(result.sourceCount, 2)
  assert.deepEqual(result.results.map((item) => item.noteNumber), [1, 2])
  assert.ok(result.warnings.some((warning) => warning.includes('实际出现顺序')))
  assert.ok(result.warnings.some((warning) => warning.includes('尚未修改Word')))
})

test('supports new GB/T 2025 source types and common exchange output', () => {
  const preprint = run('bibliography', { format: '国标2025', source: { sourceType: 'preprint', authors: ['张三'], title: '史料数据研究', publicationPlatform: '预印本平台', date: '2026-01-01', accessDate: '2026-07-18', url: 'https://example.org/preprint', carrierType: 'online' } })
  assert.match(preprint.text, /\[PP\/OL\]/u)
  const bibtex = run('bibliography', { format: 'BibTeX', source: { sourceType: 'journal_article', authors: ['John Smith'], title: 'History', containerTitle: 'Historical Review', year: '2020' } })
  assert.match(bibtex.text, /@article\{/u)
})

test('returns a compact target rule instead of the complete catalog', () => {
  const result = run('rules', { target: '历史研究', mode: 'standard' })
  assert.equal(result.journal.id, 'historical-research')
  assert.ok(Buffer.byteLength(JSON.stringify(result.journal)) <= 4096)
  assert.equal(result.journal.guideline, undefined)
})

test('formats first and subsequent book citations without reusing the first locator', () => {
  const book = { sourceId: 'book-1', sourceType: 'book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020' }
  const result = run('convert', { target: '历史研究', items: [{ ...book, locator: '12' }, { ...book, locator: '48' }] })
  assert.equal(result.results[0].citation, '王明：《近代中国史》，北京：中华书局，2020年，第12页。')
  assert.equal(result.results[1].citation, '王明：《近代中国史》，第48页。')
})

test('applies Modern History Studies publication and repeat rules', () => {
  const book = { sourceId: 'book-1', sourceType: 'book', authors: ['胡绳'], title: '从鸦片战争到五四运动', volume: '上', publisher: '上海人民出版社', year: '1982' }
  const result = run('convert', { target: '近代史研究', items: [{ ...book, locator: '45' }, { ...book, locator: '48' }] })
  assert.equal(result.results[0].citation, '胡绳：《从鸦片战争到五四运动》上，上海人民出版社1982年版，第45页。')
  assert.equal(result.results[1].citation, '胡绳：《从鸦片战争到五四运动》上，第48页。')
})

test('formats foreign books and preserves italics in Markdown', () => {
  const result = run('convert', { target: '世界历史', source: { sourceType: 'book', language: 'en', authors: ['John Smith'], title: 'A History of Example', place: 'London', publisher: 'Example Press', year: '2020', locator: '12' } })
  assert.equal(result.results[0].citation, 'John Smith, A History of Example, London: Example Press, 2020, p. 12.')
  assert.match(result.results[0].markdown, /\*A History of Example\*/u)
})

test('formats classical texts and keeps the supplied edition', () => {
  const result = run('convert', { target: '近代史研究', source: { sourceType: 'local_gazetteer', title: '代州志', reignTitle: '光绪', volume: '3', section: '地理志·物产', edition: '光绪刻本', locator: '3' } })
  assert.equal(result.results[0].citation, '光绪《代州志》卷3《地理志·物产》，光绪刻本，第3页。')
})

test('keeps a confirmed archive reference verbatim', () => {
  const result = run('convert', { target: '近代史研究', source: { sourceType: 'archival_record', fileTitle: '傅良佐致国务院电', documentDate: '1917年9月15日', repository: '中国第二历史档案馆', collection: '北洋档案', referenceCode: '1011/5961' } })
  assert.match(result.results[0].citation, /1011\/5961/u)
  assert.ok(result.results[0].warnings.some((warning) => warning.includes('原样保留')))
})

test('treats FRUS as a published government document series', () => {
  const result = run('convert', { target: '世界历史', source: { sourceType: 'government_document_series', language: 'en', institutions: ['U.S. Department of State'], title: 'Foreign Relations of the United States', volume: 'I', place: 'Washington', publisher: 'Government Printing Office', year: '1960', locator: '12' } })
  assert.match(result.results[0].citation, /Foreign Relations of the United States/u)
  assert.ok(result.results[0].warnings.some((warning) => warning.includes('NARA')))
})

test('preserves compound-note wording and source order', () => {
  const base = { sourceType: 'book', authors: ['王明'], place: '北京', publisher: '中华书局', year: '2020', locator: '12' }
  const result = run('convert', { target: '历史研究', mode: 'performance', items: [{ prefix: '关于这一问题，参见', sources: [{ ...base, title: '甲书' }, { ...base, title: '乙书' }] }] })
  assert.match(result.results[0].citation, /^关于这一问题，参见王明：《甲书》/u)
  assert.match(result.results[0].citation, /；王明：《乙书》/u)
  assert.equal(result.results[0].parts.length, 2)
})

test('keeps skill guidance progressive and directly discoverable', () => {
  const skill = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'SKILL.md'), 'utf8')
  for (const file of ['trigger-and-style.md', 'context-and-files.md', 'pdf-ocr-version.md', 'citation-relations.md', 'explanatory-notes.md', 'archives-and-series.md', 'public-institutional-sources.md', 'document-review-report.md', 'privacy-and-network.md']) {
    assert.match(skill, new RegExp(file.replace('.', '\\.')))
    assert.ok(fs.existsSync(path.join(root, 'skills', 'histscriptor-citation', 'references', file)))
  }
  assert.ok(skill.split(/\r?\n/u).length < 500)
})

test('defaults document work to safe edits and concise Markdown delivery', () => {
  const skill = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'SKILL.md'), 'utf8')
  const report = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'document-review-report.md'), 'utf8')
  const agent = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'agents', 'openai.yaml'), 'utf8')
  const guidance = `${skill}\n${report}`

  for (const text of ['_HistScriptor修订', '_HistScriptor修改说明.md', '_HistScriptor检查报告.md', '已执行', '暂未执行', '需要用户确认', '第8页脚注①']) {
    assert.match(guidance, new RegExp(text.replace('.', '\\.')))
  }
  assert.match(guidance, /“完整报告、逐条报告”：仅在用户明确要求后生成/u)
  assert.match(guidance, /不得覆盖/u)
  assert.match(guidance, /不得重新读取或分析全文/u)
  assert.match(agent, /简明 ?Markdown说明/u)
  assert.doesNotMatch(skill, /默认只生成结果或报告，不修改原稿/u)
})

test('preserves review safety and evidence-aware network verification', () => {
  const skill = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'SKILL.md'), 'utf8')
  const report = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'document-review-report.md'), 'utf8')
  const network = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'privacy-and-network.md'), 'utf8')

  for (const rule of ['不得补造来源信息', '不得擅自扩大修改范围', '`coursework`', '`thesis`', '`publication`', '`custom`']) assert.match(`${skill}\n${report}`, new RegExp(rule))
  for (const status of ['`provided`', '`verified`', '`inferred`', '`missing`', '`conflicting`']) assert.match(network, new RegExp(status))
  for (const mode of ['`off`', '`verify`', '`extensive`']) assert.match(network, new RegExp(mode))
  assert.match(network, /不得联网补充具体引用页码、folio、档案卷件号/u)
  assert.match(network, /先归一化、去重，再按来源批量核验/u)
})

test('declares action boundaries, relation limits, and readable severity labels', () => {
  const trigger = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'trigger-and-style.md'), 'utf8')
  const relations = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'citation-relations.md'), 'utf8')
  const report = fs.readFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'document-review-report.md'), 'utf8')
  for (const action of ['`report`', '`suggest`', '`apply`']) assert.match(trigger, new RegExp(action))
  for (const relation of ['`full-first`', '`short-subsequent`', '`immediate-repeat-same-locator`', '`secondary-citation`', '`parallel-citation`']) assert.match(relations, new RegExp(relation))
  assert.match(relations, /不是删除脚注具体页码后去重/u)
  assert.match(trigger, /不因引注可能“顺便有用”而扩大范围/u)
  for (const label of ['必须修正', '建议核对', '可改进', '说明']) assert.match(report, new RegExp(label))
})

test('self-check reports development fallback and installed rule roots honestly', () => {
  const local = run('self-check')
  assert.equal(local.ruleSource, 'installed-package')
  assert.equal(local.rulesContractVersion, local.engineContractVersion)
  assert.ok(local.capabilities.some((item) => item.id === 'native-word-footnotes' && item.providers.includes('host-dependent')))

  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'histscriptor-install-'))
  const installed = path.join(destination, 'histscriptor-citation')
  try {
    fs.cpSync(path.join(root, 'skills', 'histscriptor-citation'), installed, { recursive: true })
    fs.rmSync(path.join(installed, 'references', 'rules'), { recursive: true, force: true })
    fs.mkdirSync(path.join(installed, 'references', 'rules'), { recursive: true })
    for (const name of ['catalog.json', 'source-conventions.json', 'venues.json', 'output-formats.json']) fs.copyFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'rules', name), path.join(installed, 'references', 'rules', name))
    const checked = spawnSync(process.execPath, [path.join(installed, 'scripts', 'histscriptor.mjs'), 'self-check'], { cwd: installed, encoding: 'utf8' })
    assert.equal(checked.status, 0, checked.stderr)
    assert.equal(JSON.parse(checked.stdout).ruleSource, 'installed-package')
  } finally {
    fs.rmSync(destination, { recursive: true, force: true })
  }
})

test('self-check names missing installed rules and provides a safe fallback', () => {
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'histscriptor-broken-'))
  const installed = path.join(destination, 'histscriptor-citation')
  try {
    fs.cpSync(path.join(root, 'skills', 'histscriptor-citation'), installed, { recursive: true })
    fs.rmSync(path.join(installed, 'references', 'rules'), { recursive: true, force: true })
    fs.mkdirSync(path.join(installed, 'references', 'rules'), { recursive: true })
    fs.copyFileSync(path.join(root, 'skills', 'histscriptor-citation', 'references', 'rules', 'catalog.json'), path.join(installed, 'references', 'rules', 'catalog.json'))
    const checked = spawnSync(process.execPath, [path.join(installed, 'scripts', 'histscriptor.mjs'), 'self-check'], { cwd: installed, encoding: 'utf8' })
    assert.equal(checked.status, 1)
    const result = JSON.parse(checked.stdout)
    assert.ok(result.missingFiles.includes('source-conventions.json'))
    assert.match(result.fallback, /Agent仍可进行基础引注判断/u)
  } finally {
    fs.rmSync(destination, { recursive: true, force: true })
  }
})

test('uses only provided or strongly verified fields from the matching copy', () => {
  const base = { sourceType: 'book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '12' }
  const verified = run('convert', {
    target: '历史研究',
    source: {
      ...base,
      usedCopy: { publicationIdentity: '2020-edition', medium: 'print' },
      fieldEvidence: { publisher: { status: 'verified', source: '出版社书目页', sourceType: 'publisher-official', confidence: 'high', publicationIdentity: '2020-edition' } },
    },
  })
  assert.equal(verified.results[0].citation, '王明：《近代中国史》，北京：中华书局，2020年，第12页。')
  assert.deepEqual(verified.results[0].evidence[0].withheld, [])

  for (const fieldEvidence of [
    { publisher: { status: 'inferred' } },
    { publisher: { status: 'verified', source: '搜索结果', sourceType: 'search-summary', confidence: 'low' } },
    { publisher: { status: 'verified', source: '出版社书目页', sourceType: 'publisher-official', confidence: 'high', publicationIdentity: 'another-edition' } },
  ]) {
    const child = spawnSync(process.execPath, [script, 'convert'], {
      cwd: root,
      input: JSON.stringify({ target: '历史研究', source: { ...base, usedCopy: { publicationIdentity: '2020-edition' }, fieldEvidence } }),
      encoding: 'utf8',
    })
    assert.equal(child.status, 1)
    const result = JSON.parse(child.stdout)
    assert.ok(result.results[0].missing.includes('publisher'))
    assert.ok(result.results[0].warnings.some((warning) => warning.includes('未写入结果')))
  }
})

test('builds bibliography page ranges independently from note locators', () => {
  const result = run('bibliography', { format: 'APA', source: { sourceType: 'journal_article', authors: ['John Smith'], title: 'History', containerTitle: 'Historical Review', year: '2020', volume: '5', issue: '2', locator: '223', sourcePageRange: '215-239' } })
  assert.match(result.text, /215–239/u)
  assert.doesNotMatch(result.text, /223/u)
})

test('publishes a compact input contract and examples', () => {
  const schema = run('schema', { sourceType: 'book' })
  assert.deepEqual(schema.sources.book.required, ['authors', 'title', 'publisher', 'year'])
  assert.ok(schema.sources.book.optional.includes('isbn'))
  const examples = run('examples')
  assert.equal(examples.examples.length, 2)
  assert.equal(examples.examples[1].source.sourceType, 'archival_record')
})

test('refuses incomplete APA MLA and Chicago records without placeholders', () => {
  for (const format of ['APA', 'MLA', 'Chicago']) {
    const child = spawnSync(process.execPath, [script, 'bibliography'], { cwd: root, input: JSON.stringify({ format, source: { sourceType: 'book', title: 'Untitled-ish' } }), encoding: 'utf8' })
    assert.equal(child.status, 1)
    const result = JSON.parse(child.stdout)
    assert.equal(result.ok, false)
    assert.deepEqual(result.results[0].missing, ['authors', 'publisher', 'year'])
    assert.doesNotMatch(result.text, /pending|n\.d\./iu)
  }
})

test('actually shortens repeated journal articles and theses', () => {
  const article = { sourceId: 'article', sourceType: 'journal_article', authors: ['张三'], title: '文章', containerTitle: '历史研究', year: '2020', issue: '4' }
  const articles = run('convert', { target: '历史研究', items: [{ ...article, locator: '1-2' }, { ...article, locator: '3-4' }] })
  assert.equal(articles.results[1].citation, '张三：《文章》，第3—4页。')
  assert.doesNotMatch(articles.results[1].citation, /《历史研究》/u)
  const thesis = { sourceId: 'thesis', sourceType: 'thesis', authors: ['李四'], title: '地方史研究', institution: '某大学', year: '2022' }
  const theses = run('convert', { target: '历史研究', items: [{ ...thesis, locator: '10' }, { ...thesis, locator: '20' }] })
  assert.equal(theses.results[1].citation, '李四：《地方史研究》，第20页。')
})

test('keeps source identity independent from output detail and prioritizes DOI', () => {
  const first = { sourceType: 'journal_article', language: 'en', authors: ['John Smith'], title: 'An Article', containerTitle: 'History', year: '2020', doi: '10.1234/example', locator: '1' }
  const second = { ...first, title: 'An  Article!', doi: 'https://doi.org/10.1234/example', locator: '2' }
  for (const outputDetail of ['compact', 'standard', 'debug']) {
    const result = run('convert', { target: '世界历史', outputDetail, items: [first, second] })
    assert.equal(result.results[1].citation, 'John Smith, “An  Article!”, p. 2.')
  }
})

test('formats Hansard as a parliamentary debate with column locators', () => {
  const result = run('convert', { target: '世界历史', source: { sourceType: 'parliamentary_debate', language: 'en', title: 'Hansard’s Parliamentary Debates', chamber: 'House of Commons', volume: '205', date: '10 March 1870', debateTitle: 'Irish Land Bill', locatorType: 'column', locator: '122-128' } })
  assert.match(result.results[0].citation, /Hansard’s Parliamentary Debates/u)
  assert.match(result.results[0].citation, /cols\. 122–128/u)
  assert.ok(result.results[0].warnings.some((warning) => warning.includes('专类文献')))
})

test('preserves United Nations document symbols and parallel symbols', () => {
  const result = run('convert', { target: '世界历史', source: { sourceType: 'un_document', language: 'en', documentSymbol: 'A/78/123', parallelSymbols: ['S/2023/456'], organization: 'United Nations', title: 'Letter dated 1 June 2023', date: '2 June 2023' } })
  assert.match(result.results[0].citation, /A\/78\/123 \/ S\/2023\/456/u)
  assert.ok(result.results[0].warnings.some((warning) => warning.includes('原样保留')))
})

test('formats treaty-series and international-court locators without treating them as journals', () => {
  const treaty = run('convert', { target: '世界历史', source: { sourceType: 'treaty_series_entry', language: 'en', title: 'Convention on Example', series: 'UNTS', volume: '1', locator: '16' } })
  assert.equal(treaty.results[0].citation, 'Convention on Example, 1 UNTS 16.')
  const judgment = run('convert', { target: '世界历史', source: { sourceType: 'international_judicial', language: 'en', title: 'Certain Example Assets', decisionType: 'Judgment', reportSeries: 'I.C.J. Reports', year: '2023', locator: '51', paragraph: '34' } })
  assert.equal(judgment.results[0].citation, 'Certain Example Assets, Judgment, I.C.J. Reports 2023, p. 51, para. 34.')
})

test('makes output detail change payload size without changing citation semantics', () => {
  const first = { sourceType: 'book', language: 'en', authors: ['John Smith'], title: 'A History', place: 'London', publisher: 'Press', year: '2020', locator: '1' }
  const second = { ...first, title: 'A  History', locator: '2' }
  const low = run('convert', { target: '世界历史', outputDetail: 'compact', items: [first, second] })
  const standard = run('convert', { target: '世界历史', mode: 'standard', items: [first, second] })
  const performance = run('convert', { target: '世界历史', outputDetail: 'debug', items: [first, second] })
  assert.equal(low.results[0].markdown, undefined)
  assert.equal(low.results[1].citation, standard.results[1].citation)
  assert.doesNotMatch(performance.results[1].citation, /London: Press/u)
  assert.ok(performance.results[1].parts)
})

test('loads venue overrides without copying the base style', () => {
  const result = run('rules', { target: 'nankai-chunqiu-2026', mode: 'standard' })
  assert.equal(result.journal.id, 'historical-research')
  assert.deepEqual(result.venue.overrides, ['统一使用脚注'])
})

test('can return an optional AI processing record', () => {
  const result = run('convert', { target: '历史研究', includeProcessingRecord: true, source: { sourceType: 'book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '12' } })
  assert.match(result.processingRecord, /未用于：核心观点、论证和史料内容生成/u)
  assert.match(result.processingRecord, /联网核验：未使用/u)
})

test('preserves uncertain archive references and refuses missing identifiers', () => {
  const child = spawnSync(process.execPath, [script, 'convert'], { cwd: root, input: JSON.stringify({ target: '世界历史', source: { sourceType: 'archival_record', repository: '某档案馆', originalText: '原注文' } }), encoding: 'utf8' })
  assert.equal(child.status, 1)
  const result = JSON.parse(child.stdout)
  assert.equal(result.ok, false)
  assert.equal(result.results[0].citation, null)
  assert.ok(result.results[0].missing.includes('referenceCode'))
})

test('helps with an unknown journal by creating a task-only rule', () => {
  const missing = spawnSync(process.execPath, [script, 'rules'], { cwd: root, input: JSON.stringify({ target: '未收录期刊' }), encoding: 'utf8' })
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /temporary-style/u)
  const temporary = run('temporary-style', { target: '未收录期刊', baseJournal: '历史研究', overrides: ['改为尾注'] })
  assert.equal(temporary.status, 'task_only')
  assert.equal(temporary.baseRule.id, 'historical-research')
})

test('exports and validates the public candidate without private source files', () => {
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'histscriptor-release-'))
  try {
    run('export-all', { output: destination })
    run('export-all', { output: destination })
    assert.equal(fs.readFileSync(path.join(destination, '.histscriptor-export'), 'utf8'), 'HistScriptor Citation managed export directory\n')
    const result = run('validate', { output: destination })
    assert.equal(result.ok, true, result.errors.join('\n'))
    assert.equal(fs.readdirSync(path.join(destination, 'journals')).length, 56)
    const zip = fs.readFileSync(path.join(destination, 'histscriptor-citation.zip'))
    assert.equal(zip.readUInt32LE(0), 0x04034b50)
    extractStoredZip(zip, destination)
    const installed = path.join(destination, 'histscriptor-citation')
    for (const name of ['catalog.json', 'source-conventions.json', 'venues.json', 'output-formats.json']) assert.ok(fs.existsSync(path.join(installed, 'references', 'rules', name)))
    const smoke = spawnSync(process.execPath, [path.join(installed, 'scripts', 'histscriptor.mjs'), 'list'], { cwd: installed, encoding: 'utf8' })
    assert.equal(smoke.status, 0, smoke.stderr)
    assert.equal(JSON.parse(smoke.stdout).total, 56)
    const converted = spawnSync(process.execPath, [path.join(installed, 'scripts', 'histscriptor.mjs'), 'convert'], {
      cwd: installed,
      input: JSON.stringify({ target: '历史研究', source: { sourceType: 'book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '12' } }),
      encoding: 'utf8',
    })
    assert.equal(converted.status, 0, converted.stderr)
    assert.equal(JSON.parse(converted.stdout).results[0].citation, '王明：《近代中国史》，北京：中华书局，2020年，第12页。')
  } finally {
    fs.rmSync(destination, { recursive: true, force: true })
  }
})

test('export-all refuses the filesystem root', () => {
  const child = spawnSync(process.execPath, [script, 'export-all'], {
    cwd: root,
    input: JSON.stringify({ output: path.parse(root).root }),
    encoding: 'utf8',
  })
  assert.notEqual(child.status, 0)
  assert.match(child.stderr, /根目录/u)
})

test('export-all refuses to clean a non-empty unmarked directory', () => {
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'histscriptor-unsafe-export-'))
  const userFile = path.join(destination, 'generic', 'user-file.txt')
  try {
    fs.mkdirSync(path.dirname(userFile), { recursive: true })
    fs.writeFileSync(userFile, 'keep me')
    const child = spawnSync(process.execPath, [script, 'export-all'], {
      cwd: root,
      input: JSON.stringify({ output: destination }),
      encoding: 'utf8',
    })
    assert.notEqual(child.status, 0)
    assert.match(child.stderr, /非空|标记/u)
    assert.equal(fs.readFileSync(userFile, 'utf8'), 'keep me')
  } finally {
    fs.rmSync(destination, { recursive: true, force: true })
  }
})
