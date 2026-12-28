import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), broadcast: vi.fn(), version: '1.0.0' as string | null }))
vi.mock('../../../../resources/csp-release.json', () => ({
  default: {
    get version() {
      return mocks.version
    }
  }
}))
vi.mock('electron', () => ({ app: { isPackaged: false }, net: { fetch: mocks.fetch } }))
vi.mock('@application', () => ({ application: { get: () => ({ broadcastToType: mocks.broadcast }) } }))
vi.mock('@logger', () => ({ loggerService: { withContext: () => ({ warn: vi.fn() }) } }))
vi.mock('@main/core/lifecycle', () => ({
  BaseService: class {},
  DependsOn: () => () => {},
  Injectable: () => () => {},
  Phase: { WhenReady: 1 },
  ServicePhase: () => () => {}
}))

import { AppUpdaterService, parseStableRelease, RELEASE_HISTORY_URL } from '../AppUpdaterService'

const stable = {
  tag_name: 'v1.1.0',
  prerelease: false,
  draft: false,
  published_at: '2026-01-01T00:00:00Z',
  body: 'CSP notes'
}

describe('CSP check-only updater', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.version = '1.0.0'
    mocks.fetch.mockImplementation(async () => Response.json(stable))
  })

  it('checks only the CSP release API and emits release information', async () => {
    const service = new AppUpdaterService()
    expect(await service.queryUpdateAvailability()).toEqual({
      status: 'available',
      currentVersion: '1.0.0',
      version: '1.1.0'
    })
    await service.checkForUpdates()
    expect(mocks.fetch).toHaveBeenCalledWith(RELEASE_HISTORY_URL, expect.objectContaining({ redirect: 'error' }))
    expect(mocks.broadcast).toHaveBeenCalledWith(
      expect.anything(),
      'app.updater.available',
      expect.objectContaining({ version: '1.1.0', releaseNotes: 'CSP notes' })
    )
    expect(service).not.toHaveProperty('quitAndInstall')
  })

  it.each([
    { ...stable, prerelease: true },
    { ...stable, draft: true },
    { ...stable, tag_name: 'v1.1.0-rc.1' },
    { ...stable, tag_name: 'A0.0.1' }
  ])('rejects non-stable metadata %#', (value) => {
    expect(parseStableRelease(value)).toBeNull()
  })

  it('reports unknown for an unavailable feed or unidentified CSP build', async () => {
    const service = new AppUpdaterService()
    mocks.fetch.mockRejectedValueOnce(new Error('offline'))
    expect(await service.queryUpdateAvailability()).toEqual({ status: 'unknown' })
    mocks.version = null
    expect(await service.queryUpdateAvailability()).toEqual({ status: 'unknown' })
    await service.checkForUpdates()
    expect(mocks.broadcast).toHaveBeenCalledWith(
      expect.anything(),
      'app.updater.error',
      expect.objectContaining({ message: 'CSP release availability unknown' })
    )
  })

  it('never reads an oversized metadata body', async () => {
    const text = vi.fn()
    mocks.fetch.mockResolvedValue({ ok: true, headers: new Headers({ 'content-length': '1048577' }), text })
    expect(await new AppUpdaterService().queryUpdateAvailability()).toEqual({ status: 'unknown' })
    expect(text).not.toHaveBeenCalled()
  })
})
