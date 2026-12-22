import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { isRetiredModelOrProvider } from '../utils/retired'

describe('retired integrations', () => {
  it.each(['anthropic', 'claude-code', 'claude-opus-4-7'])('recognizes archived identifier %s', (id) =>
    expect(isRetiredModelOrProvider(id)).toBe(true)
  )

  it.each(['gemini', 'us.amazon.nova-pro-v1:0', 'unrelated-claudette', 'notanthropic'])(
    'keeps unrelated identifiers in %s',
    (id) => expect(isRetiredModelOrProvider(id)).toBe(false)
  )

  it.each(['models', 'provider-models', 'providers'])('excludes retired entries from %s', (name) => {
    const data = readFileSync(join(__dirname, '../../data', `${name}.json`), 'utf8')
    expect(data).not.toMatch(/anthropic|claude/i)
  })
})
