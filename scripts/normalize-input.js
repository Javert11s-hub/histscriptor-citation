// SPDX-License-Identifier: AGPL-3.0-only

import { pathToFileURL } from 'node:url'

export const MAX_INPUT_BYTES = 2 * 1024 * 1024
export const RECOMMENDED_BATCH_SIZE = 50
export const MAX_BATCH_ITEMS = 500
export const SOURCE_TYPES = new Set(['book', 'journal_article', 'book_chapter', 'thesis', 'newspaper', 'archival_record', 'published_document_collection', 'government_document_series', 'unknown'])
export const LANGUAGES = new Set(['zh', 'en', 'other'])

const KNOWN_FIELDS = new Set([
  'sourceType', 'language', 'authors', 'editors', 'translators', 'compilers', 'institutions', 'title', 'subtitle',
  'containerTitle', 'institution', 'place', 'publisher', 'year', 'volume', 'issue', 'pages', 'locator', 'doi', 'url', 'degree',
  'date', 'edition', 'repository', 'collection', 'series', 'referenceCode', 'fileTitle', 'documentDate', 'folio',
  'publicationPeriod', 'part', 'originalInput', 'extraFields',
])

const arrayFields = new Set(['authors', 'editors', 'translators', 'compilers', 'institutions'])

export function normalizeText(value) {
  return String(value ?? '')
    .replace(/\r\n?/gu, '\n')
    .replace(/\u00a0/gu, ' ')
    .replace(/[ \t]+/gu, ' ')
    .replace(/\s*([,，;；:：])\s*/gu, '$1')
    .trim()
}

export function normalizePageValue(value) {
  return String(value ?? '').normalize('NFKC').trim()
    .replace(/^\s*(?:p{1,2}[.]?|第)\s*/iu, '')
    .replace(/\s*(?:页|頁)\s*$/u, '')
    .replace(/\s*(?:-|－|–|—|至)\s*/gu, '–')
    .replace(/\s*[,，、]\s*/gu, '、')
}

function stripMarkdownLinks(value) {
  return value.replace(/\[([^\]]+)\]\([^\s)]+\)/gu, '$1')
}

function stripRecordNumber(value) {
  return value.replace(/^\s*(?:\[\d+\]|[①②③④⑤⑥⑦⑧⑨⑩]|\(?\d+\)?[.)、）])\s*/u, '')
}

function people(value) {
  return String(value ?? '').split(/\s*(?:、|；|;|\band\b|&)\s*/iu).map((item) => item.replace(/^[,，.。\s]+|[,，.。\s]+$/gu, '').trim()).filter(Boolean)
}

function explicitType(value) {
  const type = String(value ?? '').trim()
  return SOURCE_TYPES.has(type) ? type : undefined
}

function detectType(text) {
  if (/Foreign Relations of the United States|\bFRUS\b/iu.test(text)) return ['government_document_series', 'high']
  if (/(?:政府|department|ministry|committee).{0,20}(?:report|文件集|公报|报告)/iu.test(text)) return ['government_document_series', 'medium']
  if (/(?:档案资料汇编|史料汇编|文献汇编|document collection)/iu.test(text) && /(?:出版社|press|\b19\d{2}\b|\b20\d{2}\b)/iu.test(text)) return ['published_document_collection', 'high']
  if (/(?:档案馆|archives?|repository)/iu.test(text) && /(?:档号|全宗|reference|folio|\bf[.]?\s*\d+)/iu.test(text)) return ['archival_record', 'high']
  if (/\[D\]|硕士学位论文|博士学位论文|\b(?:MA|MSc|PhD)\s+(?:thesis|dissertation)\b|\b(?:thesis|dissertation)\b/iu.test(text)) return ['thesis', 'high']
  if (/\[A\]|(?:载|收录于|\bin\b).{0,60}(?:编|ed[.]?|eds[.]?)/iu.test(text)) return ['book_chapter', 'medium']
  if (/\[N\]|(?:日报|晚报|时报|新聞|newspaper).{0,30}(?:\d{4}年\d{1,2}月\d{1,2}日|\d{1,2}\s+[A-Za-z]+\s+\d{4})/iu.test(text)) return ['newspaper', 'high']
  if (/\[J\]|\bjournal\b|\bvol[.]?\s*\d+|\d{4}\s*年第?\d+期/iu.test(text)) return ['journal_article', 'medium']
  if (/\[M\]|(?:出版社|press).{0,25}(?:19|20)\d{2}/iu.test(text)) return ['book', 'medium']
  return ['unknown', 'low']
}

