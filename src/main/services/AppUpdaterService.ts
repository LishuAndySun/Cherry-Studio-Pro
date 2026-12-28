import { app, net } from 'electron'
import semver from 'semver'

import { application } from '@application'
import { loggerService } from '@logger'
import { BaseService, DependsOn, Injectable, Phase, ServicePhase } from '@main/core/lifecycle'
import { WindowType } from '@main/core/window/types'
import { isStableReleaseVersion } from '@shared/utils/releaseNotes'

import cspRelease from '../../../resources/csp-release.json'

const logger = loggerService.withContext('AppUpdaterService')
export const RELEASE_HISTORY_URL = 'https://api.github.com/repos/LishuAndySun/Cherry-Studio-Pro/releases/latest'
const SCHEDULE_ID = 'app-updater:auto-check'
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000
const MAX_METADATA_BYTES = 1024 * 1024

type StableRelease = { version: string; releaseNotes: string; releaseDate: string }
type Availability =
  | { status: 'unknown' }
  | { status: 'current'; currentVersion: string }
  | { status: 'available'; currentVersion: string; version: string }

export function parseStableRelease(value: unknown): StableRelease | null {
  if (!value || typeof value !== 'object') return null
  const release = value as Record<string, unknown>
  if (release.prerelease !== false || release.draft !== false || typeof release.tag_name !== 'string') return null
  const version = semver.valid(release.tag_name)
  if (!version || semver.prerelease(version)) return null
  if (typeof release.published_at !== 'string' || !Number.isFinite(Date.parse(release.published_at))) return null
  if (release.body !== null && typeof release.body !== 'string') return null
  return { version, releaseNotes: release.body ?? '', releaseDate: release.published_at }
}

@Injectable('AppUpdaterService')
@ServicePhase(Phase.WhenReady)
@DependsOn(['WindowManager', 'SchedulerService'])
export class AppUpdaterService extends BaseService {
  protected async onInit(): Promise<void> {
    this.registerDisposable(() => application.get('SchedulerService').unregister(SCHEDULE_ID))
  }

  protected async onAllReady(): Promise<void> {
    if (app.isPackaged) this.schedule(5_000)
  }

  private schedule(delay: number): void {
    application
      .get('SchedulerService')
      .registerSchedule(SCHEDULE_ID, { kind: 'once', at: Date.now() + delay }, async () => {
        try {
          if (application.get('PreferenceService').get('app.dist.auto_update.enabled')) await this.checkForUpdates()
        } finally {
          this.schedule(CHECK_INTERVAL_MS)
        }
      })
  }

  private async readLatest(): Promise<StableRelease | null> {
    try {
      const response = await net.fetch(RELEASE_HISTORY_URL, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Cherry-Studio-Pro' },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000)
      })
      if (!response.ok || Number(response.headers.get('content-length')) > MAX_METADATA_BYTES) return null
      const text = await response.text()
      if (Buffer.byteLength(text, 'utf8') > MAX_METADATA_BYTES) return null
      return parseStableRelease(JSON.parse(text))
    } catch (error) {
      logger.warn('CSP release metadata unavailable', error as Error)
      return null
    }
  }

  private currentVersion(): string | null {
    const version: unknown = cspRelease.version
    return typeof version === 'string' && isStableReleaseVersion(version) ? version : null
  }

  public async queryUpdateAvailability(): Promise<Availability> {
    const [release, currentVersion] = await Promise.all([this.readLatest(), Promise.resolve(this.currentVersion())])
    if (!release || !currentVersion) return { status: 'unknown' }
    return semver.gt(release.version, currentVersion)
      ? { status: 'available', currentVersion, version: release.version }
      : { status: 'current', currentVersion }
  }

  public async checkForUpdates(): Promise<void> {
    const release = await this.readLatest()
    const currentVersion = this.currentVersion()
    if (!release || !currentVersion) {
      application
        .get('IpcApiService')
        .broadcastToType(WindowType.Main, 'app.updater.error', new Error('CSP release availability unknown'))
      return
    }
    if (semver.gt(release.version, currentVersion)) {
      application.get('IpcApiService').broadcastToType(WindowType.Main, 'app.updater.available', {
        version: release.version,
        releaseNotes: release.releaseNotes,
        releaseDate: release.releaseDate,
        files: [],
        path: '',
        sha512: ''
      })
    } else {
      application
        .get('IpcApiService')
        .broadcastToType(WindowType.Main, 'app.updater.not_available', { isCurrent: true })
    }
  }
}
