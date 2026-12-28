import fs from 'node:fs'

import { app } from 'electron'
import {
  AppImageUpdater,
  type AppUpdater,
  DebUpdater,
  MacUpdater,
  NsisUpdater,
  PortableUpdater,
  RpmUpdater
} from 'electron-updater'
import type { AppAdapter } from 'electron-updater/out/AppAdapter'
import { parse } from 'yaml'

import { application } from '@application'
import { loggerService } from '@logger'
import { getLegacyProfilePaths } from '@main/core/paths/legacyProfilePaths'
import { getNormalizedExecutablePath, isUsableDataDir } from '@main/core/preboot/userDataLocation'
import { bootConfigService } from '@main/data/bootConfig'
import { getPackageEdition } from '@main/utils/appEdition'
import type { LegacyInstallState } from '@shared/types/legacyUpgrade'

import { createLegacyBridgeProvider } from './legacyBridgeProvider'
import {
  findLegacyBridgeTarget,
  getLegacyBridgeVersion,
  LEGACY_PREREQUISITE_VERSION,
  type LegacyBridgeTarget,
  type LegacyBridgeVersion,
  type LegacyLinuxPackageType
} from './legacyBridgeTarget'
import { isLegacyPortableDefaultProfile } from './legacyUpgrade'

const logger = loggerService.withContext('LegacyBridgeInstaller')

export function getLegacyLinuxPackageType(): LegacyLinuxPackageType | undefined {
  if (process.platform !== 'linux') return undefined
  if (process.env.APPIMAGE) return 'AppImage'
  try {
    const type = fs.readFileSync(application.getPath('app.extra_resources', 'package-type'), 'utf8').trim()
    return type === 'deb' || type === 'rpm' ? type : undefined
  } catch {
    return undefined
  }
}

export function getLegacyBridgeEligibility(profile: string): { prerequisite: boolean; target?: LegacyBridgeTarget } {
  let prerequisite = true
  try {
    const version = getLegacyBridgeVersion(
      fs.readFileSync(getLegacyProfilePaths(profile).version, 'utf8'),
      process.platform
    )
    if (!version) return { prerequisite }
    prerequisite = version === LEGACY_PREREQUISITE_VERSION
    if (!app.isPackaged || !isUsableDataDir(profile) || app.runningUnderARM64Translation) return { prerequisite }
    const portableDir = process.platform === 'win32' ? process.env.PORTABLE_EXECUTABLE_DIR : undefined
    const portable = portableDir !== undefined
    if (portable) {
      const executable = application.getPath('app.portable_executable')
      if (!executable) return { prerequisite }
      fs.accessSync(executable, fs.constants.R_OK | fs.constants.W_OK)
    }
    if (prerequisite && (!portableDir || !isLegacyPortableDefaultProfile(profile, portableDir))) {
      return { prerequisite }
    }
    const linuxPackageType = getLegacyLinuxPackageType()
    if (process.platform === 'linux') {
      if (!linuxPackageType) return { prerequisite: false }
      if (linuxPackageType === 'AppImage') fs.accessSync(process.env.APPIMAGE!, fs.constants.W_OK)
    }
    if (process.platform === 'win32' && !portable) {
      const config = parse(fs.readFileSync(application.getPath('app.extra_resources', 'app-update.yml'), 'utf8'))
      if (!config?.publisherName?.length) return { prerequisite: false }
    }
    return {
      prerequisite,
      target: findLegacyBridgeTarget(
        getPackageEdition(),
        process.platform,
        process.arch,
        linuxPackageType,
        portable,
        version
      )
    }
  } catch (error) {
    logger.warn('Automatic bridge installation unavailable', error as Error)
    return { prerequisite }
  }
}

export function createLegacyBridgeUpdater(target: LegacyBridgeTarget): AppUpdater {
  const cache = application.getPath('feature.legacy_upgrade.cache', target.version)
  const adapter: AppAdapter = {
    version: app.getVersion(),
    name: 'legacy-bridge',
    isPackaged: app.isPackaged,
    appUpdateConfigPath: application.getPath('app.extra_resources', 'app-update.yml'),
    userDataPath: cache,
    baseCachePath: cache,
    whenReady: () => app.whenReady(),
    relaunch: () => application.relaunch(),
    quit: () => {
      application.markQuitting()
      app.quit()
    },
    onQuit: () => {
      throw new Error('Bridge installation cannot register automatic on-quit installation')
    }
  }
  const options = createLegacyBridgeProvider(target)
  const updater =
    target.platform === 'darwin'
      ? new MacUpdater(options, adapter)
      : target.platform === 'win32'
        ? target.url.endsWith('-portable.exe')
          ? new PortableUpdater(options, adapter)
          : new NsisUpdater(options, adapter)
        : target.url.endsWith('.deb')
          ? new DebUpdater(options, adapter)
          : target.url.endsWith('.rpm')
            ? new RpmUpdater(options, adapter)
            : new AppImageUpdater(options, adapter)
  updater.logger = {
    info: (message) => logger.info(String(message)),
    warn: (message) => logger.warn(String(message)),
    error: (message) => logger.error(String(message)),
    debug: (message) => logger.debug(message)
  }
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = false
  updater.allowDowngrade = true
  updater.disableDifferentialDownload = true
  if (updater instanceof PortableUpdater) {
    updater.portableExecutable = application.getPath('app.portable_executable')
    updater.portableSha512 = target.sha512
  }
  if (updater instanceof NsisUpdater && !(updater instanceof PortableUpdater))
    updater.installDirectory = application.getPath('app.install')
  return updater
}

export function prepareLegacyBridgeProfile(profile: string): () => void {
  if (!isUsableDataDir(profile)) throw new Error('Migration data directory is unavailable')
  const executable = getNormalizedExecutablePath()
  const previous = bootConfigService.get('app.user_data_path')
  if (previous?.[executable] === profile) return () => {}
  const restore = () => {
    bootConfigService.set('app.user_data_path', previous)
    bootConfigService.persist()
  }
  bootConfigService.set('app.user_data_path', { ...previous, [executable]: profile })
  try {
    bootConfigService.persist()
  } catch (error) {
    bootConfigService.set('app.user_data_path', previous)
    throw error
  }
  return restore
}

type PortableFollowup = Pick<LegacyBridgeTarget, 'version' | 'sha512'> & {
  createUpdater: () => AppUpdater
  versionLog: string
}

/** Kept for legacy callers, but CSP never downloads or installs bridge binaries. */
export class LegacyBridgeInstaller {
  readonly state: LegacyInstallState = { phase: 'idle' }
  readonly installing = false

  constructor(
    _version: LegacyBridgeVersion,
    _createUpdater: () => AppUpdater,
    _publish: (state: LegacyInstallState) => void,
    _prepareProfile: () => () => void = () => () => {},
    _followup?: PortableFollowup
  ) {}

  start(): never {
    throw new Error('Automatic installation is disabled by CSP policy')
  }

  async cancel(): Promise<void> {}

  async dispose(): Promise<void> {}
}