function detectLanguage(text) {
  const han = (text.match(/\p{Script=Han}/gu) ?? []).length
  const latin = (text.match(/[A-Za-z]/gu) ?? []).length
  if (han >= 4 && han > latin / 2) return ['zh', 'script-evidence']
  if (latin >= 12 && latin > han * 2) return ['en', 'script-evidence']
  return [undefined, undefined]
}

function parseFrus(text) {
  const segments = text.split(/\s*,\s*/u)
  const source = { sourceType: 'government_document_series', language: 'en', institutions: ['U.S. Department of State'], title: 'Foreign Relations of the United States' }
  const period = text.match(/\b((?:18|19|20)\d{2}\s*[-–—]\s*(?:18|19|20)\d{2})\b/u)?.[1]
  const volume = text.match(/\bVolume\s+([^,.(]+)/iu)?.[1]?.trim()
  const part = text.match(/\bPart\s+([^,.(]+)/iu)?.[1]?.trim()
  const publication = text.match(/([^,()]+):\s*([^,()]+),\s*((?:18|19|20)\d{2})[.)]?\s*$/u)
  if (period) source.publicationPeriod = period
  if (volume) source.volume = volume
  if (part) source.part = part
  if (publication) { source.place = publication[1].trim(); source.publisher = publication[2].trim(); source.year = publication[3] }
  if (/Washington\s*,\s*D[.]C[.]/iu.test(text) && source.place === 'D.C.') source.place = 'Washington, D.C.'
  const titleIndex = segments.findIndex((item) => /Foreign Relations of the United States/iu.test(item))
  if (titleIndex >= 0) {
    const possibleSubtitle = segments.slice(titleIndex + 1).find((item) => !/^(?:18|19|20)\d{2}\s*[-–—]|^(?:Volume|Part)\b|:\s*/iu.test(item))
    if (possibleSubtitle) source.subtitle = possibleSubtitle.trim()
  }
  return source
}

function parseChinese(text, sourceType) {
  const source = { sourceType, language: 'zh' }
  const doi = text.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/iu)?.[0]?.replace(/[.。]+$/u, '')
  const pageMatch = text.match(/第\s*(\d+(?:\s*[-–—至]\s*\d+)?(?:\s*[、,，]\s*\d+(?:\s*[-–—至]\s*\d+)?)*)\s*页/u)
    ?? text.match(/[:：]\s*(\d+(?:\s*[-–—至]\s*\d+)?(?:\s*[、,，]\s*\d+(?:\s*[-–—至]\s*\d+)?)*)\s*(?:[.。]|$)/u)
  const pages = pageMatch?.[1]
  const year = text.match(/(?:^|\D)((?:18|19|20)\d{2})(?:年|\D|$)/u)?.[1]
  if (doi) source.doi = doi
  if (pages) source.pages = normalizePageValue(pages)
  if (year) source.year = year

  if (sourceType === 'journal_article') {
    const match = text.match(/^([^：:.。]+)[：:.。]\s*[《“"]?([^《》“”".。]+)[》”"]?\s*(?:\[J\])?[.。，,]?\s*[《]?([^《》,，.。]+)[》]?[，,]?\s*((?:18|19|20)\d{2})(?:年)?(?:[,，]?\s*(?:第|\()?\s*(\d+)\s*(?:期|\)))?/u)
    if (match) { source.authors = people(match[1]); source.title = match[2].trim(); source.containerTitle = match[3].trim(); source.year = match[4]; if (match[5]) source.issue = match[5] }
  } else if (sourceType === 'thesis') {
    const match = text.match(/^([^：:.。]+)[：:.。]\s*《([^》]+)》[，,]\s*(?:(?:硕士|博士)学位论文|\[D\])[，,]\s*([^，,.。]+(?:大学|学院|研究院))[，,]\s*((?:18|19|20)\d{2})/u)
      ?? text.match(/^([^：:.。]+)[：:.。]\s*《?(.+?)》?(?:\[D\])[.。，,]\s*([^，,.。]+(?:大学|学院|研究院))(?:[，,].*?)?((?:18|19|20)\d{2})/u)
    if (match) { source.authors = people(match[1]); source.title = match[2].trim(); source.institution = match[3].trim(); source.year = match[4] }
    if (/博士/u.test(text)) source.degree = 'doctor'
    if (/硕士/u.test(text)) source.degree = 'master'
  } else if (sourceType === 'book') {
    const match = text.match(/^([^：:.。]+)[：:]\s*《([^》]+)》.*?[，,]\s*([^：:,，]+)[：:]\s*([^，,.。]+)[，,]\s*((?:18|19|20)\d{2})年?/u)
    if (match) { source.authors = people(match[1]); source.title = match[2].trim(); source.place = match[3].trim(); source.publisher = match[4].trim(); source.year = match[5] }
  }
  return source
}

function parseEnglish(text, sourceType) {
  const source = { sourceType, language: 'en' }
  const year = [...text.matchAll(/\b((?:18|19|20)\d{2})\b/gu)].at(-1)?.[1]
  const pages = text.match(/\bp{1,2}[.]?\s*(\d+(?:\s*[-–—]\s*\d+)?)/iu)?.[1]
  if (year) source.year = year
  if (pages) source.pages = normalizePageValue(pages)
  if (sourceType === 'book') {
    const match = text.match(/^([^,]+),\s*(?:[*_])?([^,]+?)(?:[*_])?,\s*([^:]+):\s*([^,]+),\s*((?:18|19|20)\d{2})/u)
    if (match) { source.authors = people(match[1]); source.title = match[2].trim(); source.place = match[3].trim(); source.publisher = match[4].trim(); source.year = match[5] }
  } else if (sourceType === 'journal_article') {
    const match = text.match(/^([^,]+),\s*[“"]([^”"]+?)[,，]?[”"]\s*,?\s*(?:[*_])?([^,]+)(?:[*_])?(?:,\s*(?:vol[.]?\s*)?(\d+))?(?:,\s*(?:no[.]?\s*)?(\d+))?.*?\b((?:18|19|20)\d{2})\b/iu)
    if (match) { source.authors = people(match[1]); source.title = match[2].trim(); source.containerTitle = match[3].trim(); if (match[4]) source.volume = match[4]; if (match[5]) source.issue = match[5]; source.year = match[6] }
  }
  return source
}

function normalizeStructured(input) {
  const raw = input.source && typeof input.source === 'object' && !Array.isArray(input.source) ? input.source : input
  const source = {}
  const extraFields = {}
  const warnings = []
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'source') continue
    if (!KNOWN_FIELDS.has(key)) { extraFields[key] = value; continue }
    if (arrayFields.has(key)) source[key] = Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : people(value)
    else if (typeof value === 'string') source[key] = key === 'pages' || key === 'locator' ? normalizePageValue(value) : value.replace(/\r\n?/gu, '\n').trim()
    else if (value != null) source[key] = value
  }
  if (!explicitType(source.sourceType)) { if (source.sourceType) warnings.push(`未知文献类型：${source.sourceType}`); source.sourceType = 'unknown' }
  if (source.language && !LANGUAGES.has(source.language)) { warnings.push(`未知语言标记：${source.language}`); delete source.language }
  if (Object.keys(extraFields).length) { source.extraFields = { ...(source.extraFields ?? {}), ...extraFields }; warnings.push(`保留 ${Object.keys(extraFields).length} 个未知字段于 extraFields。`) }
  if (/Foreign Relations of the United States|\bFRUS\b/iu.test(String(source.title ?? ''))) {
    source.sourceType = 'government_document_series'
    for (const key of ['repository', 'collection', 'series', 'referenceCode', 'folio']) delete source[key]
  }
  return { source, warnings, confidence: explicitType(source.sourceType) ? 'high' : 'low', fieldSources: Object.fromEntries(Object.keys(source).filter((key) => key !== 'extraFields').map((key) => [key, 'provided'])) }
}

