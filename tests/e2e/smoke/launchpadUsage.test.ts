import type { Page } from '@playwright/test'

import { ThemeMode } from '../../../src/shared/data/preference/preferenceTypes'
import { LATEST_PRIVACY_POLICY_VERSION } from '../../../src/shared/utils/constants'
import { expect, test } from './fixtures/electron.fixture'
import { uiLocator } from './utils/uiLocator'

const usageOverview = (page: Page) => uiLocator(page, 'settings.content').locator('#setting-usage-overview:visible')

async function waitForShell(page: Page) {
  await expect(uiLocator(page, 'app.content').first()).toBeVisible({ timeout: 60000 })
}

async function prepare(page: Page) {
  await page.waitForFunction(() => Boolean(window.api?.preference))
  await page.evaluate(async (version) => {
    await window.api.preference.setMultiple({
      'app.language': 'en-US',
      'app.onboarding.provider_setup.status': 'skipped',
      'app.privacy.policy_version': version
    })
  }, LATEST_PRIVACY_POLICY_VERSION)
  await page.reload()
  await waitForShell(page)
}

test('legacy Launchpad redirects to Chat and usage opens from its route', async ({ mainWindow: page }) => {
  await prepare(page)
  await page.evaluate(() => window.api.ipcApi.request('navigation.open_route_in_main', { path: '/app/launchpad' }))
  await expect(uiLocator(page, 'chat.view').filter({ visible: true }).first()).toBeVisible()
  await page.evaluate(() => window.api.ipcApi.request('navigation.open_route_in_main', { path: '/app/usage' }))
  await expect(usageOverview(page)).toBeVisible()
})

test('usage page renders in Settings across light and dark themes', async ({ mainWindow: page }, testInfo) => {
  await prepare(page)

  await page.evaluate((theme) => window.api.preference.set('ui.theme_mode', theme), ThemeMode.dark)
  await page.reload()
  await waitForShell(page)
  await page.evaluate(() => window.api.ipcApi.request('navigation.open_route_in_main', { path: '/settings/usage' }))
  await expect(usageOverview(page)).toBeVisible()
  await expect(page.locator('body')).toHaveClass(/dark/)
  const darkScreenshot = testInfo.outputPath('usage-dark.png')
  await page.screenshot({ path: darkScreenshot })
  await testInfo.attach('usage-dark', { path: darkScreenshot, contentType: 'image/png' })

  await page.evaluate((theme) => window.api.preference.set('ui.theme_mode', theme), ThemeMode.light)
  await page.reload()
  await waitForShell(page)
  await page.evaluate(() => window.api.ipcApi.request('navigation.open_route_in_main', { path: '/settings/usage' }))
  await expect(usageOverview(page)).toBeVisible()
  await expect(page.locator('body')).toHaveClass(/light/)
  const lightScreenshot = testInfo.outputPath('usage-light.png')
  await page.screenshot({ path: lightScreenshot })
  await testInfo.attach('usage-light', { path: lightScreenshot, contentType: 'image/png' })
})
