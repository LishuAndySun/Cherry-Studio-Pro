import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const PROVIDER_REGISTRY = Object.freeze({
  cherryin: Object.freeze({
    id: 'cherryin',
    name: 'CherryIN',
    baseUrl: 'https://open.cherryin.net/v1',
    allowedHosts: ['open.cherryin.net'],
    apiKeyEnv: 'CHERRYIN_API_KEY',
    freeModel: true,
    liveCallsEnabled: true,
    responseFormat: { type: 'json_object' },
    maxRetries: 1,
    requestTimeoutMs: 30_000
  }),
  siliconflow: Object.freeze({
    id: 'siliconflow',
    name: 'SiliconFlow',
    baseUrl: 'https://api.siliconflow.com/v1',
    model: 'openai/gpt-oss-20b',
    allowedHosts: ['api.siliconflow.com', 'api.siliconflow.cn'],
    apiKeyEnv: 'SILICONFLOW_API_KEY',
    freeModel: false,
    liveCallsEnabled: false,
    responseFormat: {
      type: 'json_schema',
      json_schema: {
        name: 'issue_triage',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            type: { type: 'string' },
            priority: { type: 'string' },
            scope: { type: 'string' }
          },
          required: ['type', 'priority', 'scope'],
          additionalProperties: false
        }
      }
    },
    disableThinking: true,
    inputUsdPerMillion: 0.04,
    outputUsdPerMillion: 0.18
  })
})

const ROLE_PROFILES = Object.freeze({
  primary: Object.freeze({
    providerId: 'cherryin',
    modelEnv: 'PRO_BOT_PRIMARY_MODEL',
    maxTokensEnv: 'PRO_BOT_PRIMARY_MAX_TOKENS',
    defaultMaxTokens: 192,
    systemPrompt:
      'You are the Primary issue triage role. Classify issue type, priority from P0 to P3, and scope as local, component, cross_cutting, or unknown. Output only one valid JSON object with exactly these keys: type, priority, scope. Do not use Markdown, code fences, or extra text. Format: {"type":"bug","priority":"P2","scope":"local"}.',
    userPrompt:
      'Synthetic test only. Title: "Window remains open after close request". Body: "A sample window stays open when its close control is used." Return only {"type":"bug","priority":"P2","scope":"local"}.',
    retryPrompt:
      'Your prior response did not pass JSON validation. Return only this exact JSON object with no additional characters: {"type":"bug","priority":"P2","scope":"local"}.'
  }),
  advanced: Object.freeze({
    providerId: 'cherryin',
    modelEnv: 'PRO_BOT_ADVANCED_MODEL',
    maxTokensEnv: 'PRO_BOT_ADVANCED_MAX_TOKENS',
    defaultMaxTokens: 512,
    systemPrompt:
      'You are the Advanced issue analysis role. Analyze impact, assess whether the issue duplicates the supplied synthetic comparison, and create a concise Decision Card. Output only one valid JSON object, with no Markdown, code fences, or extra text. Use keys summary, impact, duplicate_assessment with likely_duplicate and rationale, and decision_card with recommendation, confidence, next_steps. Format: {"summary":"...","impact":"...","duplicate_assessment":{"likely_duplicate":false,"rationale":"..."},"decision_card":{"recommendation":"investigate","confidence":"medium","next_steps":["..."]}}.',
    userPrompt:
      'Synthetic test only. New issue: "Window remains open after close request"; body: "A sample window stays open when its close control is used." Comparison issue: "Window closes only after selecting a different tab"; body: "A fictional report about delayed window closure." Assess whether these are duplicates and create a Decision Card with a recommendation, confidence, and one or two next steps. Return only the requested JSON object.',
    retryPrompt:
      'Your prior response did not pass JSON validation. Return one JSON object only, without Markdown or extra text. It must contain summary, impact, duplicate_assessment with boolean likely_duplicate and string rationale, and decision_card with recommendation, confidence, and one or two next_steps strings.'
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

export function estimateSiliconFlowCost(diagnostics, rates = { input: 0.04, output: 0.18 }) {
  if (diagnostics.inputTokens === null || diagnostics.outputTokens === null) return null
  return (diagnostics.inputTokens * rates.input + diagnostics.outputTokens * rates.output) / 1_000_000
}

export function formatProviderHttpError(providerName, status) {
  const safeStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 'unknown'
  return `${providerName}: HTTP ${safeStatus}; response body suppressed`
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504])

function getRetryDelay(response, fallbackMs) {
  const retryAfter = response.headers?.get('retry-after')
  if (!retryAfter) return fallbackMs

  const delaySeconds = Number(retryAfter)
  if (Number.isFinite(delaySeconds) && delaySeconds >= 0) {
    return Math.min(30_000, delaySeconds * 1000)
  }

  const retryAt = Date.parse(retryAfter)
  if (Number.isFinite(retryAt)) {
    return Math.max(0, Math.min(30_000, retryAt - Date.now()))
  }
  return fallbackMs
}

export async function requestCompletion(
  provider,
  body,
  {
    fetchImplementation = fetch,
    maxRetries = provider.maxRetries ?? 0,
    requestTimeoutMs = provider.requestTimeoutMs ?? 30_000,
    retryDelayMs = 250,
    sleep = (duration) => new Promise((resolve) => setTimeout(resolve, duration))
  } = {}
) {
  if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 1) {
    throw new Error('Provider retry count must be between zero and one')
  }

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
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
      if (attempt < maxRetries) {
        await sleep(retryDelayMs)
        continue
      }
      throw new Error(`${provider.name}: request failed or timed out; details suppressed`)
    }

    if (response.ok) {
      try {
        return await response.json()
      } catch {
        throw new Error(`${provider.name}: HTTP response was not valid JSON; body suppressed`)
      }
    }

    if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt < maxRetries) {
      await sleep(getRetryDelay(response, retryDelayMs))
      continue
    }
    throw new Error(formatProviderHttpError(provider.name, response.status))
  }

  throw new Error(`${provider.name}: request failed; details suppressed`)
}

