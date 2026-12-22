import {
  extractConfigFromCliConfigDraft,
  extractConnectionFromCliConfigDraft,
  readCliConfigDraft,
  readCliConfigFiles,
  updateCliConfigDraftConfig
} from '@renderer/services/codeCliConfig'
import type { CliProviderConfig } from '@shared/data/preference/preferenceTypes'
import { isUniqueModelId, type UniqueModelId } from '@shared/data/types/model'
import type { CodeCli } from '@shared/types/codeCli'
import type { CliConfigConnection, CliConfigFileDraft, CliConfigGatewayContext } from '@shared/utils/cliConfig'
import { sanitizeCliConfigBlob } from '@shared/utils/cliConfig'

import type { ConfigDraft } from './types'

export interface ManagedDraftOptions {
  cliConfigModelId?: UniqueModelId
  writePrimaryModel?: boolean
}

export function createDraftSnapshot(draft: ConfigDraft): string {
  return JSON.stringify({
    modelId: draft.modelId ?? '',
    config: draft.config,
    files: draft.files.map((file) => ({
      target: file.target,
      content: file.content
    })),
    mode: draft.mode,
    connection: draft.connection
      ? {
          baseUrl: draft.connection.baseUrl ?? '',
          apiKey: draft.connection.apiKey ?? '',
          model: draft.connection.model ?? ''
        }
      : null
  })
}

export function createInitialConfigDraftState(
  cliTool: CodeCli,
  providerConfig: CliProviderConfig | null | undefined
): {
  modelId: UniqueModelId | undefined
  config: Record<string, unknown>
  draft: ConfigDraft
} {
  const modelId = providerConfig && isUniqueModelId(providerConfig.modelId) ? providerConfig.modelId : undefined
  const config = sanitizeCliConfigBlob(cliTool, providerConfig?.config ?? {})
  return {
    modelId,
    config,
    draft: {
      modelId,
      config,
      files: [],
      connection: null,
      mode: 'managed',
      error: ''
    }
  }
}

export function isConfigDraftDirty({
  initialDraftSnapshot,
  nextDraft
}: {
  initialDraftSnapshot: string | undefined
  nextDraft: ConfigDraft
}): boolean {
  const draftChanged = createDraftSnapshot(nextDraft) !== initialDraftSnapshot
  return draftChanged
}

export function resolveManagedDraftOptions(modelId: UniqueModelId | undefined): ManagedDraftOptions {
  return {
    cliConfigModelId: modelId,
    writePrimaryModel: true
  }
}

export async function createManagedConfigDraft({
  cliTool,
  modelId,
  config,
  files,
  options = {},
  gateway
}: {
  cliTool: CodeCli
  modelId: UniqueModelId | undefined
  config: Record<string, unknown>
  files?: CliConfigFileDraft[]
  options?: ManagedDraftOptions
  gateway?: CliConfigGatewayContext
}): Promise<ConfigDraft> {
  const cliConfigModelId = options.cliConfigModelId ?? modelId
  try {
    const nextFiles = cliConfigModelId
      ? await readCliConfigDraft({
          cliTool,
          modelId: cliConfigModelId,
          configBlob: config,
          files,
          gateway
        })
      : updateCliConfigDraftConfig(cliTool, files ?? [], config)
    return {
      modelId,
      config,
      files: nextFiles,
      connection: null,
      mode: 'managed',
      error: ''
    }
  } catch (error) {
    return {
      modelId,
      config,
      files: files ?? [],
      connection: null,
      mode: 'managed',
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function loadInitialConfigDraft({
  cliTool,
  isCurrentProvider,
  initialModelId,
  initialConfig,
  initialDraftSeed,
  connectionMatchesProvider,
  gateway
}: {
  cliTool: CodeCli
  isCurrentProvider: boolean
  initialModelId: UniqueModelId | undefined
  initialConfig: Record<string, unknown>
  initialDraftSeed: ConfigDraft
  connectionMatchesProvider: (connection: CliConfigConnection | null, expectedModelId?: UniqueModelId) => boolean
  gateway?: CliConfigGatewayContext
}): Promise<ConfigDraft> {
  const initialDraftOptions = resolveManagedDraftOptions(initialModelId)
  let rawFiles: CliConfigFileDraft[] = []

  try {
    rawFiles = await readCliConfigFiles(cliTool, { includeEmpty: true })

    if (!initialModelId && !initialDraftOptions.cliConfigModelId) {
      return {
        ...initialDraftSeed,
        files: rawFiles
      }
    }

    const connection = extractConnectionFromCliConfigDraft(cliTool, rawFiles)
    if (isCurrentProvider && connection && !connectionMatchesProvider(connection, initialModelId)) {
      return {
        modelId: initialModelId,
        config: extractConfigFromCliConfigDraft(cliTool, rawFiles) ?? initialConfig,
        files: rawFiles,
        connection,
        mode: 'foreign',
        error: ''
      }
    }

    if (isCurrentProvider && !rawFiles.length) {
      return initialDraftSeed
    }

    return createManagedConfigDraft({
      cliTool,
      modelId: initialModelId,
      config: initialConfig,
      files: rawFiles,
      options: initialDraftOptions,
      gateway
    })
  } catch (error) {
    return {
      ...initialDraftSeed,
      files: rawFiles,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}
