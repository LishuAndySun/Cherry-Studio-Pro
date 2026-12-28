import type { AppUpdater } from 'electron-updater'
import { describe, expect, it, vi } from 'vitest'

import { LegacyBridgeInstaller } from '../legacyBridgeInstaller'

describe('CSP legacy upgrade policy', () => {
  it.each(['1.9.12', '2.2.2'] as const)('never downloads or installs the %s upstream bridge', (version) => {
    const updater = { checkForUpdates: vi.fn(), downloadUpdate: vi.fn(), quitAndInstall: vi.fn() }
    const createUpdater = vi.fn(() => updater as unknown as AppUpdater)
    const prepareProfile = vi.fn(() => () => {})
    const installer = new LegacyBridgeInstaller(version, createUpdater, vi.fn(), prepareProfile)
    expect(() => installer.start()).toThrow('disabled by CSP policy')
    expect(createUpdater).not.toHaveBeenCalled()
    expect(prepareProfile).not.toHaveBeenCalled()
    expect(updater.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.downloadUpdate).not.toHaveBeenCalled()
    expect(updater.quitAndInstall).not.toHaveBeenCalled()
  })
})