function requireSetting(name, environment = process.env) {
  const value = environment[name]
  if (!value) throw new Error(`Missing required setting: ${name}`)
  return value
}

export function resolveRoleConfig(role, environment = process.env) {
  const profile = ROLE_PROFILES[role]
  if (!profile) throw new Error('Select either the Primary or Advanced role')

  const provider = PROVIDER_REGISTRY[profile.providerId]
  if (!provider.liveCallsEnabled) {
    throw new Error(`${provider.name} live API calls are paused`)
  }

  const baseUrl = requireSetting('CHERRYIN_BASE_URL', environment)
  const model = requireSetting(profile.modelEnv, environment)
  const apiKey = requireSetting(provider.apiKeyEnv, environment)
  const configuredLimit = environment[profile.maxTokensEnv]
  const maxTokens =
    configuredLimit === undefined || configuredLimit === '' ? profile.defaultMaxTokens : Number(configuredLimit)

  const url = new URL(baseUrl)
  if (url.protocol !== 'https:' || !provider.allowedHosts.includes(url.hostname) || url.pathname !== '/v1') {
    throw new Error(`${provider.name}: Base URL is outside the approved HTTPS endpoint`)
  }
  if (!safeIdentifier(model)) {
    throw new Error(`${provider.name}: model ID setting is invalid`)
  }
  if (!Number.isInteger(maxTokens) || maxTokens < 32 || maxTokens > 2048) {
    throw new Error(`${role}: token limit must be an integer between 32 and 2048`)
  }

  return {
    id: role,
    provider,
    name: provider.name,
    model,
    apiKey,
    baseUrl,
    maxRetries: provider.maxRetries,
    requestTimeoutMs: provider.requestTimeoutMs,
    maxTokens,
    systemPrompt: profile.systemPrompt,
    userPrompt: profile.userPrompt,
    retryPrompt: profile.retryPrompt
  }
}