export function normalizeOne(input) {
  if (input && typeof input === 'object' && !Array.isArray(input) && (input.source || !('input' in input))) {
    const structuredInput = input.source && typeof input.source === 'object' && !Array.isArray(input.source)
      ? {
          ...input.source,
          sourceType: input.source.sourceType ?? input.sourceType,
          locator: input.source.locator ?? input.locator,
        }
      : input
    const structured = normalizeStructured(structuredInput)
    return { ok: true, sourceType: structured.source.sourceType, source: structured.source, originalInput: input.originalInput ?? input.source?.originalInput ?? null, warnings: structured.warnings, confidence: structured.confidence, fieldSources: structured.fieldSources }
  }
  const originalInput = typeof input === 'string' ? input : input?.input
  if (typeof originalInput !== 'string') return { ok: false, sourceType: 'unknown', source: { sourceType: 'unknown' }, originalInput: null, warnings: [], errors: ['需要 input 字符串或 source 对象。'], confidence: 'low', fieldSources: {} }
  const text = normalizeText(stripRecordNumber(stripMarkdownLinks(originalInput)))
  const [sourceType, confidence] = detectType(text)
  const [language, languageEvidence] = detectLanguage(text)
  let source = /Foreign Relations of the United States|\bFRUS\b/iu.test(text) ? parseFrus(text) : language === 'zh' ? parseChinese(text, sourceType) : parseEnglish(text, sourceType)
  source = { ...source, sourceType }
  if (language && !source.language) source.language = language
  const warnings = []
  if (sourceType === 'unknown') warnings.push('无法可靠判断文献类型，请人工确认。')
  if (!source.language) warnings.push('无法可靠判断文献语种，请人工确认。')
  const fieldSources = Object.fromEntries(Object.keys(source).map((key) => [key, key === 'language' ? languageEvidence : 'parsed']))
  return { ok: true, sourceType, source, originalInput, normalizedInput: text, warnings, confidence, fieldSources }
}

