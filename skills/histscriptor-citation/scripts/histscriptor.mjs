#!/usr/bin/env node
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const skillRoot = path.resolve(scriptDir, '..')
const ruleRoots = [path.join(skillRoot, 'references', 'rules'), path.resolve(skillRoot, '..', '..', 'rules')]
const ruleFiles = ['catalog.json', 'source-conventions.json', 'venues.json', 'output-formats.json']
const engineContractVersion = 1
const detailAliases = { low: 'compact', standard: 'standard', performance: 'debug' }
const outputDetails = new Set(['compact', 'standard', 'debug'])
const exportMarkerName = '.histscriptor-export'
const exportMarkerContent = 'HistScriptor Citation managed export directory\n'

const sourceSchemas = {
  book: { required: ['authors', 'title', 'publisher', 'year'], optional: ['language', 'place', 'volume', 'edition', 'translators', 'locator', 'doi', 'isbn'] },
  journal_article: { required: ['authors', 'title', 'containerTitle', 'year'], optional: ['language', 'volume', 'issue', 'locator', 'sourcePageRange', 'doi'] },
  book_chapter: { required: ['authors', 'title', 'containerTitle', 'publisher', 'year'], optional: ['language', 'editors', 'place', 'locator', 'sourcePageRange', 'doi', 'isbn'] },
  thesis: { required: ['authors', 'title', 'institution', 'year'], optional: ['language', 'degree', 'degreePlace', 'locator'] },
  archival_record: { required: ['repository', 'referenceCode'], optional: ['collection', 'fileTitle', 'documentDate', 'folio', 'locator'] },
  classical_text: { required: ['title'], optional: ['authors', 'volume', 'section', 'edition', 'publisher', 'year', 'locator'] },
  local_gazetteer: { required: ['title'], optional: ['authors', 'reignTitle', 'volume', 'section', 'edition', 'locator'] },
  published_document_collection: { required: ['title', 'publisher', 'year'], optional: ['language', 'compilers', 'place', 'volume', 'locator', 'isbn'] },
  government_document_series: { required: ['title', 'year'], optional: ['language', 'institutions', 'place', 'publisher', 'volume', 'locator', 'permanentIdentifier'] },
  parliamentary_debate: { required: ['title'], optional: ['speaker', 'debateTitle', 'chamber', 'series', 'volume', 'date', 'locatorType', 'locator'] },
  parliamentary_document: { required: ['title'], optional: ['institution', 'committee', 'session', 'documentNumber', 'date', 'locator'] },
  un_document: { required: ['documentSymbol'], optional: ['organization', 'organ', 'title', 'parallelSymbols', 'date', 'locatorType', 'locator'] },
  treaty_series_entry: { required: ['title', 'series', 'volume', 'locator'], optional: ['date', 'permanentIdentifier'] },
  international_judicial: { required: ['title', 'reportSeries', 'year', 'locator'], optional: ['decisionType', 'paragraph', 'permanentIdentifier'] },
  newspaper: { required: ['title', 'containerTitle', 'date'], optional: ['authors', 'language', 'edition', 'locator'] },
  early_printed_book: { required: ['title', 'imprint', 'year'], optional: ['authors', 'signature', 'locator'] },
}

async function findRuleRoot() {
  for (const root of ruleRoots) {
    const presentFiles = (await Promise.all(ruleFiles.map(async (name) => await fs.stat(path.join(root, name)).then(() => name, () => null)))).filter(Boolean)
    if (!presentFiles.length) continue
    const missing = ruleFiles.filter((name) => !presentFiles.includes(name))
    if (missing.length) throw new Error(`规则目录不完整：缺少 ${missing.join('、')}。请重新安装完整的 HistScriptor Citation Skill。`)
    return root
  }
  throw new Error('找不到规则文件。请重新安装完整的 HistScriptor Citation Skill。')
}

async function loadData() {
  const root = await findRuleRoot()
  const read = async (name) => JSON.parse(await fs.readFile(path.join(root, name), 'utf8'))
  return { root, catalog: await read('catalog.json'), conventions: await read('source-conventions.json'), venues: await read('venues.json'), outputFormats: await read('output-formats.json') }
}

async function readInput(required = false) {
  if (process.stdin.isTTY) {
    if (required) throw new Error('此命令需要从 stdin 传入 JSON。')
    return {}
  }
  let text = ''
  for await (const chunk of process.stdin) text += chunk
  if (!text.trim()) {
    if (required) throw new Error('此命令需要从 stdin 传入 JSON。')
    return {}
  }
  return JSON.parse(text)
}

const cleanName = (value = '') => String(value).trim().replace(/[《》]/gu, '').toLowerCase()
const detailOf = (input) => {
  const requested = input?.outputDetail ?? detailAliases[input?.mode]
  return outputDetails.has(requested) ? requested : 'standard'
}
const journalFileName = (journal, index) => `${String(index + 1).padStart(2, '0')}-${journal.name.replace(/[《》]/gu, '')}.md`
const present = (value) => Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== ''

function findJournal(catalog, target) {
  const key = cleanName(target)
  return catalog.journals.find((journal) => [journal.id, journal.name, ...journal.aliases].some((value) => cleanName(value) === key))
}

function findVenue(venues, target) {
  const key = cleanName(target)
  return venues.venues.find((venue) => cleanName(venue.id) === key || cleanName(venue.name) === key)
}

function findOutputFormat(outputFormats, target) {
  const key = cleanName(target)
  return outputFormats.formats.find((format) => [format.id, format.name, ...format.aliases].some((value) => cleanName(value) === key))
}

function compactJournal(journal, detail) {
  const base = {
    id: journal.id, name: journal.name, support: journal.support, conversionReady: journal.conversionReady,
    noteSystem: journal.noteSystem, citation: journal.citation,
    unresolved: journal.guideline.pending,
  }
  if (detail !== 'compact') Object.assign(base, {
    explanatoryNotes: journal.explanatoryNotes,
    coveredSources: journal.coveredSources,
    conventions: journal.conventions,
    aiPolicy: journal.aiPolicy,
    exact: journal.exact ? { summary: journal.exact.summary, differences: journal.exact.differences } : undefined,
  })
  if (detail === 'debug') Object.assign(base, {
    guideline: journal.guideline,
    examples: journal.exact?.examples,
    family: journal.family,
    conclusion: journal.conclusion,
  })
  return base
}

function unsupported(target) {
  return {
    ok: false,
    found: false,
    target,
    message: '当前目录没有这份期刊的已核验规则，但仍可协助。',
    requestFiles: ['官方规范或投稿模板', '编辑部邮件或修改说明', '2—3篇近期正式刊文'],
    next: '使用 temporary-style 建立仅适用于当前任务的临时规则，并区分官方规定、刊文惯例、HistScriptor通用处理和待确认事项。',
  }
}

function locatorZh(value) {
  if (!present(value)) return ''
  const text = String(value).trim()
  if (/^(第|卷|叶|页|档号|sig\.|fol\.)/iu.test(text)) return text
  return `第${text.replace(/[–-]/gu, '—')}页`
}

function locatorEn(value) {
  if (!present(value)) return ''
  const text = String(value).trim()
  if (/^(p{1,2}\.|fols?\.|ff?\.|sig\.)/iu.test(text)) return text
  return `${/[–,—-]/u.test(text) ? 'pp.' : 'p.'} ${text.replace(/-/gu, '–')}`
}

const people = (value, language = 'zh') => Array.isArray(value) ? value.join(language === 'en' ? ' and ' : '、') : String(value ?? '')
const plain = (markdown) => markdown.replace(/\*([^*]+)\*/gu, '$1')
const end = (text, language = 'zh') => /[。.]$/u.test(text) ? text : `${text}${language === 'en' ? '.' : '。'}`

const usableEvidence = new Set(['provided', 'verified'])
const knownEvidence = new Set(['provided', 'verified', 'inferred', 'missing', 'conflicting'])

