// SPDX-License-Identifier: AGPL-3.0-only

import { pathToFileURL } from 'node:url'
import { normalizePayload, runCli } from './normalize-input.js'

const required = {
  book: ['authors', 'title', 'place', 'publisher', 'year'],
  journal_article: ['authors', 'title', 'containerTitle', 'year'],
  book_chapter: ['authors', 'title', 'containerTitle', 'place', 'publisher', 'year'],
  thesis: ['authors', 'title', 'institution', 'year'],
  newspaper: ['authors', 'title', 'containerTitle', 'date'],
  archival_record: ['repository', 'referenceCode'],
  published_document_collection: ['compilers', 'title', 'publisher', 'year'],
  government_document_series: ['institutions', 'title', 'year'],
  unknown: ['sourceType'],
}

const recommended = {
  book: ['locator'], journal_article: ['issue', 'locator'], book_chapter: ['editors', 'locator'], thesis: ['degree', 'locator'],
  newspaper: ['edition'], archival_record: ['fileTitle', 'documentDate'], published_document_collection: ['place', 'volume', 'locator'],
  government_document_series: ['place', 'publisher', 'volume', 'locator'], unknown: [],
}

const present = (value) => Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== ''

export function validateSource(source) {
  const sourceType = source?.sourceType ?? 'unknown'
  const blockingMissingFields = sourceType === 'unknown'
    ? ['sourceType']
    : (required[sourceType] ?? ['sourceType']).filter((field) => !present(source?.[field]))
  const missingFields = (recommended[sourceType] ?? []).filter((field) => !present(source?.[field]))
  const warnings = []
  const archivalFields = ['repository', 'collection', 'series', 'referenceCode', 'fileTitle', 'documentDate', 'folio']
  if (sourceType !== 'archival_record') {
    const mixed = archivalFields.filter((field) => present(source?.[field]))
    if (mixed.length) warnings.push(`当前类型不使用馆藏定位字段：${mixed.join('、')}。`)
  }
  if (sourceType === 'government_document_series' && /Foreign Relations of the United States|\bFRUS\b/iu.test(String(source?.title ?? ''))) {
    const forbidden = ['repository', 'collection', 'series', 'referenceCode', 'recordGroup', 'box', 'folder', 'folio'].filter((field) => present(source?.[field]))
    if (forbidden.length) warnings.push(`FRUS 不应包含馆藏字段：${forbidden.join('、')}。`)
  }
  if (!present(source?.language)) warnings.push('文献语种待确认。')
  return { ok: blockingMissingFields.length === 0, sourceType, source, missingFields, blockingMissingFields, warnings }
}

export function validatePayload(payload) {
  const normalized = normalizePayload(payload)
  if (Array.isArray(normalized.items)) {
    const items = normalized.items.map((item) => item.ok ? { ...item, ...validateSource(item.source), warnings: [...item.warnings, ...validateSource(item.source).warnings] } : item)
    const batches = normalized.batches.map((batch) => {
      const batchItems = items.filter((item) => item.batchIndex === batch.batchIndex)
      const hasMissing = (item) => (item.missingFields?.length ?? 0) > 0 || (item.blockingMissingFields?.length ?? 0) > 0
      return {
        ...batch,
        successCount: batchItems.filter((item) => item.ok).length,
        missingFieldsCount: batchItems.filter(hasMissing).length,
        unknownCount: batchItems.filter((item) => item.sourceType === 'unknown').length,
        failureCount: batchItems.filter((item) => !item.ok).length,
      }
    })
    const hasMissing = (item) => (item.missingFields?.length ?? 0) > 0 || (item.blockingMissingFields?.length ?? 0) > 0
    return {
      ...normalized,
      ok: items.every((item) => item.ok),
      items,
      batches,
      summary: {
        inputCount: items.length,
        processedCount: items.length,
        successCount: items.filter((item) => item.ok).length,
        missingFieldsCount: items.filter(hasMissing).length,
        unknownCount: items.filter((item) => item.sourceType === 'unknown').length,
        failureCount: items.filter((item) => !item.ok).length,
      },
    }
  }
  if (!normalized.ok) return normalized
  const validation = validateSource(normalized.source)
  return { ...normalized, ...validation, warnings: [...normalized.warnings, ...validation.warnings] }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runCli(validatePayload)
