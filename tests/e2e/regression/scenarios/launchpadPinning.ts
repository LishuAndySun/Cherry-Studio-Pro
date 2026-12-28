import { writeFile } from 'node:fs/promises'

import { expect, type Page, type TestInfo } from '@playwright/test'

import { getSensitiveConfigValues } from '../../../../scripts/e2e/regression/config'
import { captureMaskedScreenshot } from '../../../../scripts/e2e/regression/screenshotEvidence'
import { openNewChat } from '../helpers/navigation'
import type { RegressionApp } from '../RegressionApp'

export async function launchpadPinning(app: RegressionApp, initialPage: Page, testInfo: TestInfo): Promise<void> {
  let page = initialPage
  const chat = () => page.locator('[data-ui~="chat.view"]:visible').first()
  for (const path of ['/app/launchpad', '/app/release-notes']) {
    await page.evaluate((route) => window.api.ipcApi.request('navigation.open_route_in_main', { path: route }), path)
    await expect(chat()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Apps', exact: true })).toHaveCount(0)
  }
  await openNewChat(page)
  await expect(chat()).toBeVisible()
  page = await app.restart()
  await expect(chat()).toBeVisible()
  const path = testInfo.outputPath('MP-130-legacy-redirects.png')
  await writeFile(path, await captureMaskedScreenshot(page, getSensitiveConfigValues()))
  await testInfo.attach('legacy routes and restored Chat', { path, contentType: 'image/png' })
}
