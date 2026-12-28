import type { UpdateInfo } from 'builder-util-runtime'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Divider,
  ScrollArea
} from '@cherrystudio/ui'
import { loggerService } from '@logger'
import { useAppUpdateState } from '@renderer/hooks/useAppUpdateState'
import { createPopup, type PopupInjectedProps } from '@renderer/services/popup'

import { UpgradeReleaseNotes } from './UpgradeReleaseNotes'

const logger = loggerService.withContext('UpdateDialog')

interface ShowParams {
  releaseInfo: UpdateInfo | null
}

type Props = ShowParams & PopupInjectedProps<Record<string, never>>

const PopupContainer: React.FC<Props> = ({ releaseInfo, open, resolve }) => {
  const { t } = useTranslation()
  const { updateAppUpdateState } = useAppUpdateState()
  useEffect(() => {
    if (releaseInfo) {
      logger.info('Update dialog opened', { version: releaseInfo.version })
    }
  }, [releaseInfo])

  const onCancel = () => {
    updateAppUpdateState({ manualCheck: false })
    resolve({})
  }

  const onIgnore = () => {
    updateAppUpdateState({ ignore: true, manualCheck: false })
    resolve({})
  }

  const onOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      onCancel()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_auto_minmax(0,1fr)_auto_auto] sm:max-w-[720px]">
        <DialogHeader className="pr-8">
          <DialogTitle>{t('update.title')}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {t('settings.about.updateAvailable', { version: releaseInfo?.version || '' })}
          </p>
        </DialogHeader>
        <Divider className="my-0" />
        <ScrollArea
          contentProps={{ className: 'pr-2' }}
          viewportProps={{ className: 'overflow-x-hidden' }}
          className="min-h-0 max-h-96">
          {releaseInfo ? <UpgradeReleaseNotes releaseInfo={releaseInfo} /> : t('update.noReleaseNotes')}
        </ScrollArea>
        <Divider className="my-0" />
        <DialogFooter>
          <Button variant="outline" onClick={onIgnore}>
            {t('update.later')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const UpdateDialogPopup = createPopup<ShowParams, Record<string, never>>(PopupContainer, { dismissResult: {} })

export default UpdateDialogPopup
