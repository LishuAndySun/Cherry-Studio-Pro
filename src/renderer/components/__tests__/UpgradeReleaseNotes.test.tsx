import { render, screen } from '@testing-library/react'
import type { UpdateInfo } from 'builder-util-runtime'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'zh-CN' } }) }))
vi.mock('../ReleaseNotes', () => ({ ReleaseNotes: ({ content }: { content: string }) => <div>{content}</div> }))
import { UpgradeReleaseNotes } from '../UpgradeReleaseNotes'

const release: UpdateInfo = { version: '1.0.1', files: [], path: '', sha512: '', releaseDate: '2026-01-01' }
describe('CSP update release information', () => {
  it('shows localized notes from the current release', () => {
    render(
      <UpgradeReleaseNotes
        releaseInfo={{ ...release, releaseNotes: '<!--LANG:en-->English<!--LANG:zh-CN-->中文<!--LANG:END-->' }}
      />
    )
    expect(screen.getByText('中文')).toBeTruthy()
    expect(screen.queryByText('English')).toBeNull()
  })
  it('shows a clear empty state when the release has no notes', () => {
    render(<UpgradeReleaseNotes releaseInfo={release} />)
    expect(screen.getByText('update.noReleaseNotes')).toBeTruthy()
  })
})
