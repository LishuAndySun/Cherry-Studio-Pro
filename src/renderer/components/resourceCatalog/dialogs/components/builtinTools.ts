import { platform } from '@renderer/utils/platform'
import { AGENT_RUNTIME_CAPABILITIES, type AgentRuntimeCapabilities } from '@shared/ai/agentRuntimeCapabilities'
import type { AgentType } from '@shared/data/types/agent'

/** Settings catalog for the runtime and the agent's configured knowledge bindings. */
export function getAgentBuiltinTools(agentType: AgentType, hasKnowledgeScope: boolean) {
  const caps: AgentRuntimeCapabilities = AGENT_RUNTIME_CAPABILITIES[agentType]
  void hasKnowledgeScope
  return caps.builtinTools(platform)
}