export function normalizePayload(payload) {
  if (Array.isArray(payload?.items)) {
    const inputCount = payload.items.length
    if (inputCount > MAX_BATCH_ITEMS) {
      return {
        ok: false,
        completed: false,
        items: [],
        batches: [],
        summary: { inputCount, processedCount: 0, successCount: 0, missingFieldsCount: 0, unknownCount: 0, failureCount: inputCount },
        errors: [`批量输入上限为 ${MAX_BATCH_ITEMS} 条；当前为 ${inputCount} 条，未处理任何条目。`],
      }
    }
    const items = []
    const batches = []
    for (let offset = 0; offset < inputCount; offset += RECOMMENDED_BATCH_SIZE) {
      const batchIndex = Math.floor(offset / RECOMMENDED_BATCH_SIZE) + 1
      const batchInput = payload.items.slice(offset, offset + RECOMMENDED_BATCH_SIZE)
      const batchItems = batchInput.map((item, localIndex) => {
        const inputIndex = offset + localIndex + 1
        try {
          return { ...normalizeOne(item), inputIndex, batchIndex }
        } catch (error) {
          return {
            ok: false,
            sourceType: 'unknown',
            source: { sourceType: 'unknown' },
            originalInput: typeof item === 'string' ? item : null,
            warnings: [],
            errors: [error instanceof Error ? error.message : '条目处理失败。'],
            confidence: 'low',
            fieldSources: {},
            inputIndex,
            batchIndex,
          }
        }
      })
      items.push(...batchItems)
      batches.push({
        batchIndex,
        startInputIndex: offset + 1,
        endInputIndex: offset + batchInput.length,
        inputCount: batchInput.length,
        successCount: batchItems.filter((item) => item.ok).length,
        missingFieldsCount: 0,
        unknownCount: batchItems.filter((item) => item.sourceType === 'unknown').length,
        failureCount: batchItems.filter((item) => !item.ok).length,
      })
    }
    const failureCount = items.filter((item) => !item.ok).length
    return {
      ok: failureCount === 0,
      completed: true,
      items,
      batches,
      summary: {
        inputCount,
        processedCount: items.length,
        successCount: items.filter((item) => item.ok).length,
        missingFieldsCount: 0,
        unknownCount: items.filter((item) => item.sourceType === 'unknown').length,
        failureCount,
      },
      errors: [],
      warnings: inputCount > RECOMMENDED_BATCH_SIZE ? [`已按原始顺序自动分为 ${batches.length} 批，每批最多 ${RECOMMENDED_BATCH_SIZE} 条。`] : [],
    }
  }
  return normalizeOne(payload)
}

export async function readJsonStdin() {
  process.stdin.setEncoding('utf8')
  let text = ''
  for await (const chunk of process.stdin) {
    text += chunk
    if (Buffer.byteLength(text, 'utf8') > MAX_INPUT_BYTES) throw new Error(`输入超过 ${MAX_INPUT_BYTES} 字节。`)
  }
  if (!text.trim()) throw new Error('stdin 中没有 JSON 输入。')
  try { return JSON.parse(text) } catch { throw new Error('输入不是有效 JSON。') }
}

export async function runCli(handler) {
  if (process.argv.length > 2) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: '不接受文件路径或其他命令行参数；请通过 stdin 提供 JSON。' }, null, 2)}\n`)
    process.exitCode = 2
    return
  }
  try {
    const result = await handler(await readJsonStdin())
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result?.ok === false) process.exitCode = 1
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : '处理失败。' }, null, 2)}\n`)
    process.exitCode = 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runCli(normalizePayload)
