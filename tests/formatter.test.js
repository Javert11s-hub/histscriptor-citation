// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test'
import assert from 'node:assert/strict'
import { formatOne, formatPayload } from '../scripts/format-citation.js'
import { normalizeOne } from '../scripts/normalize-input.js'

test('formats a Chinese book and normalizes Chinese page ranges', () => {
  const result = formatOne({ source: { sourceType: 'book', language: 'zh', authors: ['陈明'], title: '地方公共文化研究', place: '北京', publisher: '示例出版社', year: '2020' }, locator: '45-47' })
  assert.equal(result.ok, true)
  assert.equal(result.citation, '陈明：《地方公共文化研究》，北京：示例出版社，2020年，第45—47页。')
})

test('formats a translated Chinese book without inventing contributors', () => {
  const result = formatOne({ source: { sourceType: 'book', language: 'zh', authors: ['安娜·格林'], translators: ['李华'], title: '知识传播与社会生活', place: '上海', publisher: '示例译文出版社', year: '2019' } })
  assert.match(result.citation, /李华译/u)
  assert.doesNotMatch(result.citation, /【/u)
})

test('formats Chinese journal, chapter, thesis, and newspaper records', () => {
  const journal = formatOne({ source: { sourceType: 'journal_article', language: 'zh', authors: ['周宁'], title: '近代城市公共卫生制度的形成', containerTitle: '社会史研究', year: '2021', issue: '2' }, locator: '35' })
  const chapter = formatOne({ source: { sourceType: 'book_chapter', language: 'zh', authors: ['林青'], editors: ['赵新'], title: '地方博物馆与公共记忆', containerTitle: '公共文化的历史实践', place: '南京', publisher: '示例学术出版社', year: '2022' }, locator: '88' })
  const thesis = formatOne({ source: { sourceType: 'thesis', language: 'zh', authors: ['许文'], title: '近代区域市场网络研究', institution: '东江大学', degree: 'master', year: '2023' }, locator: '64' })
  const newspaper = formatOne({ source: { sourceType: 'newspaper', language: 'zh', authors: ['王平'], title: '城市公共交通的新规划', containerTitle: '示例日报', date: '1956年4月12日', edition: '第3版' } })
  assert.match(journal.citation, /《社会史研究》2021年第2期，第35页/u)
  assert.match(chapter.citation, /赵新编：《公共文化的历史实践》/u)
  assert.match(thesis.citation, /硕士学位论文，东江大学/u)
  assert.match(newspaper.citation, /《示例日报》1956年4月12日，第3版/u)
})

test('formats English books and journals with Markdown italics', () => {
  const book = formatOne({ source: { sourceType: 'book', language: 'en', authors: ['Helen Carter'], title: 'Institutions and Public Life', place: 'London', publisher: 'Example Academic Press', year: '2018' }, locator: '45' })
  const article = formatOne({ source: { sourceType: 'journal_article', language: 'en', authors: ['David Brown'], title: 'Local Education and Civic Culture', containerTitle: 'Journal of Social History', year: '2020', volume: '54', issue: '1' }, locator: '23-41' })
  assert.equal(book.citation, 'Helen Carter, Institutions and Public Life (London: Example Academic Press, 2018), p. 45.')
  assert.match(book.markdown, /\*Institutions and Public Life\*/u)
  assert.match(article.markdown, /\*Journal of Social History\*/u)
  assert.match(article.citation, /23–41/u)
})

test('keeps archival records separate from published collections', () => {
  const archival = formatOne({ source: { sourceType: 'archival_record', language: 'zh', repository: '示例市档案馆', referenceCode: '全宗12，目录3，案卷24，件5', fileTitle: '关于公共图书馆开放时间的通知', documentDate: '1956年4月12日' } })
  const published = formatOne({ source: { sourceType: 'published_document_collection', language: 'zh', compilers: ['地方制度文献编纂组'], title: '地方制度文献选编', volume: '第二册', place: '广州', publisher: '示例文献出版社', year: '2008' }, locator: '123' })
  assert.match(archival.citation, /示例市档案馆藏.*全宗12/u)
  assert.doesNotMatch(published.citation, /档案馆|全宗|案卷/u)
  assert.match(published.citation, /示例文献出版社，2008年/u)
})

test('classifies FRUS as a government series and removes archival fields', () => {
  const normalized = normalizeOne({ source: { sourceType: 'archival_record', language: 'en', institutions: ['U.S. Department of State'], title: 'Foreign Relations of the United States', publicationPeriod: '1961-1963', volume: 'XXV', place: 'Washington, D.C.', publisher: 'Government Printing Office', year: '1996', repository: 'NARA', referenceCode: 'RG 59', box: '12' } })
  assert.equal(normalized.source.sourceType, 'government_document_series')
  assert.equal(normalized.source.repository, undefined)
  assert.equal(normalized.source.referenceCode, undefined)
  const output = formatOne({ source: normalized.source, locator: '112' })
  assert.match(output.citation, /U\.S\. Department of State, Foreign Relations of the United States/u)
  assert.doesNotMatch(output.citation, /NARA|RG 59|Box/u)
})

test('handles a small mixed batch without sharing fields', () => {
  const result = formatPayload({ items: [
    { source: { sourceType: 'book', language: 'zh', authors: ['陈明'], title: '地方公共文化研究', place: '北京', publisher: '示例出版社', year: '2020' } },
    { source: { sourceType: 'journal_article', language: 'en', authors: ['David Brown'], title: 'Local Education and Civic Culture', containerTitle: 'Journal of Social History', year: '2020' } },
  ] })
  assert.equal(result.items.length, 2)
  assert.equal(result.items[0].sourceType, 'book')
  assert.equal(result.items[1].sourceType, 'journal_article')
})

test('accepts the documented source wrapper and outer locator', () => {
  const result = formatOne({
    sourceType: 'book',
    source: {
      language: 'zh',
      authors: ['林岚'],
      title: '地方公共文化制度史',
      place: '杭州',
      publisher: '示例出版社',
      year: '2020',
    },
    locator: '35-38',
  })
  assert.equal(result.ok, true)
  assert.equal(result.citation, '林岚：《地方公共文化制度史》，杭州：示例出版社，2020年，第35—38页。')
  assert.deepEqual(result.blockingMissingFields, [])
})
