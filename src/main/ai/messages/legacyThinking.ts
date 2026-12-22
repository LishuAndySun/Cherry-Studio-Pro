import type { SharedV3ProviderMetadata } from '@ai-sdk/provider'

/** Recognize old stored signatures so they are never replayed to a different provider. */
export function hasRetiredThinkingCredential(metadata: SharedV3ProviderMetadata | undefined): boolean {
  const legacy = metadata?.anthropic
  return typeof legacy?.signature === 'string' || typeof legacy?.redactedData === 'string'
}