function applyFieldEvidence(source) {
  const cleaned = { ...source }
  const withheld = []
  const evidence = source.fieldEvidence ?? {}
  for (const [field, record] of Object.entries(evidence)) {
    const status = knownEvidence.has(record?.status) ? record.status : 'conflicting'
    const verified = status !== 'verified' || (record?.confidence === 'high' && present(record?.source) && present(record?.sourceType))
    const sameEdition = !present(record?.editionIdentity) || !present(source.usedCopy?.editionIdentity) || record.editionIdentity === source.usedCopy.editionIdentity
    const samePublication = !present(record?.publicationIdentity) || !present(source.usedCopy?.publicationIdentity) || record.publicationIdentity === source.usedCopy.publicationIdentity
    if (usableEvidence.has(status) && verified && sameEdition && samePublication) continue
    const reason = !knownEvidence.has(record?.status)
      ? '未知证据状态'
      : status === 'verified' && !verified
        ? '核验来源或置信度不足'
        : !sameEdition || !samePublication
          ? '证据不适用于用户实际使用版本'
          : '字段仍需确认'
    delete cleaned[field]
    withheld.push({ field, status: !sameEdition || !samePublication ? 'conflicting' : status, reason })
  }
  delete cleaned.fieldEvidence
  delete cleaned.usedCopy
  return {
    source: cleaned,
    evidenceSummary: {
      reported: Object.keys(evidence).length > 0 || Boolean(source.usedCopy),
      defaultStatus: 'provided',
      accepted: Object.keys(evidence).filter((field) => !withheld.some((item) => item.field === field)),
      withheld,
    },
  }
}

const evidenceWarnings = (summary) => summary.withheld.map(({ field, reason }) => `${field}：${reason}，未写入结果。`)

function validateSource(source, journalId) {
  const type = source.sourceType ?? source.type
  const language = source.language === 'en' ? 'en' : 'zh'
  const required = [...(sourceSchemas[type]?.required ?? ['sourceType'])]
  if (language === 'en' && ['book', 'book_chapter'].includes(type)) required.push('place')
  if (['historical-research', 'world-history'].includes(journalId) && type === 'book') required.push('place')
  const missing = [...new Set(required)].filter((field) => !present(source[field]))
  const warnings = []
  if (type === 'archival_record' && (!present(source.fileTitle) || !present(source.documentDate))) warnings.push('文件题名或形成日期未提供；只保留现有档案定位信息。')
  if (type === 'classical_text' && !present(source.edition) && !present(source.publisher)) warnings.push('实际使用版本未说明，请作者核对。')
  if (type === 'parliamentary_debate' && present(source.locator) && !present(source.locatorType)) warnings.push('议会记录定位符类型未确认；请核对是页码、栏码、段落还是其他原生定位。')
  if (type === 'un_document' && /-/u.test(source.documentSymbol) && !Array.isArray(source.parallelSymbols)) warnings.push('文件符号可能包含并行提交结构；请核对是否需要同时保留多个符号。')
  if (!sourceSchemas[type]) warnings.push('暂不支持准确格式化该文献类型。')
  return { type, language, missing, warnings }
}

function formatSource(source, journalId, stage) {
  const { type, language, missing, warnings } = validateSource(source, journalId)
  if (missing.length) return { ok: false, original: source.originalText ?? null, missing, warnings: [...warnings, '决定性信息缺失，未生成貌似完整的引注。'] }
  const authors = people(source.authors, language)
  const page = language === 'en' ? locatorEn(source.locator ?? source.pages) : locatorZh(source.locator ?? source.pages)
  const subsequent = stage === 'subsequent'
  let markdown = ''

  if (type === 'book' && language === 'en') {
    const publication = journalId === 'modern-history-research'
      ? ` (${source.place}: ${source.publisher}, ${source.year})`
      : `, ${source.place}: ${source.publisher}, ${source.year}`
    markdown = `${authors}, *${source.title}*${source.volume ? `, ${source.volume}` : ''}${subsequent ? '' : publication}${page ? `, ${page}` : ''}.`
  } else if (type === 'book') {
    const responsibility = source.translators?.length ? `${authors}著，${people(source.translators)}译` : authors
    const volume = source.volume ?? ''
    const publication = journalId === 'modern-history-research'
      ? `${source.place && source.overseas ? `${source.place}，` : ''}${source.publisher}${source.year}年版`
      : `${source.place}：${source.publisher}，${source.year}年`
    markdown = `${responsibility}：《${source.title}》${volume}${subsequent ? '' : `，${publication}`}${page ? `，${page}` : ''}。`
  } else if (type === 'journal_article' && language === 'en') {
    markdown = subsequent
      ? `${authors}, “${source.title}”${page ? `, ${page}` : ''}.`
      : `${authors}, “${source.title},” *${source.containerTitle}*${source.volume ? `, Vol. ${source.volume}` : ''}${source.issue ? `, No. ${source.issue}` : ''}${source.year ? ` (${source.year})` : ''}${page ? `, ${page}` : ''}.`
  } else if (type === 'journal_article') {
    markdown = subsequent
      ? `${authors}：《${source.title}》${page ? `，${page}` : ''}。`
      : `${authors}：《${source.title}》，《${source.containerTitle}》${source.year ? `${source.year}年` : ''}${source.volume ? `第${source.volume}卷` : ''}${source.issue ? `第${source.issue}期` : ''}${page ? `，${page}` : ''}。`
  } else if (type === 'book_chapter' && language === 'en') {
    const editors = people(source.editors, 'en')
    markdown = `${authors}, “${source.title},” in ${editors ? `${editors}, ed${source.editors.length > 1 ? 's' : ''}., ` : ''}*${source.containerTitle}*${subsequent ? '' : ` (${source.place}: ${source.publisher}, ${source.year})`}${page ? `, ${page}` : ''}.`
  } else if (type === 'book_chapter') {
    markdown = `${authors}：《${source.title}》，${source.editors?.length ? `${people(source.editors)}编：` : ''}《${source.containerTitle}》${subsequent ? '' : `，${source.place ? `${source.place}：` : ''}${source.publisher}，${source.year}年`}${page ? `，${page}` : ''}。`
  } else if (type === 'thesis') {
    markdown = subsequent
      ? language === 'en' ? `${authors}, “${source.title}”${page ? `, ${page}` : ''}.` : `${authors}：《${source.title}》${page ? `，${page}` : ''}。`
      : language === 'en'
        ? `${authors}, “${source.title},” ${source.degree ?? 'thesis'}, ${source.institution}, ${source.year}${page ? `, ${page}` : ''}.`
        : `${authors}：《${source.title}》，${source.degree ?? '学位论文'}，${source.institution}，${source.year}年${page ? `，${page}` : ''}。`
  } else if (type === 'archival_record') {
    const fields = language === 'en'
      ? [source.repository, source.referenceCode, source.folio, source.fileTitle, source.documentDate]
      : [source.fileTitle ? `《${source.fileTitle}》` : '', source.documentDate ? `（${source.documentDate}）` : '', `${source.repository}藏`, source.collection, source.referenceCode, page]
    markdown = end(fields.filter(Boolean).join(language === 'en' ? ', ' : '，'), language)
    warnings.push('档号按用户原样保留；未核验其馆内层级。')
  } else if (type === 'classical_text' || type === 'local_gazetteer') {
    const title = type === 'local_gazetteer' && source.reignTitle ? `${source.reignTitle}《${source.title}》` : `${authors ? `${authors}：` : ''}《${source.title}》`
    markdown = `${title}${source.volume ? `卷${source.volume}` : ''}${source.section ? `《${source.section}》` : ''}${source.edition ? `，${source.edition}` : ''}${source.publisher ? `，${source.publisher}${source.year ? `${source.year}年版` : ''}` : ''}${page ? `，${page}` : ''}。`
  } else if (type === 'published_document_collection' || type === 'government_document_series') {
    const compilers = people(source.compilers ?? source.institutions, language)
    markdown = language === 'en'
      ? `${compilers}, *${source.title}*${source.volume ? `, ${source.volume}` : ''}${subsequent ? '' : `${source.place || source.publisher ? ` (${source.place ? `${source.place}: ` : ''}${source.publisher ?? ''}, ${source.year})` : `, ${source.year}`}`}${page ? `, ${page}` : ''}.`
      : `${compilers ? `${compilers}编：` : ''}《${source.title}》${source.volume ?? ''}${subsequent ? '' : `，${source.place ? `${source.place}：` : ''}${source.publisher}，${source.year}年`}${page ? `，${page}` : ''}。`
    if (/Foreign Relations of the United States|\bFRUS\b/iu.test(source.title)) warnings.push('FRUS按公开出版政府文件集处理，不加入NARA馆藏字段。')
  } else if (type === 'parliamentary_debate') {
    const locator = present(source.locator)
      ? source.locatorType === 'column'
        ? `${/[–,—-]/u.test(String(source.locator)) ? 'cols.' : 'col.'} ${String(source.locator).replace(/-/gu, '–')}`
        : source.locatorType === 'paragraph'
          ? `para. ${source.locator}`
          : locatorEn(source.locator)
      : ''
    markdown = [source.speaker, source.debateTitle ? `“${source.debateTitle}”` : '', `*${source.title}*`, source.chamber, source.series, source.volume ? `vol. ${source.volume}` : '', source.date ?? source.year, locator].filter(Boolean).join(', ') + '.'
    warnings.push('议会辩论记录按专类文献处理；数据库仅作为访问载体。')
  } else if (type === 'parliamentary_document') {
    markdown = [source.institution, source.committee, source.title ? `*${source.title}*` : '', source.session, source.documentNumber, source.date ?? source.year, source.locator ? locatorEn(source.locator) : ''].filter(Boolean).join(', ') + '.'
  } else if (type === 'un_document') {
    const symbols = [source.documentSymbol, ...(source.parallelSymbols ?? [])].filter(Boolean).join(' / ')
    markdown = [source.organization ?? 'United Nations', source.organ, source.title ? `“${source.title}”` : '', symbols, source.date, source.locatorType === 'paragraph' && source.locator ? `para. ${source.locator}` : source.locator ? locatorEn(source.locator) : ''].filter(Boolean).join(', ') + '.'
    warnings.push('联合国文件符号按原样保留；数字未解释为普通卷期。')
  } else if (type === 'treaty_series_entry') {
    markdown = `${source.title}, ${source.volume} ${source.series} ${source.locator}.`
  } else if (type === 'international_judicial') {
    markdown = `${source.title}${source.decisionType ? `, ${source.decisionType}` : ''}, *${source.reportSeries}* ${source.year}, p. ${source.locator}${source.paragraph ? `, para. ${source.paragraph}` : ''}.`
  } else if (type === 'newspaper') {
    markdown = language === 'en'
      ? `${authors ? `${authors}, ` : ''}“${source.title},” *${source.containerTitle}*, ${source.date}${source.edition ? `, ${source.edition}` : ''}.`
      : `${authors ? `${authors}：` : ''}《${source.title}》，《${source.containerTitle}》${source.date}${source.edition ? `，${source.edition}` : ''}。`
  } else if (type === 'early_printed_book') {
    markdown = `${authors ? `${authors}, ` : ''}*${source.title}*, ${source.imprint}, ${source.year}${source.signature ? `, ${source.signature}` : ''}.`
  } else {
    return { ok: false, original: source.originalText ?? null, missing: [], warnings }
  }
  const shortened = subsequent && ['book', 'journal_article', 'book_chapter', 'thesis', 'published_document_collection', 'government_document_series'].includes(type)
  return { ok: true, citation: plain(markdown), markdown, stage, shortened, missing: [], warnings }
}

