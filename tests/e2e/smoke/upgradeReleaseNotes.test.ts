import en from '../../../src/renderer/i18n/locales/en-us.json'
import { IpcChannel } from '../../../src/shared/IpcChannel'
import { LATEST_PRIVACY_POLICY_VERSION } from '../../../src/shared/utils/constants'
import { expect, test } from './fixtures/electron.fixture'
import { openSettings } from './utils/navigation'

test('shows CSP release information without offering an in-app installation', async ({ electronApp, mainWindow }) => {
  await mainWindow.evaluate(async (policy) => {
    await window.api.preference.set('app.privacy.policy_version', policy)
    await window.api.preference.set('app.onboarding.provider_setup.status', 'skipped')
    await window.api.preference.set('app.language', 'en-US')
  }, LATEST_PRIVACY_POLICY_VERSION)
  await mainWindow.reload()
  await openSettings(mainWindow)
  const settings = mainWindow.locator('[data-ui~="settings.view"]').filter({ visible: true })
  await settings
    .locator('[data-ui~="settings.navigation"]')
    .getByRole('button', { name: en['settings.about.label'], exact: true })
    .click()
  const info = {
    version: '1.2.3',
    releaseDate: '2026-12-25',
    files: [],
    path: '',
    sha512: '',
    releaseNotes: 'CSP release verification notes'
  }
  await electronApp.evaluate(
    ({ BrowserWindow }, { channel, info }) => {
      const window = BrowserWindow.getAllWindows().find((candidate) => candidate.getTitle() === 'Cherry Studio')!
      window.webContents.send(channel, 'app.updater.available', info)
    },
    { channel: IpcChannel.IpcApi_Event, info }
  )
  await expect(settings.getByText('CSP release verification notes')).toBeVisible()
  await expect(settings.getByRole('button', { name: en['update.install'], exact: true })).toHaveCount(0)
})
