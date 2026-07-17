// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test'
import assert from 'node:assert/strict'
import { formatPayload } from '../scripts/format-citation.js'
import { normalizePayload } from '../scripts/normalize-input.js'

const makeBook = (index) => ({
  sourceType: 'book',
  source: {
    language: 'zh',
    authors: [`作者${index}`],
    title: `公共文化研究${index}`,
    place: '北京',
    publisher: '示例出版社',
    year: '2020',
  },
  locator: String(index),
})

for (const count of [20, 21, 50, 51, 100, 101, 500]) {
  test(`processes ${count} items in stable batches`, () => {
    const result = formatPayload({ items: Array.from({ length: count }, (_, index) => makeBook(index + 1)) })
    assert.equal(result.completed, true)
    assert.equal(result.summary.inputCount, count)
    assert.equal(result.summary.processedCount, count)
    assert.equal(result.summary.successCount, count)
    assert.equal(result.summary.failureCount, 0)
    assert.equal(result.batches.length, Math.ceil(count / 50))
    assert.ok(result.batches.every((batch) => batch.inputCount <= 50))
    assert.deepEqual(result.items.map((item) => item.inputIndex), Array.from({ length: count }, (_, index) => index + 1))
    assert.deepEqual(result.items.map((item) => item.source.title), Array.from({ length: count }, (_, index) => `公共文化研究${index + 1}`))
  })
}

test('rejects 501 items before processing any entry', () => {
  const result = formatPayload({ items: Array.from({ length: 501 }, (_, index) => makeBook(index + 1)) })
  assert.equal(result.ok, false)
  assert.equal(result.completed, false)
  assert.equal(result.items.length, 0)
  assert.equal(result.summary.processedCount, 0)
  assert.match(result.errors[0], /上限为 500 条/u)
})

test('keeps processing after an invalid item in the middle', () => {
  const inputs = Array.from({ length: 101 }, (_, index) => makeBook(index + 1))
  inputs[55] = { input: 42 }
  const result = formatPayload({ items: inputs })
  assert.equal(result.completed, true)
  assert.equal(result.partialSuccess, true)
  assert.equal(result.summary.successCount, 100)
  assert.equal(result.summary.failureCount, 1)
  assert.equal(result.items[55].inputIndex, 56)
  assert.equal(result.items[56].inputIndex, 57)
  assert.equal(result.items[56].source.title, '公共文化研究57')
})

test('an entirely failed batch does not block the following batch', () => {
  const inputs = [...Array.from({ length: 50 }, () => ({ input: 42 })), makeBook(51)]
  const result = formatPayload({ items: inputs })
  assert.equal(result.batches.length, 2)
  assert.equal(result.batches[0].failureCount, 50)
  assert.equal(result.batches[0].successCount, 0)
  assert.equal(result.batches[1].successCount, 1)
  assert.equal(result.items[50].inputIndex, 51)
  assert.match(result.items[50].citation, /公共文化研究51/u)
})

test('keeps ambiguous records unknown instead of guessing', () => {
  const result = formatPayload({ items: ['一段无法判断来源类型的文字'] })
  assert.equal(result.items[0].sourceType, 'unknown')
  assert.equal(result.items[0].citation, null)
  assert.equal(result.summary.unknownCount, 1)
  assert.equal(result.summary.failureCount, 1)
})

test('structured batches omit long explanations unless requested', () => {
  const compact = formatPayload({ items: [makeBook(1)] })
  assert.equal('explanation' in compact.items[0], false)
  const natural = formatPayload({ items: ['陈明：《地方公共文化研究》，北京：示例出版社，2020年，第45页。'] })
  assert.ok(natural.items[0].explanation.length > 0)
  const detailed = formatPayload({ items: Array.from({ length: 51 }, (_, index) => makeBook(index + 1)), explanation: 'detailed' })
  assert.ok(detailed.items[0].explanation.length > 0)
  assert.match(detailed.warnings.join('\n'), /建议缩小批次/u)
})

test('normalization uses the same batching and stable indexes', () => {
  const result = normalizePayload({ items: Array.from({ length: 51 }, (_, index) => makeBook(index + 1)) })
  assert.equal(result.batches.length, 2)
  assert.deepEqual(result.items.map((item) => item.inputIndex), Array.from({ length: 51 }, (_, index) => index + 1))
  assert.equal(result.summary.processedCount, 51)
})