function sourceIdentity(source) {
  if (source.sourceId) return source.sourceId
  const type = source.sourceType ?? source.type
  const stable = [source.doi, source.isbn, source.permanentIdentifier, source.referenceCode, source.documentSymbol, source.standardNumber, source.patentNumber].filter(present)
  if (stable.length) return JSON.stringify([type, ...stable.map((value) => String(value).normalize('NFKC').toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//u, '').replace(/[\s-]/gu, ''))])
  const values = [type, source.authors, source.title, source.containerTitle, source.volume, source.edition, source.publisher, source.year]
  return JSON.stringify(values.map((value) => JSON.stringify(value ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu, '')))
}

const bibliographyType = (source) => ({
  dissertation: 'thesis', archive: 'archival_record', webpage: 'website', web_resource: 'website',
  conference: 'conference_proceedings', standard_document: 'standard', report_document: 'report',
}[source.sourceType ?? source.type] ?? (source.sourceType ?? source.type))
const bibliographyAuthors = (source, separator = '，') => people(source.authors?.length ? source.authors : source.editors ?? source.institutions, 'zh').replace(/、/gu, separator)
const bibliographyPages = (source) => source.sourcePageRange ?? source.totalPages ?? ''
const bibliographyOnline = (source) => source.carrierType === 'online'
const bibliographyMarker = (source) => {
  const code = { book: 'M', journal_article: 'J', book_chapter: source.containerKind === 'conference' ? 'C' : 'M', conference_proceedings: 'C', thesis: 'D', newspaper: 'N', report: 'R', standard: 'S', patent: 'P', website: 'EB', archival_record: 'A', map: 'CM', dataset: 'DS', preprint: 'PP' }[bibliographyType(source)]
  return code ? `[${code}${bibliographyOnline(source) ? '/OL' : ''}]` : ''
}
const bibliographyDate = (source) => source.date ?? [source.year, source.publicationMonth?.padStart?.(2, '0'), source.publicationDay?.padStart?.(2, '0')].filter(Boolean).join('-')
const bibliographyTail = (source) => {
  const dates = bibliographyOnline(source) && source.accessDate ? `[${source.accessDate}]` : ''
  const access = bibliographyOnline(source) && source.url ? `．${source.url}` : ''
  const identifier = source.permanentIdentifier ? `．${source.permanentIdentifier}` : source.doi && !(source.url ?? '').includes(source.doi) ? `．DOI：${source.doi}` : ''
  return `${dates}${access}${identifier}`
}

function gbtBibliography(source, version) {
  const type = bibliographyType(source)
  if (version === '2015' && ['archival_record', 'map', 'dataset', 'preprint'].includes(type)) return { ok: false, original: source.originalText ?? null, missing: [], warnings: ['该类型属于2025版重点新增或细化内容；2015兼容入口不生成貌似精确的结果。'] }
  const required = {
    book: ['title', 'publisher', 'year'], journal_article: ['title', 'containerTitle', 'year'], book_chapter: ['title', 'editors', 'containerTitle', 'publisher', 'year'],
    conference_proceedings: ['title', 'publisher', 'year'], thesis: ['title', 'institution', 'year'], newspaper: ['title', 'containerTitle'], report: ['title', 'year'],
    standard: ['title', 'standardNumber'], patent: ['title', 'patentNumber'], website: ['title', 'url', 'accessDate'], archival_record: ['repository', 'referenceCode'],
    map: ['title', 'year'], dataset: ['title', 'publicationPlatform', 'accessDate', 'url'], preprint: ['title', 'publicationPlatform', 'accessDate', 'url'],
  }[type] ?? ['sourceType']
  const missing = required.filter((field) => !present(source[field]))
  if (missing.length) return { ok: false, original: source.originalText ?? null, missing, warnings: ['决定性信息缺失，未生成貌似完整的参考文献。'] }
  const who = bibliographyAuthors(source) || source.institution || source.repository || ''
  const marker = bibliographyMarker(source)
  const pages = bibliographyPages(source)
  const title = `${source.title}${source.subtitle ? `：${source.subtitle}` : ''}`
  let text = ''
  if (type === 'book') text = `${who}．${title}${marker}${source.translators?.length ? `．${people(source.translators)}，译` : ''}．${source.edition ? `${source.edition}．` : ''}${source.place ? `${source.place}：` : ''}${source.publisher}，${source.year}${bibliographyTail(source)}．`
  else if (type === 'journal_article') text = `${who}．${title}${marker}．${source.containerTitle}，${source.year}${source.volume || source.journalVolume ? `，${source.volume ?? source.journalVolume}` : ''}${source.issue || source.journalIssue ? `(${source.issue ?? source.journalIssue})` : ''}${pages ? `：${pages}` : ''}${bibliographyTail(source)}．`
  else if (type === 'book_chapter') text = `${who}．${title}${marker}//${bibliographyAuthors({ editors: source.editors })}．${source.containerTitle}．${source.place ? `${source.place}：` : ''}${source.publisher}，${source.year}${pages ? `：${pages}` : ''}${bibliographyTail(source)}．`
  else if (type === 'conference_proceedings') text = `${who ? `${who}．` : ''}${title}${marker}．${source.place ? `${source.place}：` : ''}${source.publisher}，${source.year}${bibliographyTail(source)}．`
  else if (type === 'thesis') text = `${who}．${title}${marker}．${source.degreePlace ? `${source.degreePlace}：` : ''}${source.institution}，${source.year}${pages ? `：${pages}` : ''}${bibliographyTail(source)}．`
  else if (type === 'newspaper') text = `${who ? `${who}．` : ''}${title}${marker}．${source.containerTitle}，${bibliographyDate(source)}${source.edition ? `（${String(source.edition).replace(/^第|版$/gu, '')}）` : ''}${bibliographyTail(source)}．`
  else if (type === 'report') text = `${who ? `${who}．` : ''}${title}${marker}．${source.place ? `${source.place}：` : ''}${source.publisher ? `${source.publisher}，` : ''}${source.year}${bibliographyTail(source)}．`
  else if (type === 'standard') text = `${who ? `${who}．` : ''}${source.standardNumber} ${title}${marker}．${source.place ? `${source.place}：` : ''}${source.publisher ? `${source.publisher}，` : ''}${source.year ?? ''}${bibliographyTail(source)}．`
  else if (type === 'patent') text = `${who ? `${who}．` : ''}${title}：${source.patentNumber}${marker}．${bibliographyDate(source)}${bibliographyTail(source)}．`
  else if (type === 'website') text = `${who ? `${who}．` : ''}${title}${marker}．${source.publicationPlatform ? `${source.publicationPlatform}` : ''}${source.modifiedDate || source.date ? `(${source.modifiedDate ?? source.date})` : ''}${bibliographyTail(source)}．`
  else if (type === 'archival_record') text = `${source.fileTitle ? `${source.fileTitle}．` : ''}${source.documentDate ? `${source.documentDate}．` : ''}${source.repository}，${source.collection ? `${source.collection}，` : ''}${source.referenceCode}${pages ? `，${pages}` : ''}${marker}．`
  else if (type === 'map') text = `${who ? `${who}．` : ''}${title}${marker}．${source.scale ? `${source.scale}．` : ''}${source.place ? `${source.place}：` : ''}${source.publisher ? `${source.publisher}，` : ''}${source.year}${bibliographyTail(source)}．`
  else if (type === 'dataset' || type === 'preprint') text = `${who ? `${who}．` : ''}${title}${marker}．${source.version ? `${source.version}．` : ''}${source.publicationPlatform}${source.modifiedDate || source.date ? `(${source.modifiedDate ?? source.date})` : ''}${bibliographyTail(source)}．`
  else return { ok: false, original: source.originalText ?? null, missing: [], warnings: ['当前文献类型尚未建立可靠的国标输出。'] }
  return { ok: true, text, missing: [], warnings: type === 'archival_record' ? ['档号按用户原样保留；国标著录不等于核验档案层级。'] : [] }
}

const bibliographyTitle = (source) => `${source.title ?? ''}${source.subtitle ? `: ${source.subtitle}` : ''}`
const bibliographyLink = (source) => source.doi ? `https://doi.org/${source.doi}` : source.url
function commonBibliography(source, formatId) {
  const type = bibliographyType(source)
  const required = {
    book: ['authors', 'title', 'publisher', 'year'],
    journal_article: ['authors', 'title', 'containerTitle', 'year'],
    thesis: ['authors', 'title', 'institution', 'year'],
  }[type]
  if (!required) return { ok: false, original: source.originalText ?? null, missing: [], warnings: ['当前文献类型尚未建立可靠的该格式输出。'] }
  const missing = required.filter((field) => !present(source[field]))
  if (missing.length) return { ok: false, original: source.originalText ?? null, missing, warnings: ['决定性信息缺失，未生成貌似完整的参考文献。'] }
  const who = bibliographyAuthors(source, '; ')
  const title = bibliographyTitle(source)
  const year = source.year
  const pages = bibliographyPages(source).replace?.(/\s*[-–—]\s*/gu, '–') ?? ''
  let text = ''
  if (formatId === 'apa-7') {
    text = `${who} (${year}). ${title}.`
    if (type === 'journal_article') text += ` ${source.containerTitle}${source.volume || source.journalVolume ? `, ${source.volume ?? source.journalVolume}` : ''}${source.issue || source.journalIssue ? `(${source.issue ?? source.journalIssue})` : ''}${pages ? `, ${pages}` : ''}.`
    else if (type === 'book') text += ` ${source.publisher}.`
    else if (type === 'thesis') text += ` [${source.degree ?? 'Thesis'}, ${source.institution}].`
  } else if (formatId === 'mla-9') {
    if (type === 'book') text = `${who}. ${title}. ${source.publisher}, ${year}.`
    else if (type === 'journal_article') text = `${who}. “${title}.” ${source.containerTitle}${source.volume || source.journalVolume ? `, vol. ${source.volume ?? source.journalVolume}` : ''}${source.issue || source.journalIssue ? `, no. ${source.issue ?? source.journalIssue}` : ''}, ${year}${pages ? `, pp. ${pages}` : ''}.`
    else text = `${who}. “${title}.” ${source.institution}, ${year}.`
  } else if (formatId === 'chicago-17') {
    if (type === 'book') text = `${who}. ${title}. ${source.place ? `${source.place}: ` : ''}${source.publisher}, ${year}.`
    else if (type === 'journal_article') text = `${who}. “${title}.” ${source.containerTitle}${source.volume || source.journalVolume ? ` ${source.volume ?? source.journalVolume}` : ''}${source.issue || source.journalIssue ? `, no. ${source.issue ?? source.journalIssue}` : ''} (${year})${pages ? `: ${pages}` : ''}.`
    else text = `${who}. “${title}.” ${source.degree ?? 'Thesis'}, ${source.institution}, ${year}.`
  }
  const link = bibliographyLink(source)
  if (link) text += ` ${link}`
  return { ok: Boolean(text), text, missing: [], warnings: [] }
}

const exchangeType = (source) => bibliographyType(source) === 'journal_article' ? 'article' : bibliographyType(source) === 'book_chapter' ? 'incollection' : bibliographyType(source) === 'thesis' ? 'phdthesis' : 'book'
function exchangeBibliography(source, formatId) {
  const authors = source.authors ?? source.editors ?? []
  if (formatId === 'bibtex') {
    const key = `${String(authors[0] ?? 'source').split(/[ ,;]/u)[0].replace(/[^\p{L}\p{N}]/gu, '')}${source.year ?? 'nd'}`
    const fields = [['author', authors.join(' and ')], ['title', bibliographyTitle(source)], ['journal', source.containerTitle], ['year', source.year], ['volume', source.volume ?? source.journalVolume], ['number', source.issue ?? source.journalIssue], ['pages', bibliographyPages(source)], ['publisher', source.publisher], ['address', source.place], ['school', source.institution], ['doi', source.doi], ['url', source.url]]
    return { ok: true, text: `@${exchangeType(source)}{${key},\n${fields.filter(([, value]) => present(value)).map(([field, value]) => `  ${field} = {${String(value).replace(/[{}]/gu, '')}},`).join('\n')}\n}`, missing: [], warnings: [] }
  }
  const ris = formatId !== 'refworks'
  const lines = [ris ? `TY  - ${bibliographyType(source) === 'journal_article' ? 'JOUR' : bibliographyType(source) === 'book' ? 'BOOK' : bibliographyType(source) === 'thesis' ? 'THES' : 'GEN'}` : `RT ${bibliographyType(source) === 'journal_article' ? 'Journal Article' : bibliographyType(source) === 'book' ? 'Book' : 'Generic'}`]
  const add = (tag, value) => { if (present(value)) lines.push(`${tag}${ris ? '  - ' : ' '}${value}`) }
  for (const author of authors) add(ris ? 'AU' : 'A1', author)
  add(ris ? 'TI' : 'T1', bibliographyTitle(source)); add(ris ? 'JO' : 'JF', source.containerTitle); add(ris ? 'PY' : 'YR', source.year); add('VL', source.volume ?? source.journalVolume); add('IS', source.issue ?? source.journalIssue); add('DO', source.doi); add(ris ? 'UR' : 'UL', source.url); add('PB', source.publisher); add(ris ? 'CY' : 'PP', source.place)
  if (ris) lines.push('ER  -')
  return { ok: true, text: lines.join('\n'), missing: [], warnings: [] }
}

function bibliography(input, outputFormats) {
  const format = findOutputFormat(outputFormats, input.format ?? 'gbt7714-2025-numeric')
  if (!format) return { ok: false, message: '未识别输出格式；请先运行 formats 查看可用格式。' }
  const raw = Array.isArray(input.items) ? input.items : input.source ? [input.source] : []
  if (!raw.length) return { ok: false, message: '请提供 source 或 items。' }
  const occurrences = raw.map((item, index) => {
    const prepared = applyFieldEvidence(item.source ?? item)
    return { ...prepared, noteNumber: Number(item.noteNumber ?? index + 1), inputIndex: index + 1 }
  }).sort((a, b) => a.noteNumber - b.noteNumber)
  const endnotes = input.output === 'endnotes'
  const seen = new Set()
  let selected = endnotes ? occurrences : occurrences.filter(({ source }) => { const key = sourceIdentity(source); if (seen.has(key)) return false; seen.add(key); return true })
  const requestedSort = input.sort ?? format.defaultSort
  const warnings = []
  if (endnotes && requestedSort !== 'appearance') warnings.push('尾注必须保持正文实际出现顺序，已忽略其他排序要求。')
  else if (!endnotes && requestedSort === 'author') selected = [...selected].sort((a, b) => (a.source.authors?.[0] ?? a.source.title ?? '').localeCompare(b.source.authors?.[0] ?? b.source.title ?? '', a.source.language ?? 'zh'))
  else if (!endnotes && requestedSort === 'custom' && Array.isArray(input.order)) { const order = new Map(input.order.map((id, index) => [id, index])); selected = [...selected].sort((a, b) => (order.get(a.source.sourceId ?? a.source.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.source.sourceId ?? b.source.id) ?? Number.MAX_SAFE_INTEGER)) }
  const results = selected.map(({ source, evidenceSummary, noteNumber, inputIndex }, index) => {
    const rendered = format.id.startsWith('gbt7714-') ? gbtBibliography(source, format.version) : format.category === 'exchange' ? exchangeBibliography(source, format.id) : commonBibliography(source, format.id)
    return { ...rendered, warnings: [...rendered.warnings, ...evidenceWarnings(evidenceSummary)], evidenceSummary: evidenceSummary.reported ? evidenceSummary : undefined, number: index + 1, noteNumber, inputIndex }
  })
  const numbered = input.numbered ?? format.numbered
  const text = results.map((result) => result.ok ? `${numbered || endnotes ? `[${result.number}] ` : ''}${result.text}` : `[${result.number}] ${result.original ?? '未生成'}（待补：${result.missing.join('、')}）`).join(format.category === 'exchange' ? '\n\n' : '\n')
  if (format.status === 'superseded') warnings.push('GB/T 7714—2015已被2025版全部代替；仅在学校、期刊或旧模板明确要求时使用。')
  if (endnotes) warnings.push('已生成按注文出现顺序排列的尾注文本；尚未修改Word原生脚注／尾注结构。')
  return { ok: results.every((item) => item.ok), format: format.name, formatId: format.id, output: endnotes ? 'endnotes' : 'bibliography', sort: endnotes ? 'appearance' : requestedSort, sourceCount: results.length, text, results, warnings }
}

function convert(input, catalog) {
  const journal = findJournal(catalog, input.target)
  if (!journal) return unsupported(input.target)
  const outputDetail = detailOf(input)
  const items = Array.isArray(input.items) ? input.items : input.source ? [input.source] : []
  if (!items.length) return { ok: false, message: '请提供 source 或 items。结构化字段不完整时可先查询 rules。' }
  const seen = new Set()
  const results = items.map((item, index) => {
    const sources = Array.isArray(item.sources) ? item.sources : [item]
    const rendered = sources.map((rawSource) => {
      const { source, evidenceSummary } = applyFieldEvidence(rawSource)
      const identity = sourceIdentity(source)
      const stage = source.stage ?? (seen.has(identity) ? 'subsequent' : 'first')
      seen.add(identity)
      const result = formatSource(source, journal.conversionReady ? journal.id : 'generic', stage)
      return { ...result, warnings: [...result.warnings, ...evidenceWarnings(evidenceSummary)], evidenceSummary }
    })
    const successful = rendered.every((result) => result.ok)
    const bareNote = sources.length === 1 && !item.prefix && !item.suffix
    const terminal = sources.every((source) => source.language === 'en') && !/[\p{Script=Han}]/u.test(`${item.prefix ?? ''}${item.suffix ?? ''}`) ? '.' : '。'
    const markdown = successful
      ? bareNote
        ? rendered[0].markdown
        : `${item.prefix ?? ''}${rendered.map((result) => result.markdown.replace(/[。.]$/u, '')).join('；')}${item.suffix ?? ''}${/[。.]$/u.test(item.suffix ?? '') ? '' : terminal}`
      : null
    const stages = rendered.map((result) => result.stage).filter(Boolean)
    return {
      inputIndex: index + 1, ok: successful, citation: markdown ? plain(markdown) : null,
      markdown: outputDetail === 'compact' ? undefined : markdown,
      changes: outputDetail === 'compact' ? undefined : rendered.map((result) => result.stage === 'subsequent'
        ? result.shortened ? '按再次引用省略已确认的出版信息。' : '目标类型未自动简化；保留现有字段并请人工核对。'
        : '按首次引用保留已提供的完整信息。'),
      parts: outputDetail === 'debug' ? rendered : undefined,
      evidence: rendered.some((result) => result.evidenceSummary.reported) ? rendered.map((result) => result.evidenceSummary) : undefined,
      missing: rendered.flatMap((result) => result.missing), warnings: rendered.flatMap((result) => result.warnings)
    }
  })
  const warnings = []
  if (!journal.conversionReady) warnings.push(`${journal.name}尚未具备完整自动转换条件；本次仅使用已确认规则和HistScriptor通用格式，结果必须人工核对。`)
  const processingRecord = input.includeProcessingRecord ? `## HistScriptor处理说明\n\n- 用途：引注格式转换与字符校对\n- 未用于：核心观点、论证和史料内容生成\n- 未自动补造文献、页码或档号\n- 文档读取范围：${input.documentScope ?? '仅注释'}\n- 联网核验：${input.networkUsed ? '已使用（仅最小检索字段）' : '未使用'}\n- 使用规则：${journal.conversionReady ? journal.name : 'HistScriptor通用处理＋期刊已确认规则'}\n- 所有结果由作者负责复核\n` : undefined
  return { ok: results.every((item) => item.ok), target: journal.name, outputDetail, conversionReady: journal.conversionReady, results, warnings, processingRecord }
}

const supportLabel = { complete: '初步完整', basic: '基础支持', listed: '资料收录' }
const evidenceLabel = { official_or_mixed: '官方规范或官方材料，并结合已有刊文核验', published_practice: '近期刊文惯例，尚非编辑部明文规定', lead_only: '官方入口或资料线索，仍需补充' }
const evidenceText = (journal) => journal.guideline.sources.filter((source) => /^https?:/u.test(source)).map((source) => `- ${source}`).join('\n') || '- 已保存本地证据索引；原始文件不随公开包发布。'
const publicPending = (journal) => /转入|不再继续搜集|后续/u.test(journal.guideline.pending) && journal.conversionReady
  ? '当前没有阻塞常见引注转换的资料缺口；特殊史料、版本和原文仍由作者核验。'
  : journal.guideline.pending || '保留原文，列出待确认项。'

function journalMarkdown(journal, conventionNames) {
  const exactExamples = journal.exact?.examples ? `\n## 标准示例\n\n- 中文专著首次：${journal.exact.examples.bookFirst}\n- 中文专著再次：${journal.exact.examples.bookSubsequent}\n- 期刊论文：${journal.exact.examples.article}\n- 外文专著：${journal.exact.examples.foreignBook}\n- 古籍：${journal.exact.examples.classical}\n- 档案：${journal.exact.examples.archive}\n` : ''
  const listed = journal.support === 'listed'
  const ai = journal.aiPolicy.status === 'not_checked'
    ? '尚未核对本刊AI政策。格式处理不等于允许上传稿件；投稿前请查本刊现行规定。'
    : `${journal.aiPolicy.status === 'verified_official' ? '已按官方政策核对' : '已依据公开报道核对，仍建议查阅编辑部原始启事'}；不得将AI列为作者；引注格式处理只属于辅助环节；${journal.aiPolicy.disclosureRequired === 'required' ? '投稿时需要说明使用范围' : '是否披露按本刊要求办理'}。${journal.aiPolicy.source ? `政策来源：${journal.aiPolicy.source}` : ''}`
  return `# ${journal.name}引文规则\n\n## 支持程度\n\n${supportLabel[journal.support]}。${journal.conversionReady ? '可执行首批精确转换。' : listed ? '目前不能宣称精确转换；请提供官方规范、模板或近期刊文。' : '仅执行已有证据的规则，未说明部分采用HistScriptor通用处理并标明。'}\n\n## 适用版本\n\n${journal.guideline.version || '待确认'}；最近核验：${journal.guideline.verifiedAt}。\n\n## 快速使用\n\n告诉AI目标刊物、当前注释和需要的处理模式。不得补造缺失字段；页码、档号、版本和解释文字必须保留。${listed ? '先建立当前任务的临时规则，用户确认后再改。' : ''}\n\n## 注释位置和编号\n\n- 位置：${journal.noteSystem.placement}\n- 编号：${journal.noteSystem.numbering}\n- 注号：${journal.noteSystem.markerPosition}\n\n## 首次与再次引用\n\n- 首次：${journal.citation.first}\n- 再次：${journal.citation.subsequent}\n- “同上”或 Ibid.：${journal.citation.repeatMarkers}\n\n## 常见文献\n\n${journal.coveredSources}\n\n## 特殊史料\n\n${journal.conventions.length ? `按需加载：${journal.conventions.map((id) => conventionNames.get(id) ?? id).join('、')}。` : '尚无本刊明确的特殊史料规则；保留原文并按通用史料惯例处理。'}档案无法确认时不得改馆名、层级、题名或原始档号。${exactExamples}\n## 该刊与通行格式的主要差异\n\n${journal.exact?.differences?.map((item) => `- ${item}`).join('\n') ?? journal.conclusion}\n\n## 无法确认时如何处理\n\n${publicPending(journal)}不得把刊文观察写成编辑部明文规定。\n\n## AI使用与投稿提醒\n\n${ai} 默认只处理注文；不上传论文全文、完整注文或档案图片。\n\n## 证据和核验日期\n\n证据性质：${evidenceLabel[journal.guideline.evidenceType] ?? '尚待进一步核对'}。\n${evidenceText(journal)}\n` 
}

function genericMarkdownBase() {
  return `# HistScriptor 通用历史引注说明\n\n## 使用方法\n\n说明目标期刊和当前注释形式。输出详细度使用 compact、standard 或 debug；它只改变返回信息量，不改变来源识别和引证关系。\n\n## 不得补造\n\n不得补写作者、题名、版本、出版地、出版社、年份、页码、DOI、ISBN、档案馆或档号。信息缺失时保留原文并列出待确认项。\n\n## 判断同一文献\n\n优先使用DOI、ISBN、稳定编号和完整档号；其次比较责任者、题名、版本、年份和载体。原著与译本、不同版本、不同卷册、档案原件与出版汇编不得自动合并。\n\n## 首次与再次引用\n\n按目标规则确定首次引用范围。首次通常保留完整出版信息，再次引用通常保留责任者、短题名和本次页码。不得把前一次页码带入后一次。目标规则未说明时不要擅用“同上”或Ibid.。\n\n## 复合脚注\n\n只改文献片段，保留“参见”“不同意见见”“相关史料见”等说明和文献之间的关系。解释性注释不得删除或机械转成参考文献。\n\n## 字符校对\n\n可统一多余空格、重复标点和明确的Unicode机械问题，并记录修改。人名、题名、年份、页码、档号和唯一标识符只提出核验建议。历史拼写、异体字、档案原文和直接引文不得静默现代化。\n\n## 史料原貌\n\n区分作品、版本、载体、访问副本和本次引用。古籍、影印本、早期印刷品、档案原件、出版档案汇编、FRUS、历史报刊和数据库入口不得互相替代。\n\n## 档案无法确认\n\n保留原始档号和现有文字，明确说明未作修改。建议核对官方目录、调档单、查找指南或联系档案馆。联网结果只能作为候选，用户确认后才能应用。\n\n## 未覆盖期刊\n\n请求官方规范、模板、编辑部说明或近期刊文。建立仅适用于当前任务的临时规则，并分开说明官方规定、刊文观察、HistScriptor通用建议和待确认项。\n\n## 隐私与联网\n\n全文任务默认只在本地提取脚注或尾注，不读取正文。需要上下文时再次询问。联网前说明只发送必要的作者、题名、年份、DOI、ISBN、期刊名或档案检索词；不上传全文、完整注文、档案图片或私人附件。\n\n## 处理说明\n\n可附：用途为引注格式转换与字符校对；未用于核心观点、论证和史料内容生成；未补造文献、页码或档号；注明读取范围、联网状态、使用规则，并由作者最终复核。\n`
}

function genericMarkdown() {
  return `${genericMarkdownBase()}\n## 快速输出\n\n可生成GB/T 7714—2025顺序编码制或著者—出版年制、APA 7、MLA 9、Chicago 17，以及BibTeX、RefWorks、NoteExpress和NoteFirst交换记录。参考文献表可以按首次出现或作者排序；尾注必须保持正文实际出现顺序。GB/T 7714—2015只作旧模板兼容，不应覆盖明确要求2025版的任务。\n`
}

function conventionMarkdown(convention) {
  return `# ${convention.name}引注惯例\n\n## 必要信息\n\n${convention.required.map((item) => `- ${item}`).join('\n')}\n\n## 判断是否为同一来源\n\n${convention.identity}\n\n## 处理规则\n\n${convention.rules.map((item) => `- ${item}`).join('\n')}\n\n## 示例\n\n${convention.example}\n`
}

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zipStore(entries) {
  const local = []
  const central = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name.replace(/\\/gu, '/'))
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data)
    const crc = crc32(data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6)
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26)
    local.push(header, name, data)
    const directory = Buffer.alloc(46)
    directory.writeUInt32LE(0x02014b50, 0); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6); directory.writeUInt16LE(0x0800, 8)
    directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(data.length, 24); directory.writeUInt16LE(name.length, 28); directory.writeUInt32LE(offset, 42)
    central.push(directory, name)
    offset += header.length + name.length + data.length
  }
  const centralSize = central.reduce((sum, item) => sum + item.length, 0)
  const endRecord = Buffer.alloc(22)
  endRecord.writeUInt32LE(0x06054b50, 0); endRecord.writeUInt16LE(entries.length, 8); endRecord.writeUInt16LE(entries.length, 10)
  endRecord.writeUInt32LE(centralSize, 12); endRecord.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, ...central, endRecord])
}

