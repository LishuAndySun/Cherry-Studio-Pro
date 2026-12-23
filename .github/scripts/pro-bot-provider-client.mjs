export const ROLE_PROFILES = Object.freeze({
  primary: Object.freeze({
    systemPrompt:
      'You are the Primary issue triage role. Classify issue type, priority from P0 to P3, and scope as local, component, cross_cutting, or unknown. Give a concise reason for the priority. Output only one valid JSON object with exactly these keys: type, priority, scope, reason. Do not use Markdown, code fences, or extra text. Format: {"type":"bug","priority":"P2","scope":"local","reason":"Affects a limited workflow."}.'
  }),
  advanced: Object.freeze({
    systemPrompt:
      'You are the Advanced issue analysis role. Analyze impact, assess whether the issue duplicates the supplied synthetic comparison, and create a concise Decision Card. Output only one valid JSON object, with no Markdown, code fences, or extra text. Use keys summary, impact, duplicate_assessment with likely_duplicate and rationale, and decision_card with recommendation, confidence, next_steps. Format: {"summary":"...","impact":"...","duplicate_assessment":{"likely_duplicate":false,"rationale":"..."},"decision_card":{"recommendation":"investigate","confidence":"medium","next_steps":["..."]}}.'
  })
})

export function parseStructuredContent(content) {
  if (content === undefined || content === null) {
    return { jsonParseStatus: 'missing_content', status: 'missing_content', value: undefined }
  }
  if (typeof content !== 'string') {
    return { jsonParseStatus: 'non_text_content', status: 'non_text_content', value: undefined }
  }

  let value
  try {
    value = JSON.parse(content)
  } catch {
    return { jsonParseStatus: 'invalid_json', status: 'invalid_json', value: undefined }
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { jsonParseStatus: 'valid_json', status: 'valid_non_object', value }
  }
  return { jsonParseStatus: 'valid_json', status: 'valid_object', value }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasOnlyKeys(value, keys) {
  return isPlainObject(value) && Object.keys(value).length === keys.length && keys.every((key) => key in value)
}

function isNonEmptyString(value, limit = 2000) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit
}

export function validateRoleOutput(role, value) {
  if (!isPlainObject(value)) return { status: 'not_an_object', valid: false }

  if (role === 'primary') {
    const valid =
      hasOnlyKeys(value, ['type', 'priority', 'scope', 'reason']) &&
      ['bug', 'feature', 'task', 'question', 'documentation', 'infrastructure', 'enhancement', 'refactor'].includes(
        value.type
      ) &&
      ['P0', 'P1', 'P2', 'P3'].includes(value.priority) &&
      ['local', 'component', 'cross_cutting', 'unknown'].includes(value.scope) &&
      isNonEmptyString(value.reason, 1000)
    return { status: valid ? 'valid_primary_classification' : 'invalid_primary_classification', valid }
  }

  if (role === 'advanced') {
    const duplicate = value.duplicate_assessment
    const card = value.decision_card
    const valid =
      hasOnlyKeys(value, ['summary', 'impact', 'duplicate_assessment', 'decision_card']) &&
      isNonEmptyString(value.summary) &&
      isNonEmptyString(value.impact) &&
      hasOnlyKeys(duplicate, ['likely_duplicate', 'rationale']) &&
      typeof duplicate.likely_duplicate === 'boolean' &&
      isNonEmptyString(duplicate.rationale) &&
      hasOnlyKeys(card, ['recommendation', 'confidence', 'next_steps']) &&
      ['investigate', 'accept', 'defer', 'close'].includes(card.recommendation) &&
      ['low', 'medium', 'high'].includes(card.confidence) &&
      Array.isArray(card.next_steps) &&
      card.next_steps.length >= 1 &&
      card.next_steps.length <= 3 &&
      card.next_steps.every((step) => isNonEmptyString(step, 300))
    return { status: valid ? 'valid_advanced_analysis' : 'invalid_advanced_analysis', valid }
  }

  return { status: 'unsupported_role', valid: false }
}

function safeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function normalizeCost(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value)) return Number(value)
  return null
}

function safeIdentifier(value) {
  return typeof value === 'string' && value.length <= 200 && /^[A-Za-z0-9._/()-]+$/.test(value) ? value : null
}

export function completionDiagnostics(data, parsedContent, schemaValidation = { status: 'not_checked' }) {
  const choice = data?.choices?.[0]
  const messageContent = choice?.message?.content
  const usage = data?.usage ?? {}
  const completionDetails = usage.completion_tokens_details ?? {}
  const reasoningTokens = safeInteger(
    completionDetails.reasoning_tokens ?? completionDetails.reasoning_tokens_count ?? usage.reasoning_tokens
  )
  const promptTokens = safeInteger(usage.prompt_tokens)
  const completionTokens = safeInteger(usage.completion_tokens)
  const totalTokens =
    safeInteger(usage.total_tokens) ??
    (promptTokens !== null && completionTokens !== null ? promptTokens + completionTokens : null)
  const reportedCost =
    [usage.cost, usage.total_cost, data?.cost].map(normalizeCost).find((value) => value !== null) ?? null
  const rawFinishReason = choice?.finish_reason

  return {
    finishReason:
      typeof rawFinishReason === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(rawFinishReason)
        ? rawFinishReason
        : 'unavailable',
    contentLengthBytes: typeof messageContent === 'string' ? Buffer.byteLength(messageContent, 'utf8') : null,
    jsonParseStatus: parsedContent.jsonParseStatus,
    schemaStatus: schemaValidation.status,
    inputTokens: promptTokens,
    outputTokens: completionTokens,
    reasoningTokens,
    totalTokens,
    reportedCost,
    returnedModel: safeIdentifier(data?.model)
  }
}

export function formatProviderHttpError(providerName, status) {
  const safeStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 'unknown'
  return `${providerName}: HTTP ${safeStatus}; response body suppressed`
}
