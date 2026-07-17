// SPDX-License-Identifier: AGPL-3.0-only

import { pathToFileURL } from 'node:url'
import { MAX_BATCH_ITEMS, RECOMMENDED_BATCH_SIZE, normalizePageValue, normalizePayload, runCli } from './normalize-input.js'
import { validateSource } from './validate-fields.js'

const joinPeople = (values, language) => (values ?? []).join(language === 'en' ? ' and ' : '、')
const punctuationPage = (value, language) => {
  const normalized = normalizePageValue(value)
  if (!normalized) return ''
  const range = normalized.includes('–') || normalized.includes('、')
  return language === 'en' ? `${range ? 'pp.' : 'p.'} ${normalized}` : `第${normalized.replace(/–/gu, '—')}页`
}

function terminal(text, language) {
  if (!text) return text
  return /[.。]$/u.test(text) ? text : `${text}${language === 'en' ? '.' : '。'}`
}

function formatSource(source, locator) {
  const language = source.language === 'en' ? 'en' : 'zh'
  const page = punctuationPage(locator || source.locator, language)
  const authors = joinPeople(source.authors, language)
  const editors = joinPeople(source.editors, language)
  const compilers = joinPeople(source.compilers, language)
  const institutions = joinPeople(source.institutions, language)
  let citation = ''
  let markdown = ''
  const explanation = []

  if (source.sourceType === 'book') {
    if (language === 'en') {
      citation = `${authors}, ${source.title} (${source.place}: ${source.publisher}, ${source.year})${page ? `, ${page}` : ''}.`
      markdown = `${authors}, *${source.title}* (${source.place}: ${source.publisher}, ${source.year})${page ? `, ${page}` : ''}.`
    } else {
      const translators = source.translators?.length ? `，${source.translators.join('、')}译` : ''
      citation = `${authors}：《${source.title}》${translators}，${source.place}：${source.publisher}，${source.year}年${page ? `，${page}` : ''}。`
      markdown = citation
    }
    explanation.push('作者置于题名前；题名按独立著作处理。', '首次完整引注保留出版地、出版社和年份。')
  } else if (source.sourceType === 'journal_article') {
    if (language === 'en') {
      const volume = source.volume ? ` ${source.volume}` : ''
      const issue = source.issue ? `, no. ${source.issue}` : ''
      citation = `${authors}, “${source.title},” ${source.containerTitle}${volume}${issue} (${source.year})${page ? `: ${page.replace(/^p{1,2}[.]\s*/u, '')}` : ''}.`
      markdown = `${authors}, “${source.title},” *${source.containerTitle}*${volume}${issue} (${source.year})${page ? `: ${page.replace(/^p{1,2}[.]\s*/u, '')}` : ''}.`
    } else {
      citation = `${authors}：《${source.title}》，《${source.containerTitle}》${source.year}年${source.issue ? `第${source.issue}期` : ''}${page ? `，${page}` : ''}。`
      markdown = citation
    }
    explanation.push('文章题名与刊名分开著录。', '卷期和页码只在原始信息明确时加入。')
  } else if (source.sourceType === 'book_chapter') {
    if (language === 'en') {
      citation = `${authors}, “${source.title},” in ${editors ? `${editors}, ed${source.editors.length > 1 ? 's' : ''}., ` : ''}${source.containerTitle} (${source.place}: ${source.publisher}, ${source.year})${page ? `, ${page}` : ''}.`
      markdown = `${authors}, “${source.title},” in ${editors ? `${editors}, ed${source.editors.length > 1 ? 's' : ''}., ` : ''}*${source.containerTitle}* (${source.place}: ${source.publisher}, ${source.year})${page ? `, ${page}` : ''}.`
    } else {
      citation = `${authors}：《${source.title}》，${editors ? `${editors}编：` : ''}《${source.containerTitle}》，${source.place}：${source.publisher}，${source.year}年${page ? `，${page}` : ''}。`
      markdown = citation
    }
    explanation.push('析出章节题名与文集题名分别保留。', '文集出版项用于定位承载文献。')
  } else if (source.sourceType === 'thesis') {
    const degreeZh = source.degree === 'doctor' ? '博士学位论文' : source.degree === 'master' ? '硕士学位论文' : '学位论文'
    const degreeEn = source.degree === 'doctor' ? 'PhD dissertation' : source.degree === 'master' ? 'Master’s thesis' : 'thesis'
    citation = language === 'en' ? `${authors}, “${source.title},” ${degreeEn}, ${source.institution}, ${source.year}${page ? `, ${page}` : ''}.` : `${authors}：《${source.title}》，${degreeZh}，${source.institution}，${source.year}年${page ? `，${page}` : ''}。`
    markdown = citation
    explanation.push('学位论文使用授予机构而不是院系作为机构字段。', '学位层级仅在明确提供时写入。')
  } else if (source.sourceType === 'newspaper') {
    citation = language === 'en' ? `${authors}, “${source.title},” ${source.containerTitle}, ${source.date}${source.edition ? `, ${source.edition}` : ''}.` : `${authors}：《${source.title}》，《${source.containerTitle}》${source.date}${source.edition ? `，${source.edition}` : ''}。`
    markdown = citation
    explanation.push('报纸文章保留报纸名和具体日期。')
  } else if (source.sourceType === 'archival_record') {
    if (language === 'en') citation = terminal([source.fileTitle, source.documentDate, source.referenceCode, source.folio, source.repository].filter(Boolean).join(', '), 'en')
    else citation = terminal([source.fileTitle ? `《${source.fileTitle}》` : '', source.documentDate, `${source.repository}藏`, source.referenceCode, page].filter(Boolean).join('，'), 'zh')
    markdown = citation
    explanation.push('馆藏档案以档案馆和原始档号作为核心定位信息。')
  } else if (source.sourceType === 'published_document_collection') {
    citation = language === 'en' ? `${compilers}, ${source.title}${source.volume ? `, ${source.volume}` : ''} (${source.place ? `${source.place}: ` : ''}${source.publisher}, ${source.year})${page ? `, ${page}` : ''}.` : `${compilers}编：《${source.title}》${source.volume ?? ''}，${source.place ? `${source.place}：` : ''}${source.publisher}，${source.year}年${page ? `，${page}` : ''}。`
    markdown = language === 'en' ? `${compilers}, *${source.title}*${source.volume ? `, ${source.volume}` : ''} (${source.place ? `${source.place}: ` : ''}${source.publisher}, ${source.year})${page ? `, ${page}` : ''}.` : citation
    explanation.push('公开出版档案汇编按出版物处理，不加入馆藏层级。')
  } else if (source.sourceType === 'government_document_series') {
    if (language === 'en') {
      const detail = [source.publicationPeriod, source.subtitle, source.volume ? `Vol. ${source.volume}` : '', source.part ? `Part ${source.part}` : ''].filter(Boolean).join(', ')
      citation = `${institutions}, ${source.title}${detail ? `, ${detail}` : ''}${source.place || source.publisher ? ` (${source.place ? `${source.place}: ` : ''}${source.publisher ?? ''}, ${source.year})` : `, ${source.year}`}${page ? `, ${page}` : ''}.`
      markdown = `${institutions}, *${source.title}*${detail ? `, ${detail}` : ''}${source.place || source.publisher ? ` (${source.place ? `${source.place}: ` : ''}${source.publisher ?? ''}, ${source.year})` : `, ${source.year}`}${page ? `, ${page}` : ''}.`
    } else {
      citation = `${institutions}编：《${source.title}》${source.volume ?? ''}，${source.place ? `${source.place}：` : ''}${source.publisher ?? ''}，${source.year}年${page ? `，${page}` : ''}。`
      markdown = citation
    }
    explanation.push(/Foreign Relations of the United States|\bFRUS\b/iu.test(source.title) ? 'FRUS 按公开出版的美国政府外交文件集处理，不按 NARA 馆藏档案处理。' : '政府文件集按公开出版系列处理。')
  }
  return { citation, markdown, explanation }
}

