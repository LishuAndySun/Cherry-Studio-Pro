import { pathToFileURL } from 'node:url'

import { resolveModelSwitch } from '../../scripts/ai-ci/model-switch.mjs'

const ROLE_PROFILES = Object.freeze({
  primary: Object.freeze({
    defaultMaxTokens: 192,
    systemPrompt:
      'You are the Primary issue triage role. Classify issue type, priority from P0 to P3, and scope as local, component, cross_cutting, or unknown. Output only one valid JSON object with exactly these keys: type, priority, scope. Do not use Markdown, code fences, or extra text. Format: {"type":"bug","priority":"P2","scope":"local"}.',
    userPrompt:
      'Synthetic test only. Title: "Window remains open after close request". Body: "A sample window stays open when its close control is used." Return only {"type":"bug","priority":"P2","scope":"local"}.'
  }),
  advanced: Object.freeze({
    defaultMaxTokens: 512,
    systemPrompt:
      'You are the Advanced issue analysis role. Analyze impact, assess whether the issue duplicates the supplied synthetic comparison, and create a concise Decision Card. Output only one valid JSON object, with no Markdown, code fences, or extra text. Use keys summary, impact, duplicate_assessment with likely_duplicate and rationale, and decision_card with recommendation, confidence, next_steps. Format: {"summary":"...","impact":"...","duplicate_assessment":{"likely_duplicate":false,"rationale":"..."},"decision_card":{"recommendation":"investigate","confidence":"medium","next_steps":["..."]}}.',
    userPrompt:
      'Synthetic test only. New issue: "Window remains open after close request"; body: "A sample window stays open when its close control is used." Comparison issue: "Window closes only after selecting a different tab"; body: "A fictional report about delayed window closure." Assess whether these are duplicates and create a Decision Card with a recommendation, confidence, and one or two next steps. Return only the requested JSON object.'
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
      hasOnlyKeys(value, ['type', 'priority', 'scope']) &&
      ['bug', 'feature', 'task', 'question', 'documentation', 'other'].includes(value.type) &&
      ['P0', 'P1', 'P2', 'P3'].includes(value.priority) &&
      ['local', 'component', 'cross_cutting', 'unknown'].includes(value.scope)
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

export async function requestCompletion(
  provider,
  body,
  {
    fetchImplementation = fetch,
    maxRetries = provider.maxRetries ?? 0,
    requestTimeoutMs = provider.requestTimeoutMs ?? 30_000
  } = {}
) {
  if (maxRetries !== 0) throw new Error('Provider retries are disabled')
  let response
  try {
    response = await fetchImplementation(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${provider.apiKey}`,
        'content-type': 'application/json'
      },
      signal: AbortSignal.timeout(requestTimeoutMs),
      body: JSON.stringify(body)
    })
  } catch {
    throw new Error(`${provider.name}: request failed or timed out; details suppressed`)
  }

  if (response.ok) {
    try {
      return await response.json()
    } catch {
      throw new Error(`${provider.name}: HTTP response was not valid JSON; body suppressed`)
    }
  }
  throw new Error(formatProviderHttpError(provider.name, response.status))
}

function requireSetting(name, environment = process.env) {
  const value = environment[name]
  if (!value) throw new Error(`Missing required setting: ${name}`)
  return value
}

export async function runRole(role, { fetchImplementation = fetch, environment = process.env } = {}) {
  const switchConfig = resolveModelSwitch(environment)
  if (!switchConfig.enabled) return { status: 'disabled' }
  const profile = ROLE_PROFILES[role]
  if (!profile) throw new Error('Select either the Primary or Advanced role')
  const provider = {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: requireSetting('OPENAI_API_KEY', environment),
    maxRetries: 0,
    requestTimeoutMs: 30_000,
    responseFormat: { type: 'json_object' }
  }
  const roleConfig = {
    id: role,
    provider,
    name: provider.name,
    model: switchConfig.model,
    maxTokens: profile.defaultMaxTokens,
    systemPrompt: profile.systemPrompt,
    userPrompt: profile.userPrompt
  }

  const requestBody = {
    model: roleConfig.model,
    messages: [
      { role: 'system', content: roleConfig.systemPrompt },
      { role: 'user', content: roleConfig.userPrompt }
    ],
    response_format: roleConfig.provider.responseFormat,
    max_tokens: roleConfig.maxTokens,
    stream: false,
    temperature: 0
  }

  const data = await requestCompletion({ ...provider, ...roleConfig }, requestBody, { fetchImplementation })
  const parsed = parseStructuredContent(data?.choices?.[0]?.message?.content)
  const validation =
    parsed.status === 'valid_object' ? validateRoleOutput(role, parsed.value) : { status: parsed.status, valid: false }
  const diagnostics = completionDiagnostics(data, parsed, validation)

  console.log(`${role}: provider=${provider.name}, model=${roleConfig.model}, result=${validation.status}`)
  if (!validation.valid) {
    throw new Error(`${role}: structured output validation failed with status ${validation.status}; answer suppressed`)
  }
  if (diagnostics.inputTokens === null || diagnostics.outputTokens === null) {
    throw new Error(`${role}: token usage was unavailable; diagnostics recorded above`)
  }
  console.log(`${role}: structured output passed`)
  return { status: 'complete', provider: 'openai', model: roleConfig.model }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await runRole(process.env.ROLE_SELECTION)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Provider test failed; details suppressed')
    process.exitCode = 1
  }
}