function appendDiagnostics(roleConfig, diagnostics, budget, warning, attempt) {
  const fields = [
    `attempt=${attempt}`,
    `finish_reason=${diagnostics.finishReason}`,
    `content_length_bytes=${diagnostics.contentLengthBytes ?? 'unavailable'}`,
    `json_parse_status=${diagnostics.jsonParseStatus}`,
    `schema_status=${diagnostics.schemaStatus}`,
    `input_tokens=${diagnostics.inputTokens ?? 'unavailable'}`,
    `output_tokens=${diagnostics.outputTokens ?? 'unavailable'}`,
    `reasoning_tokens=${diagnostics.reasoningTokens ?? 'unavailable'}`,
    `total_tokens=${diagnostics.totalTokens ?? 'unavailable'}`
  ]
  console.log(`${roleConfig.id}: ${fields.join(', ')}`)

  if (diagnostics.returnedModel) {
    console.log(`${roleConfig.id}: returned_model=${diagnostics.returnedModel}`)
  }
  if (diagnostics.reportedCost !== null) {
    console.log(`${roleConfig.id}: provider_reported_cost_usd=${diagnostics.reportedCost.toFixed(8)}`)
  } else {
    console.log(`${roleConfig.id}: provider_reported_cost=unavailable`)
  }

  const summaryPath = process.env.GITHUB_STEP_SUMMARY
  if (!summaryPath) return
  appendFileSync(
    summaryPath,
    `## ${roleConfig.id} role smoke test\n\nProvider: CherryIN. Annual budget settings are informational only: $${budget.toFixed(2)} total, warning at $${warning.toFixed(2)}. No cumulative spend ledger or annual cap is implemented.\n\n| Attempt | Role | Requested → returned model | Finish reason | Content bytes | JSON parse | Schema | Input | Output | Reasoning | Total | Provider cost |\n|---:|---|---|---|---:|---|---|---:|---:|---:|---:|---:|\n| ${attempt} | ${roleConfig.id} | \`${roleConfig.model}\` → \`${diagnostics.returnedModel ?? 'unavailable'}\` | ${diagnostics.finishReason} | ${diagnostics.contentLengthBytes ?? '—'} | ${diagnostics.jsonParseStatus} | ${diagnostics.schemaStatus} | ${diagnostics.inputTokens ?? '—'} | ${diagnostics.outputTokens ?? '—'} | ${diagnostics.reasoningTokens ?? '—'} | ${diagnostics.totalTokens ?? '—'} | ${diagnostics.reportedCost === null ? 'Not returned' : `$${diagnostics.reportedCost.toFixed(8)} reported`} |\n`
  )
}

export async function runRole(role, { fetchImplementation = fetch } = {}) {
  const roleConfig = resolveRoleConfig(role)
  const budget = Number(requireSetting('PRO_BOT_ANNUAL_BUDGET_USD'))
  const warning = Number(requireSetting('PRO_BOT_BUDGET_WARNING_USD'))
  if (!Number.isFinite(budget) || !Number.isFinite(warning) || warning > budget || warning < 0) {
    throw new Error('Annual budget settings are invalid')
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

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const data = await requestCompletion(roleConfig, requestBody, { fetchImplementation })
    const parsed = parseStructuredContent(data?.choices?.[0]?.message?.content)
    const validation =
      parsed.status === 'valid_object'
        ? validateRoleOutput(role, parsed.value)
        : { status: parsed.status, valid: false }
    const diagnostics = completionDiagnostics(data, parsed, validation)

    appendDiagnostics(roleConfig, diagnostics, budget, warning, attempt)

    if (diagnostics.reportedCost !== null && diagnostics.reportedCost > 0) {
      throw new Error('CherryIN reported a non-zero charge; further calls stopped')
    }
    if (validation.valid) {
      if (diagnostics.inputTokens === null || diagnostics.outputTokens === null) {
        throw new Error(`${role}: token usage was unavailable; diagnostics recorded above`)
      }
      console.log(`${role}: CherryIN structured output and usage checks passed`)
      return
    }
    if (attempt === 1) {
      requestBody.messages = [...requestBody.messages, { role: 'user', content: roleConfig.retryPrompt }]
      console.log(`${role}: first response failed schema validation; one bounded format retry will run`)
    } else {
      throw new Error(
        `${role}: structured output validation failed with status ${validation.status}; answer suppressed`
      )
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await runRole(process.env.ROLE_SELECTION)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Provider test failed; details suppressed')
    process.exitCode = 1
  }
}
