import type { UpdateInfo } from 'builder-util-runtime'
import { useTranslation } from 'react-i18next'

import { localizeReleaseNotes } from '@shared/utils/releaseNotes'

import { ReleaseNotes } from './ReleaseNotes'

export function UpgradeReleaseNotes({ releaseInfo }: { releaseInfo: UpdateInfo }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  const notes = releaseInfo.releaseNotes
  const content =
    typeof notes === 'string'
      ? localizeReleaseNotes(notes, language)
      : notes
          ?.map(({ note }) => note && localizeReleaseNotes(note, language))
          .filter(Boolean)
          .join('\n\n')
  return <ReleaseNotes content={content || t('update.noReleaseNotes')} />
}
