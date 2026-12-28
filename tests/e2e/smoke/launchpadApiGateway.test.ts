import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'

import type { Locator, Page } from '@playwright/test'

import uiLocale from '../../../src/renderer/i18n/locales/en-us.json'
import { ThemeMode } from '../../../src/shared/data/preference/preferenceTypes'
import { LATEST_PRIVACY_POLICY_VERSION } from '../../../src/shared/utils/constants'
import { expect, test } from './fixtures/electron.fixture'
import { uiLocator } from './utils/uiLocator'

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

const copyBaseUrlName = `${uiLocale['common.copy']} · ${uiLocale['settings.models.base_url']}`

async function openGateway(page: Page) {
  await page.evaluate(() => window.api.ipcApi.request('navigation.open_route_in_main', { path: '/app/api-gateway' }))
  await expect(uiLocator(page, 'api-gateway.panel').filter({ visible: true })).toBeVisible()
}

test('gateway and device connections remain accessible', async ({ mainWindow: page }) => {
  await prepare(page)
  await openGateway(page)
  const view = uiLocator(page, 'api-gateway.view').filter({ visible: true })
  const panel = uiLocator(view, 'api-gateway.panel')
  await expect(panel).toBeVisible()
  await expect(panel.getByText(uiLocale['apiGateway.status.stopped'], { exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: uiLocale['apiGateway.actions.start'], exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: copyBaseUrlName, exact: true })).toBeVisible()
  await expect(panel.getByRole('switch', { name: uiLocale['apiGateway.connections.lan'] })).not.toBeChecked()

  await page.evaluate(() => window.api.ipcApi.request('navigation.open_route_in_main', { path: '/settings' }))
  await uiLocator(page, 'settings.navigation')
    .getByRole('button', { name: uiLocale['apiGateway.title'], exact: true })
    .click()
  const settingsPanel = uiLocator(uiLocator(page, 'settings.content'), 'api-gateway.panel')
  await expect(settingsPanel).toBeVisible()
  await expect(settingsPanel.getByText(uiLocale['apiGateway.status.stopped'], { exact: true })).toBeVisible()
  await expect(
    settingsPanel.getByRole('button', { name: uiLocale['apiGateway.actions.start'], exact: true })
  ).toBeVisible()

  await uiLocator(page, 'settings.navigation')
    .getByRole('button', { name: uiLocale['deviceConnections.title'], exact: true })
    .click()
  await expect(
    uiLocator(page, 'settings.content').getByRole('heading', { name: uiLocale['deviceConnections.title'], exact: true })
  ).toBeVisible()
  // The gateway action only exists on the connect step.
  await uiLocator(page, 'settings.content')
    .getByRole('button', { name: uiLocale['deviceConnections.guide.continue'] })
    .click()
  await uiLocator(page, 'settings.content')
    .getByRole('combobox', { name: uiLocale['deviceConnections.relay.method'], exact: true })
    .click()
  await page.getByRole('option', { name: uiLocale['deviceConnections.relay.customize'], exact: true }).click()
  await uiLocator(page, 'settings.content')
    .getByRole('radio', { name: uiLocale['deviceConnections.lan.title'], exact: true })
    .click()
  await uiLocator(page, 'settings.content')
    .getByRole('button', { name: uiLocale['deviceConnections.lan.enable'], exact: true })
    .click()
  await expect(
    uiLocator(page, 'settings.content').getByRole('button', {
      name: uiLocale['deviceConnections.setup.scan_action'],
      exact: true
    })
  ).toBeVisible()
  await openGateway(page)
  await expect(settingsPanel).toBeVisible()
  await expect(settingsPanel.getByText(uiLocale['apiGateway.status.running'], { exact: true })).toBeVisible()
})

