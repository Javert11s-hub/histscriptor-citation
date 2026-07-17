// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, extname, join, relative } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function filesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (directory === root && entry.name === '.git') return []
    const full = join(directory, entry.name)
    if (entry.isSymbolicLink()) return [full]
    return entry.isDirectory() ? filesUnder(full) : [full]
  })
}

const files = filesUnder(root)
const textFiles = files.filter((file) => !['.zip', '.png', '.jpg', '.jpeg', '.gif', '.woff', '.woff2'].includes(extname(file).toLowerCase()))
const combined = textFiles.map((file) => readFileSync(file, 'utf8')).join('\n')

test('contains no symlinks, caches, binaries, or source maps', () => {
  const forbiddenNames = /(?:^|[\\/])(?:\.git|node_modules|__pycache__|\.env|coverage|tmp)(?:[\\/]|$)|\.(?:map|log|tmp|bak)$/iu
  for (const file of files) {
    const relativePath = relative(root, file)
    assert.equal(lstatSync(file).isSymbolicLink(), false, `symlink: ${relativePath}`)
    assert.equal(forbiddenNames.test(relativePath), false, `forbidden file: ${relativePath}`)
  }
})

test('runtime scripts contain no network, dynamic execution, subprocess, or file I/O APIs', () => {
  for (const name of ['normalize-input.js', 'validate-fields.js', 'format-citation.js']) {
    const text = readFileSync(join(root, 'scripts', name), 'utf8')
    assert.doesNotMatch(text, /\bfetch\s*\(|XMLHttpRequest|node:https|node:http|https\.request|http\.request/u)
    assert.doesNotMatch(text, /\beval\s*\(|new\s+Function|node:child_process|execFile|spawn\s*\(/u)
    assert.doesNotMatch(text, /node:fs|readFile|writeFile|createWriteStream/u)
  }
})

test('contains no credential shapes, private keys, email addresses, or local absolute paths', () => {
  const secretPatterns = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
    /\bghp_[A-Za-z0-9]{20,}\b/u,
    /\bsk-[A-Za-z0-9_-]{20,}\b/u,
    /\b(?:password|api[_-]?key|token)\s*[:=]\s*["'][^"']{8,}["']/iu,
    /\b[A-Z]:\\Users\\/u,
    /\/(?:Users|home)\/[A-Za-z0-9._-]+\//u,
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu,
  ]
  for (const pattern of secretPatterns) assert.doesNotMatch(combined, pattern)
})

test('contains no user-specific research vocabulary or private archival pattern', () => {
  const banned = ['Tan' + 'istry', 'Gavel' + 'kind', 'Brehon' + ' law', 'John' + ' Davies', 'Edmund' + ' Spenser', '爱' + '尔兰', 'SP' + ' 63']
  for (const value of banned) assert.equal(combined.toLowerCase().includes(value.toLowerCase()), false, value)
})
