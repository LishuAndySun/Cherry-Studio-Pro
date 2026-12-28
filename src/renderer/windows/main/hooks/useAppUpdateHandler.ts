import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { loggerService } from '@logger'
import { useAppUpdateState } from '@renderer/hooks/useAppUpdateState'
import { ipcApi, useIpcOn } from '@renderer/ipc'
import { popup } from '@renderer/services/popup'
import { toast } from '@renderer/services/toast'
import type { CacheAppUpdateState } from '@shared/data/cache/cacheValueTypes'

const logger = loggerService.withContext('useAppUpdateHandler')

// Canonical manual download offered when the managed feed withholds the
// install's version. Mirrors the Releases link on the About settings page.
const GITHUB_RELEASES_URL = 'https://github.com/LishuAndySun/Cherry-Studio-Pro/releases'

/** Map updater failures to i18n keys. Never surface the raw HTTP body. */
export function getManualUpdateErrorMessageKey(
  error: { message?: string } | null | undefined
): NonNullable<CacheAppUpdateState['lastErrorKey']> {
  const message = error?.message ?? ''
  if (message === 'CSP release availability unknown') return 'settings.about.updateStatusUnknown'
  if (isUnpublishedReleaseError(message)) {
    return 'settings.about.updateNotPublished'
  }
  return 'settings.about.updateError'
}

function isUnpublishedReleaseError(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('not_published') || (/\b503\b/.test(message) && /latest\.yml|httperror|http error/i.test(message))
  )
}

// Main-only IPC->notification subscriber (twin of useStorageMonitorNotification):
// maps updater IPC events onto toasts, notifications, and the update dialog.
//
// Intentionally a React hook, not a service: service-ification was considered and
// rejected — it depends on React-visible state (useAppUpdateState cache, toast/popup)
// and manages its own effect cleanup, and the renderer has no service lifecycle
// container, so a service would only add manual start/stop wiring for no gain.
export function useAppUpdateHandler() {
  const { t } = useTranslation()
  const { appUpdateState, updateAppUpdateState } = useAppUpdateState()
  const manualCheckRef = useRef(appUpdateState.manualCheck)

  // Keep ref in sync with current state
  useEffect(() => {
    manualCheckRef.current = appUpdateState.manualCheck
  }, [appUpdateState.manualCheck])

  useIpcOn('app.updater.not_available', (payload) => {
    updateAppUpdateState({ checking: false, manualCheck: false, available: false, info: null, lastErrorKey: null })
    // Only surface the result for a user-initiated check.
    if (!manualCheckRef.current) return
    // A withheld feed (withdrawn, staged, or stale target) is not "up to date":
    // explain and offer the canonical manual download instead of the latest-version toast.
    if (!(payload?.isCurrent ?? true)) {
      void popup
        .confirm({
          title: t('settings.about.updateError'),
          content: t('settings.about.updateNotPublished'),
          okText: t('settings.about.releases.button'),
          cancelText: t('common.cancel'),
          icon: null
        })
        .then((openReleases) => {
          if (openReleases) {
            void ipcApi.request('system.shell.open_website', GITHUB_RELEASES_URL).catch((error: unknown) => {
              logger.error('Failed to open releases page', error as Error)
            })
          }
        })
      return
    }
    toast.success(t('settings.about.updateNotAvailable'))
  })

  useIpcOn('app.updater.available', (releaseInfo) => {
    updateAppUpdateState({
      checking: false,
      downloading: false,
      manualCheck: false,
      info: releaseInfo,
      available: true,
      lastErrorKey: null
    })
    if (manualCheckRef.current) {
      import('@renderer/components/UpdateDialogPopup')
        .then(({ default: UpdateDialogPopup }) => UpdateDialogPopup.show({ releaseInfo }))
        .catch((error) => logger.error('Failed to show CSP release information', error as Error))
    }
  })

  useIpcOn('app.updater.error', (error) => {
    updateAppUpdateState({
      checking: false,
      downloading: false,
      downloadProgress: 0,
      manualCheck: false,
      available: false,
      info: null,
      lastErrorKey: getManualUpdateErrorMessageKey(error)
    })
    // AppUpdaterService swallows updater failures after broadcasting UpdateError, so
    // AboutSettings.onCheckUpdate never sees them — surface it here for manual checks.
    if (manualCheckRef.current) {
      void popup.info({
        title: t('settings.about.updateError'),
        content: t(getManualUpdateErrorMessageKey(error)),
        icon: null
      })
    }
  })
}