export function formatOne(input) {
  const normalized = normalizePayload(input)
  if (!normalized.ok || Array.isArray(normalized.items)) return normalized
  const validationSource = {
    ...normalized.source,
    locator: input?.locator ?? normalized.source.locator,
  }
  const validation = validateSource(validationSource)
  const warnings = [...normalized.warnings, ...validation.warnings]
  if (validation.blockingMissingFields.length) {
    return { ...normalized, ok: false, citation: null, markdown: null, missingFields: validation.missingFields, blockingMissingFields: validation.blockingMissingFields, warnings, explanation: ['决定性字段缺失，未生成貌似完整的引注。'] }
  }
  const formatted = formatSource(normalized.source, input?.locator)
  return { ...normalized, ok: true, ...formatted, missingFields: validation.missingFields, blockingMissingFields: [], warnings }
}

export function formatPayload(payload) {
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
    const detailed = payload.explanation === 'detailed'
    const items = []
    const batches = []
    for (let offset = 0; offset < inputCount; offset += RECOMMENDED_BATCH_SIZE) {
      const batchIndex = Math.floor(offset / RECOMMENDED_BATCH_SIZE) + 1
      const batchInput = payload.items.slice(offset, offset + RECOMMENDED_BATCH_SIZE)
      const batchItems = batchInput.map((item, localIndex) => {
        const inputIndex = offset + localIndex + 1
        try {
          const naturalLanguageInput = typeof item === 'string' || (item && typeof item === 'object' && typeof item.input === 'string')
          const result = formatOne(typeof item === 'string' ? { input: item } : item)
          const output = { ...result, inputIndex, batchIndex }
          if (!detailed && !naturalLanguageInput) delete output.explanation
          return output
        } catch (error) {
          return {
            ok: false,
            sourceType: 'unknown',
            source: { sourceType: 'unknown' },
            citation: null,
            markdown: null,
            missingFields: [],
            blockingMissingFields: [],
            warnings: [],
            errors: [error instanceof Error ? error.message : '条目处理失败。'],
            inputIndex,
            batchIndex,
          }
        }
      })
      items.push(...batchItems)
      const hasMissing = (item) => (item.missingFields?.length ?? 0) > 0 || (item.blockingMissingFields?.length ?? 0) > 0
      batches.push({
        batchIndex,
        startInputIndex: offset + 1,
        endInputIndex: offset + batchInput.length,
        inputCount: batchInput.length,
        successCount: batchItems.filter((item) => item.ok && item.citation).length,
        missingFieldsCount: batchItems.filter(hasMissing).length,
        unknownCount: batchItems.filter((item) => item.sourceType === 'unknown').length,
        failureCount: batchItems.filter((item) => !item.ok).length,
      })
    }
    const hasMissing = (item) => (item.missingFields?.length ?? 0) > 0 || (item.blockingMissingFields?.length ?? 0) > 0
    const failureCount = items.filter((item) => !item.ok).length
    const warnings = []
    if (inputCount > RECOMMENDED_BATCH_SIZE) warnings.push(`已按原始顺序自动分为 ${batches.length} 批，每批最多 ${RECOMMENDED_BATCH_SIZE} 条。`)
    if (detailed && inputCount > RECOMMENDED_BATCH_SIZE) warnings.push('详细解释可能产生较长输出；建议缩小批次以便人工核对。')
    return {
      ok: failureCount === 0,
      completed: true,
      partialSuccess: failureCount > 0 && items.some((item) => item.ok && item.citation),
      items,
      batches,
      summary: {
        inputCount,
        processedCount: items.length,
        successCount: items.filter((item) => item.ok && item.citation).length,
        missingFieldsCount: items.filter(hasMissing).length,
        unknownCount: items.filter((item) => item.sourceType === 'unknown').length,
        failureCount,
      },
      errors: [],
      warnings,
    }
  }
  return formatOne(payload)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runCli(formatPayload)
