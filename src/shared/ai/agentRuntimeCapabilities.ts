import type { RuntimeCommand } from '@cherrystudio/agent-runtime'
import { piBuiltinCommands } from '@cherrystudio/agent-runtime-pi-durable/commands'
import { PI_BUILTIN_TOOLS, PI_TOOL_RECALL_TOOL_NAME } from '@shared/ai/piBuiltinTools'
import { isPiCompatibleModel } from '@shared/ai/piModelCompatibility'
import type { AgentPermissionMode } from '@shared/data/api/schemas/agents'
import { isManagedCherryAiDefaultModel } from '@shared/data/presets/cherryai'
import type { AgentType } from '@shared/data/types/agent'
import type { Model } from '@shared/data/types/model'
import { parseUniqueModelId } from '@shared/data/types/model'
import type { Provider } from '@shared/data/types/provider'
import { isNonChatModel } from '@shared/utils/model'

import type { SlashCommand } from './slashCommands'

export interface AgentRuntimeCapabilities {
  /** i18n key for runtime selector option. */
  labelKey: string
  labelFallback: string
  /** Cherry permission modes. Native controls come from the connected CLI. */
  permissionModes: readonly AgentPermissionMode[]
  /** plan/small model fields. */
  modelTiers: boolean
  /** Heartbeat orchestration. */
  heartbeat: boolean
  knowledgeBases: boolean
  mcp: boolean
  skills: boolean
  slashCommands: readonly SlashCommand[]
  createDefaults: { permissionMode: AgentPermissionMode }
  /** Extra restriction on top of the base agent-friendly filter; null = none. `provider` is
   *  undefined for orphan models — each runtime decides fail-open vs fail-closed there. */
  isModelCompatible: ((provider: Provider | undefined, model: Model) => boolean) | null
  /** providerMetadata.cherry.transport tag stamped by the runtime's stream adapter. */
  transport: string
  /** Edit-dialog catalog rows. */
  builtinTools: (platform?: string) => readonly {
    id: string
    labelKey: string
    descriptionKey: string
    labelFallback?: string
    descriptionFallback?: string
    category: string
  }[]
}

const ALL_PERMISSION_MODES = [
  'default',
  'plan',
  'acceptEdits',
  'auto',
  'bypassPermissions'
] as const satisfies readonly AgentPermissionMode[]

export const AGENT_RUNTIME_BUILTIN_COMMANDS = {
  local: [],
  'pi-durable': piBuiltinCommands
} satisfies Record<AgentType, readonly RuntimeCommand[]>

function toSlashCommands(commands: readonly RuntimeCommand[]): SlashCommand[] {
  return commands.map(({ name, description, subcommands, goalStatus }) => ({
    command: `/${name}`,
    description,
    ...(subcommands && { subcommands }),
    ...(goalStatus && { goalStatus })
  }))
}

export const AGENT_RUNTIME_CAPABILITIES = {
  local: {
    labelKey: 'local_agents.title',
    labelFallback: 'Local agents',
    permissionModes: [],
    modelTiers: false,
    heartbeat: false,
    knowledgeBases: false,
    mcp: false,
    skills: false,
    slashCommands: [],
    createDefaults: { permissionMode: 'default' },
    isModelCompatible: () => false,
    transport: 'local-agent',
    builtinTools: () => []
  },
  'pi-durable': {
    labelKey: 'library.config.agent.field.runtime.option.pi_durable',
    labelFallback: 'Pi Durable',
    // Pi has no plan mode. Its `auto` is Cherry's own rule-based gate in the pi approval extension,
    permissionModes: ALL_PERMISSION_MODES.filter((mode) => mode !== 'plan'),
    modelTiers: false,
    heartbeat: true,
    knowledgeBases: true,
    // Native Pi MCP tools retain Cherry's approval gate.
    mcp: true,
    skills: true,
    slashCommands: toSlashCommands(piBuiltinCommands),
    createDefaults: { permissionMode: 'auto' },
    // Orphan models are rejected (pre-descriptor behavior): pi needs the provider's endpoint
    // config to resolve a wire protocol, so no provider ⇒ not drivable. The managed CherryAI
    // free-quota default is barred too.
    isModelCompatible: (provider, model) =>
      !!provider &&
      isPiCompatibleModel(provider, model) &&
      !isManagedCherryAiDefaultModel(model.providerId, model.apiModelId ?? parseUniqueModelId(model.id).modelId),
    transport: 'pi-agent',
    builtinTools: (platform?: string) =>
      PI_BUILTIN_TOOLS.filter(
        (tool) =>
          tool.name !== PI_TOOL_RECALL_TOOL_NAME &&
          (platform === undefined || !('platform' in tool) || tool.platform === platform)
      ).map((tool) => ({
        id: tool.name,
        labelKey: `agent.tools.builtin.${tool.name}.label`,
        descriptionKey: `agent.tools.builtin.${tool.name}.description`,
        category: tool.category
      }))
  }
} as const satisfies Record<AgentType, AgentRuntimeCapabilities>

export function isAgentModelSelectable(agentType: AgentType | undefined, model: Model, provider?: Provider): boolean {
  const compatible = agentType ? AGENT_RUNTIME_CAPABILITIES[agentType].isModelCompatible : undefined
  return !isNonChatModel(model) && (compatible?.(provider, model) ?? true)
}
