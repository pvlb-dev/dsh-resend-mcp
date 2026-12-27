import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { PRESETS } from '../lib/selection.js'

/**
 * Extract the JSON object assigned to PRESET_TOOLS inside the browser half.
 * The client bundle has no build step, so the table is embedded as a JSON
 * literal between two markers; this keeps it honest against the host presets.
 *
 * @returns {object} the parsed table.
 */
function readClientPresetTools() {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('const PRESET_TOOLS = {')
  assert.notEqual(start, -1, 'client.js has no PRESET_TOOLS table')
  const open = source.indexOf('{', start)
  let depth = 0
  let end = -1
  for (let index = open; index < source.length; index += 1) {
    const char = source[index]
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) {
        end = index
        break
      }
    }
  }
  assert.notEqual(end, -1, 'client.js PRESET_TOOLS table is not closed')
  const text = source.slice(open, end + 1)
  assert.match(source.slice(end, end + 200), /\/\/ --- end preset tool inventory/, 'missing end marker')
  return JSON.parse(text)
}

test('the settings page lists the same curated tools as lib/selection.js', () => {
  const listed = readClientPresetTools()
  assert.deepEqual(Object.keys(listed).sort(), ['inbox', 'minimal', 'sending'])
  for (const name of ['minimal', 'sending', 'inbox']) {
    assert.deepEqual(listed[name], [...PRESETS[name]], `client.js preset "${name}" drifted from lib/selection.js`)
  }
})

test('curated presets in lib/selection.js have no wildcard patterns', () => {
  for (const name of ['minimal', 'sending', 'inbox']) {
    assert.ok(PRESETS[name].every((pattern) => pattern !== '*' && !pattern.includes('*')))
  }
})