function zipEntryNames(buffer) {
  const names = []
  let offset = 0
  while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
    const size = buffer.readUInt32LE(offset + 18)
    const nameLength = buffer.readUInt16LE(offset + 26)
    const extraLength = buffer.readUInt16LE(offset + 28)
    names.push(buffer.subarray(offset + 30, offset + 30 + nameLength).toString('utf8'))
    offset += 30 + nameLength + extraLength + size
  }
  return names
}

async function walk(root, prefix = '') {
  const entries = []
  for (const item of await fs.readdir(root, { withFileTypes: true })) {
    const absolute = path.join(root, item.name)
    const relative = path.join(prefix, item.name)
    if (item.isDirectory()) entries.push(...await walk(absolute, relative))
    else entries.push({ name: relative, data: await fs.readFile(absolute) })
  }
  return entries
}

function exportPath(root, name) {
  const target = path.resolve(root, name)
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error('拒绝访问导出目录之外的路径。')
  return target
}

async function prepareExportRoot(outputRoot) {
  const generated = path.resolve(outputRoot)
  if (generated === path.parse(generated).root) throw new Error('拒绝写入文件系统根目录。')
  const marker = exportPath(generated, exportMarkerName)
  const stat = await fs.stat(generated).catch((error) => error?.code === 'ENOENT' ? null : Promise.reject(error))
  if (stat && !stat.isDirectory()) throw new Error('导出目标必须是目录。')
  if (!stat) await fs.mkdir(generated, { recursive: true })
  const entries = await fs.readdir(generated)
  if (entries.length) {
    const markerContent = await fs.readFile(marker, 'utf8').catch((error) => error?.code === 'ENOENT' ? null : Promise.reject(error))
    if (markerContent !== exportMarkerContent) throw new Error('拒绝清理非空且缺少有效 HistScriptor 标记的目录。请使用空目录或既有导出目录。')
  } else {
    await fs.writeFile(marker, exportMarkerContent, { flag: 'wx' })
  }
  return generated
}

