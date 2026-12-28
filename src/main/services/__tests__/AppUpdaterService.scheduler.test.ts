import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  schedule: vi.fn(),
  unregister: vi.fn(),
  fetch: vi.fn(),
  enabled: true,
  broadcast: vi.fn()
}))
vi.mock('electron', () => ({ app: { isPackaged: true }, net: { fetch: mocks.fetch } }))
vi.mock('@application', () => ({
  application: {
    get: (name: string) => {
      if (name === 'SchedulerService') return { registerSchedule: mocks.schedule, unregister: mocks.unregister }
      if (name === 'PreferenceService') return { get: () => mocks.enabled }
      return { broadcastToType: mocks.broadcast }
    }
  }
}))
vi.mock('@logger', () => ({ loggerService: { withContext: () => ({ warn: vi.fn() }) } }))
vi.mock('@main/core/lifecycle', () => ({
  BaseService: class {
    registerDisposable(fn: () => void) {
      this.dispose = fn
    }
    dispose = () => {}
  },
  DependsOn: () => () => {},
  Injectable: () => () => {},
  Phase: { WhenReady: 1 },
  ServicePhase: () => () => {}
}))

import { AppUpdaterService } from '../AppUpdaterService'

describe('CSP update check scheduling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.enabled = true
    mocks.fetch.mockRejectedValue(new Error('offline'))
  })
  it('periodically checks the CSP feed when enabled and unregisters on stop', async () => {
    const service = new AppUpdaterService() as AppUpdaterService & {
      onInit(): Promise<void>
      onAllReady(): Promise<void>
      dispose(): void
    }
    await service.onInit()
    await service.onAllReady()
    expect(mocks.schedule).toHaveBeenCalledOnce()
    await mocks.schedule.mock.calls[0][2]()
    expect(mocks.fetch).toHaveBeenCalledOnce()
    expect(mocks.schedule).toHaveBeenCalledTimes(2)
    service.dispose()
    expect(mocks.unregister).toHaveBeenCalledWith('app-updater:auto-check')
  })
  it('does not contact the feed when automatic checks are disabled', async () => {
    mocks.enabled = false
    const service = new AppUpdaterService() as AppUpdaterService & { onAllReady(): Promise<void> }
    await service.onAllReady()
    await mocks.schedule.mock.calls[0][2]()
    expect(mocks.fetch).not.toHaveBeenCalled()
    expect(mocks.schedule).toHaveBeenCalledTimes(2)
  })
})
