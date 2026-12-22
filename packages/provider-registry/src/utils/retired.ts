/**
 * Old profiles and third-party gateways can still advertise retired products.
 * Match complete vendor/model components, including dated IDs, paths and Bedrock ARNs.
 * Do not discard unrelated user data containing the same letters.
 */
export function isRetiredModelOrProvider(id: string | null | undefined): boolean {
  return !!id && /(?:^|[./:_\s-])(?:anthropic|claude)(?=$|[./:_\s-]|\d)/i.test(id)
}