async function exportAll(data, outputRoot = path.resolve('generated')) {
  const generated = await prepareExportRoot(outputRoot)
  const managedDirectories = ['generic', 'journals', 'source-conventions'].map((name) => exportPath(generated, name))
  await Promise.all(managedDirectories.map((target) => fs.rm(target, { recursive: true, force: true })))
  await Promise.all(managedDirectories.map((target) => fs.mkdir(target, { recursive: true })))
  await fs.writeFile(exportPath(generated, 'generic/histscriptor-citation-instructions.md'), genericMarkdown())
  const conventionNames = new Map(data.conventions.conventions.map((item) => [item.id, item.name]))
  await Promise.all(data.catalog.journals.map((journal, index) => fs.writeFile(exportPath(generated, `journals/${journalFileName(journal, index)}`), journalMarkdown(journal, conventionNames))))
  await Promise.all(data.conventions.conventions.map((item) => fs.writeFile(exportPath(generated, `source-conventions/${item.id}.md`), conventionMarkdown(item))))
  const skillEntries = (await walk(skillRoot, 'histscriptor-citation')).filter((entry) => !entry.name.includes('/references/rules/'))
  for (const name of ['catalog.json', 'source-conventions.json', 'venues.json', 'output-formats.json']) skillEntries.push({ name: `histscriptor-citation/references/rules/${name}`, data: await fs.readFile(path.join(data.root, name)) })
  const zip = exportPath(generated, 'histscriptor-citation.zip')
  await fs.writeFile(zip, zipStore(skillEntries))
  return { journals: data.catalog.journals.length, conventions: data.conventions.conventions.length, zip }
}

