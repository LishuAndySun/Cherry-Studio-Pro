import { describe, expect, it } from 'vitest'

import { parseStableRelease } from '../AppUpdaterService'

describe('CSP release metadata validation', () => {
  const base = { prerelease: false, draft: false, published_at: '2026-01-01T00:00:00Z', body: '' }
  it('accepts only stable semver tags with complete metadata', () => {
    expect(parseStableRelease({ ...base, tag_name: 'v1.2.3' })).toMatchObject({ version: '1.2.3' })
    for (const tag of ['A0.0.1', '1.2.3-beta.1', '', 'not-a-version']) {
      expect(parseStableRelease({ ...base, tag_name: tag })).toBeNull()
    }
    expect(parseStableRelease({ ...base, tag_name: 'v1.2.3', prerelease: true })).toBeNull()
    expect(parseStableRelease({ ...base, tag_name: 'v1.2.3', draft: true })).toBeNull()
    expect(parseStableRelease({ ...base, tag_name: 'v1.2.3', published_at: 'invalid' })).toBeNull()
  })
})
