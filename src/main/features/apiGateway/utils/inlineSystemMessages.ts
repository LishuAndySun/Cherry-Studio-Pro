import type { AppProviderId } from '@main/ai/types'
import type { CherryUIMessage } from '@shared/data/types/message'
import { ENDPOINT_TYPE, type EndpointType } from '@shared/data/types/model'

const SYSTEM_IN_PLACE_ENDPOINTS: ReadonlySet<EndpointType> = new Set([ENDPOINT_TYPE.OPENAI_RESPONSES])

/** Whether `endpointType` keeps a non-leading system message in place instead of rejecting it. */
export function keepsSystemMessagesInPlace(endpointType: EndpointType | undefined, adapter?: AppProviderId): boolean {
  // The Open Responses serializer puts all system text in top-level instructions.
  return adapter !== 'open-responses' && endpointType !== undefined && SYSTEM_IN_PLACE_ENDPOINTS.has(endpointType)
}

const systemText = (message: CherryUIMessage): string =>
  message.parts
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .filter(Boolean)
    .join('\n\n')

/** Whether any `role: 'system'` message sits after the conversation has started. */
export function hasNonLeadingSystemMessage(messages: CherryUIMessage[]): boolean {
  const firstNonSystem = messages.findIndex((message) => message.role !== 'system')
  return firstNonSystem !== -1 && messages.slice(firstNonSystem).some((message) => message.role === 'system')
}

/**
 * Merge every `role: 'system'` message into one leading message, preserving order.
 * Returns the input unchanged when at most a leading system message is present.
 */
export function hoistSystemMessages(messages: CherryUIMessage[]): CherryUIMessage[] {
  if (!hasNonLeadingSystemMessage(messages)) return messages

  const system = messages.filter((message) => message.role === 'system')
  const rest = messages.filter((message) => message.role !== 'system')
  const text = system.map(systemText).filter(Boolean).join('\n\n')
  if (!text) return rest

  return [{ ...system[0], role: 'system', parts: [{ type: 'text', text }] }, ...rest]
}

/**
 * Place inline system messages for the resolved target.
 */
export function positionInlineSystemMessages(
  messages: CherryUIMessage[],
  endpointType: EndpointType | undefined
): CherryUIMessage[] {
  if (keepsSystemMessagesInPlace(endpointType)) return messages
  if (!hasNonLeadingSystemMessage(messages)) return messages
  return hoistSystemMessages(messages)
}