async function expectLanContrast(panel: Locator) {
  const name = uiLocale['apiGateway.connections.lan']
  await expect(panel.getByRole('switch', { name })).toBeDisabled()
  const label = panel.getByText(name, { exact: true })
  await expect(label).toBeVisible()
  const sample = await label.evaluate((element) => {
    const context = new OffscreenCanvas(1, 1).getContext('2d')!
    const paint = (color: string) => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
    }
    const pixel = () => [...context.getImageData(0, 0, 1, 1).data]
    // Composite transparent rows over the actual shell surface.
    const layers: string[] = []
    for (let node: Element | null = element; node; node = node.parentElement) {
      layers.push(getComputedStyle(node).backgroundColor)
    }
    layers.reverse().forEach(paint)
    const background = pixel()
    paint(getComputedStyle(element).color)
    const foreground = pixel()
    const luminance = (color: number[]) => {
      const [r, g, b] = color.map((channel) => {
        const value = channel / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const a = luminance(foreground)
    const b = luminance(background)
    return { foreground, background, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) }
  })
  expect(sample.background[3]).toBe(255)
  expect(sample.ratio, JSON.stringify(sample)).toBeGreaterThanOrEqual(4.5)
}

test('gateway starts and stops and stays usable in a narrow dark window', async ({
  mainWindow: page,
  electronApp
}, testInfo) => {
  await prepare(page)
  await page.evaluate(
    (theme) => window.api.preference.setMultiple({ 'ui.theme_mode': theme, 'ui.window_style': 'opaque' }),
    ThemeMode.light
  )
  await page.setViewportSize({ width: 800, height: 500 })
  await openGateway(page)
  const panel = uiLocator(page, 'api-gateway.panel').filter({ visible: true })
  await expect(panel).toBeVisible()
  await expect(page.locator('body')).toHaveClass(/light/)
  await expectLanContrast(panel)
  const available = createServer().listen(0, '127.0.0.1')
  await once(available, 'listening')
  const port = (available.address() as AddressInfo).port
  await new Promise<void>((resolve, reject) => available.close((error) => (error ? reject(error) : resolve())))
  const portField = panel.getByRole('spinbutton', { name: uiLocale['apiGateway.fields.port.label'], exact: true })
  await portField.fill(String(port))
  await portField.blur()
  const url = `http://127.0.0.1:${port}`
  await expect(panel.getByText(`${url}/v1/chat/completions`, { exact: true })).toBeVisible()
  await panel.getByRole('button', { name: uiLocale['apiGateway.actions.start'], exact: true }).click()
  await expect(panel.getByText(uiLocale['apiGateway.status.running'], { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 460, height: 500 })
  const copyBaseUrl = panel.getByRole('button', { name: copyBaseUrlName, exact: true })
  await expect(copyBaseUrl).toBeVisible()
  await copyBaseUrl.click()
  await expect.poll(() => electronApp.evaluate(({ clipboard }) => clipboard.readText())).toBe(`${url}/v1`)
  expect((await fetch(`${url}/v1/models`, { signal: AbortSignal.timeout(5000) })).status).toBe(200)
  await panel.getByRole('button', { name: uiLocale['apiGateway.actions.stop'], exact: true }).click()
  await expect(panel.getByText(uiLocale['apiGateway.status.stopped'], { exact: true })).toBeVisible()
  await expect(fetch(`${url}/health`, { signal: AbortSignal.timeout(5000) })).rejects.toThrow()
  await page.evaluate((theme) => window.api.preference.set('ui.theme_mode', theme), ThemeMode.dark)
  await page.setViewportSize({ width: 460, height: 500 })
  await page.reload()
  await waitForShell(page)
  await openGateway(page)
  await expect(page.locator('body')).toHaveClass(/dark/)
  await expectLanContrast(panel)
  const darkPort = uiLocator(page, 'api-gateway.panel')
    .filter({ visible: true })
    .getByRole('spinbutton', { name: uiLocale['apiGateway.fields.port.label'], exact: true })
  await darkPort.scrollIntoViewIfNeeded()
  await expect(darkPort).toHaveValue(String(port))
  const screenshot = testInfo.outputPath('dark.png')
  await page.screenshot({ path: screenshot })
  await testInfo.attach('dark', { path: screenshot, contentType: 'image/png' })
})

test('Spanish gateway remains accessible', async ({ mainWindow: page }) => {
  await prepare(page)
  await page.evaluate(() => window.api.preference.set('app.language', 'es-ES'))
  await page.reload()
  await waitForShell(page)
  await openGateway(page)
  await expect(uiLocator(page, 'api-gateway.panel').filter({ visible: true })).toBeVisible()
})