const capabilities = [
  { id: 'citation-style-output', providers: ['script'], fallback: '脚本不可用时，Agent按已加载规则进行基础格式处理并说明未调用规则库。' },
  { id: 'first-and-subsequent', providers: ['agent', 'script'], fallback: '脚本只处理首次与非相邻后续简引；复杂关系由Agent核对。' },
  { id: 'repeat-markers', providers: ['agent'], fallback: '无法确认真实相邻关系时不生成“同上”或Ibid.。' },
  { id: 'version-verification', providers: ['agent', 'host-dependent'], fallback: '联网不可用时保留缺项，不凭模型记忆补全。' },
  { id: 'native-word-footnotes', providers: ['host-dependent'], fallback: '无法安全写回时交付定位明确的替换文本和Markdown说明。' },
  { id: 'ocr-evidence', providers: ['agent', 'host-dependent'], fallback: '图像不清时请求题名页、版权页或更清晰截图。' },
]

async function selfCheck() {
  const roots = []
  for (const root of ruleRoots) {
    const files = {}
    for (const name of ruleFiles) {
      try {
        JSON.parse(await fs.readFile(path.join(root, name), 'utf8'))
        files[name] = 'ok'
      } catch (error) {
        files[name] = error?.code === 'ENOENT' ? 'missing' : 'invalid-json'
      }
    }
    roots.push({ root, files })
  }
  const active = roots.find(({ files }) => Object.values(files).some((status) => status !== 'missing'))
  const missingFiles = active ? ruleFiles.filter((name) => active.files[name] !== 'ok') : [...ruleFiles]
  const errors = []
  const warnings = []
  if (!active) errors.push('找不到规则文件。')
  else if (missingFiles.length) errors.push(`规则目录不完整或不可解析：${missingFiles.join('、')}。`)
  let data = null
  if (!errors.length) {
    const read = async (name) => JSON.parse(await fs.readFile(path.join(active.root, name), 'utf8'))
    data = { catalog: await read('catalog.json'), conventions: await read('source-conventions.json'), venues: await read('venues.json'), outputFormats: await read('output-formats.json') }
    if (data.catalog.schemaVersion !== engineContractVersion) errors.push(`规则契约版本 ${data.catalog.schemaVersion ?? '缺失'} 与脚本要求 ${engineContractVersion} 不兼容。`)
    if (!findOutputFormat(data.outputFormats, 'gbt7714-2025-numeric') || !findOutputFormat(data.outputFormats, 'APA')) errors.push('常用输出格式清单不完整。')
    const incompleteEvidence = data.catalog.journals.filter((journal) => !journal.guideline?.version || !journal.guideline?.verifiedAt || !journal.guideline?.evidenceType || !journal.guideline?.sources?.length)
    if (incompleteEvidence.length) errors.push(`${incompleteEvidence.length}项期刊规则缺少版本、核验日期或证据说明。`)
    const smoke = formatSource({ sourceType: 'book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '12' }, 'historical-research', 'first')
    if (!smoke.ok || smoke.citation !== '王明：《近代中国史》，北京：中华书局，2020年，第12页。') errors.push('基础引注转换自检失败。')
    const yuekan = convert({ target: '史学月刊', items: [
      { sourceType: 'book', sourceId: 'yuekan-book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '12' },
      { sourceType: 'book', sourceId: 'yuekan-book', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '48' },
    ] }, data.catalog)
    if (!yuekan.conversionReady || yuekan.results[0]?.citation !== '王明：《近代中国史》，北京：中华书局，2020年，第12页。' || yuekan.results[1]?.citation !== '王明：《近代中国史》，第48页。') errors.push('史学月刊规则转换自检失败。')
  }
  const ruleSource = !active ? 'unavailable' : active.root === ruleRoots[0] ? 'installed-package' : 'development-fallback'
  if (ruleSource === 'development-fallback') warnings.push('当前使用项目开发目录中的规则；这不能证明安装包内规则完整。')
  return {
    ok: errors.length === 0,
    engineContractVersion,
    rulesContractVersion: data?.catalog?.schemaVersion ?? null,
    ruleSource,
    ruleRoot: active?.root ?? null,
    missingFiles,
    capabilities,
    unavailableCapabilities: errors.length ? ['citation-style-output'] : [],
    errors,
    warnings,
    fallback: errors.length ? '规则引擎不可用；Agent仍可进行基础引注判断，但必须说明未调用规则库。' : null,
  }
}

async function validate(data, generated = path.resolve('generated')) {
  const errors = []
  const warnings = []
  const counts = Object.fromEntries(['complete', 'basic', 'listed'].map((status) => [status, data.catalog.journals.filter((journal) => journal.support === status).length]))
  if (data.catalog.schemaVersion !== engineContractVersion) errors.push(`规则契约版本应为${engineContractVersion}，实际为${data.catalog.schemaVersion ?? '缺失'}。`)
  if (data.catalog.journals.length !== 56) errors.push(`期刊数应为56，实际为${data.catalog.journals.length}。`)
  if (JSON.stringify(counts) !== JSON.stringify(data.catalog.supportSummary)) errors.push('支持等级统计与目录摘要不一致。')
  for (const id of ['historical-research', 'world-history', 'modern-history-research', 'journal-008']) {
    const journal = data.catalog.journals.find((item) => item.id === id)
    if (!journal?.conversionReady || !journal.exact?.examples) errors.push(`${id} 缺少精确规则或示例。`)
  }
  if (new Set(data.catalog.journals.map((journal) => journal.id)).size !== 56) errors.push('期刊ID重复。')
  for (const journal of data.catalog.journals) if (!journal.guideline?.version || !journal.guideline?.verifiedAt || !journal.guideline?.evidenceType || !journal.guideline?.sources?.length) errors.push(`${journal.name}缺少版本、核验日期或证据说明。`)
  if (new Set(data.conventions.conventions.map((item) => item.id)).size !== data.conventions.conventions.length) errors.push('史料惯例ID重复。')
  if (!findOutputFormat(data.outputFormats, 'gbt7714-2025-numeric') || !findOutputFormat(data.outputFormats, 'APA')) errors.push('快速输出格式清单不完整。')
  const budgets = { complete: 6144, basic: 4096, listed: 2048 }
  for (const [index, journal] of data.catalog.journals.entries()) {
    const file = path.join(generated, 'journals', journalFileName(journal, index))
    const size = await fs.stat(file).then((stat) => stat.size, () => 0)
    if (!size) errors.push(`缺少 ${journal.name} Markdown。`)
    else if (size > budgets[journal.support]) errors.push(`${journal.name} Markdown 为 ${size} bytes，超过 ${budgets[journal.support]} bytes。`)
    const querySize = Buffer.byteLength(JSON.stringify(compactJournal(journal, 'standard')))
    if (querySize > 4096) errors.push(`${journal.name} 普通规则查询超过4 KB。`)
  }
  const genericSize = await fs.stat(path.join(generated, 'generic', 'histscriptor-citation-instructions.md')).then((stat) => stat.size, () => 0)
  if (!genericSize || genericSize > 8192) errors.push(`通用Markdown大小异常：${genericSize} bytes。`)
  const publicFiles = [path.join(generated, 'generic', 'histscriptor-citation-instructions.md'), ...data.catalog.journals.map((journal, index) => path.join(generated, 'journals', journalFileName(journal, index)))]
  for (const file of publicFiles) {
    const text = await fs.readFile(file, 'utf8')
    if (/C:\\Users\\|BEGIN (?:RSA |OPENSSH )?PRIVATE KEY|password\s*[:=]/iu.test(text)) errors.push(`${path.basename(file)} 含私有路径或敏感内容。`)
  }
  const releaseSources = [...await walk(skillRoot), ...['catalog.json', 'source-conventions.json', 'venues.json', 'output-formats.json'].map((name) => ({ name, data: null }))]
  const placeholderTerms = [...['Author', 'Publisher', 'Journal', 'Institution'].map((name) => `${name} pending`), `编者${'待确认'}`, `n.${'d.'}`]
  for (const entry of releaseSources) {
    const dataBuffer = entry.data ?? await fs.readFile(path.join(data.root, entry.name))
    const text = dataBuffer.toString('utf8')
    if (/C:\\Users\\|BEGIN (?:RSA |OPENSSH )?PRIVATE KEY|password\s*[:=]/iu.test(text)) errors.push(`发布源文件含私有路径或敏感内容：${entry.name}。`)
    if (placeholderTerms.some((term) => text.includes(term))) errors.push(`发布源文件含伪占位成品：${entry.name}。`)
  }
  const zipPath = path.join(generated, 'histscriptor-citation.zip')
  if (!await fs.stat(zipPath).then(() => true, () => false)) errors.push('缺少Skill ZIP。')
  else {
    const entries = new Set(zipEntryNames(await fs.readFile(zipPath)))
    for (const name of ['catalog.json', 'source-conventions.json', 'venues.json', 'output-formats.json']) {
      if (!entries.has(`histscriptor-citation/references/rules/${name}`)) errors.push(`Skill ZIP缺少规则文件：${name}。`)
    }
    for (const name of ['SKILL.md', 'scripts/histscriptor.mjs', 'agents/openai.yaml']) {
      if (!entries.has(`histscriptor-citation/${name}`)) errors.push(`Skill ZIP缺少运行文件：${name}。`)
    }
  }
  if (data.catalog.journals.filter((journal) => journal.aiPolicy.status !== 'not_checked').length < 2) warnings.push('仅少数期刊完成AI政策核验，其余文件会明确提示未核对。')
  return { ok: errors.length === 0, counts, errors, warnings }
}

async function main() {
  const command = process.argv[2]
  if (command === 'self-check') {
    const result = await selfCheck()
    process.stdout.write(`${JSON.stringify(result)}\n`)
    if (!result.ok) process.exitCode = 1
    return
  }
  const data = await loadData()
  let result
  if (command === 'list') {
    const input = await readInput(false)
    const outputDetail = detailOf(input)
    result = { ok: true, outputDetail, total: data.catalog.journals.length, support: data.catalog.supportSummary, journals: data.catalog.journals.map((journal) => outputDetail === 'compact' ? { name: journal.name, support: journal.support } : { id: journal.id, name: journal.name, support: journal.support, conversionReady: journal.conversionReady }), venues: outputDetail === 'debug' ? data.venues.venues : undefined }
  } else if (command === 'formats') {
    const input = await readInput(false)
    result = { ok: true, formats: data.outputFormats.formats.map((format) => ({ id: format.id, name: format.name, category: format.category, defaultSort: format.defaultSort, status: format.status ?? 'current' })), gbt7714_2025: detailOf(input) === 'debug' ? data.outputFormats.gbt7714_2025 : undefined }
  } else if (command === 'rules') {
    const input = await readInput(true)
    const venue = findVenue(data.venues, input.target)
    const journal = findJournal(data.catalog, venue?.baseStyle ?? input.target)
    const outputDetail = detailOf(input)
    result = journal ? { ok: true, outputDetail, journal: compactJournal(journal, outputDetail), venue: venue ?? undefined } : unsupported(input.target)
  } else if (command === 'schema') {
    const input = await readInput(false)
    const entries = input.sourceType ? { [input.sourceType]: sourceSchemas[input.sourceType] } : sourceSchemas
    result = input.sourceType && entries[input.sourceType] === undefined ? { ok: false, message: '未识别文献类型；不提供 sourceType 可查看全部字段。' } : {
      ok: true,
      common: ['sourceType', 'sourceId', 'originalText', 'fieldEvidence', 'usedCopy'],
      evidence: {
        statuses: ['provided', 'verified', 'inferred', 'missing', 'conflicting'],
        verifiedRequires: ['source', 'sourceType', 'confidence=high'],
        identityFields: ['editionIdentity', 'publicationIdentity'],
      },
      conditional: ['英文专著和章节通常还需要 place；目标期刊可能增加必填字段。'],
      sources: entries,
    }
  } else if (command === 'examples') {
    result = { ok: true, examples: [
      { target: '历史研究', source: { sourceType: 'book', sourceId: 'book-1', authors: ['王明'], title: '近代中国史', place: '北京', publisher: '中华书局', year: '2020', locator: '12' } },
      { target: '世界历史', source: { sourceType: 'archival_record', repository: 'The National Archives', referenceCode: 'SP 63/216', fileTitle: 'John Davies to Robert Cecil', documentDate: '19 April 1604', folio: 'fol. 44' } },
    ] }
  } else if (command === 'convert') {
    result = convert(await readInput(true), data.catalog)
  } else if (command === 'bibliography') {
    result = bibliography(await readInput(true), data.outputFormats)
  } else if (command === 'temporary-style') {
    const input = await readInput(true)
    const base = input.baseJournal ? findJournal(data.catalog, input.baseJournal) : null
    result = {
      ok: true, status: 'task_only', target: input.target ?? '未命名期刊或场景',
      officialRequirements: input.officialRequirements ?? [], observedPractice: input.observedPractice ?? [],
      baseRule: base ? compactJournal(base, 'compact') : null, histScriptorDefaults: input.histScriptorDefaults ?? ['不补造缺失字段', '保留页码、档号和说明文字', '不确定内容留给作者确认'],
      overrides: input.overrides ?? [], unresolved: input.unresolved ?? ['请提供官方规范、模板、编辑部说明或近期刊文'],
      warning: '此规则只适用于当前任务，不会自动加入公开目录。'
    }
  } else if (command === 'export-all') {
    const input = await readInput(false)
    result = { ok: true, ...await exportAll(data, input.output ? path.resolve(input.output) : undefined) }
  } else if (command === 'validate') {
    const input = await readInput(false)
    result = await validate(data, input.output ? path.resolve(input.output) : undefined)
  } else {
    throw new Error('命令必须是 list、formats、schema、examples、rules、convert、bibliography、temporary-style、self-check、export-all 或 validate。')
  }
  process.stdout.write(`${JSON.stringify(result)}\n`)
  if (result.ok === false) process.exitCode = 1
}

main().catch((error) => {
  process.stderr.write(`${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) })}\n`)
  process.exitCode = 1
})
