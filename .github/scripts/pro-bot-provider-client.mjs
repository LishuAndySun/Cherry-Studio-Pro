import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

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

  const jsonParseStatus = 'valid_json'
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { jsonParseStatus, status: 'valid_non_object', value }
  }
  if (typeof value.type !== 'string' || typeof value.priority !== 'string') {
    return { jsonParseStatus, status: 'valid_object_missing_required_fields', value }
  }
  if (value.type !== 'bug' || value.priority !== 'P2') {
    return { jsonParseStatus, status: 'valid_object_invalid_values', value }
  }
  return { jsonParseStatus, status: 'valid_object', value }
}

function safeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function safeIdentifier(value) {
  return typeof value === 'string' && value.length <= 200 && /^[A-Za-z0-9._/()-]+$/.test(value) ? value : null
}

export function completionDiagnostics(data, parsedContent) {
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
    [usage.cost, usage.total_cost, data?.cost].find(
      (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0
    ) ?? null
  const rawFinishReason = choice?.finish_reason

  return {
    finishReason:
      typeof rawFinishReason === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(rawFinishReason)
        ? rawFinishReason
        : 'unavailable',
    contentLengthBytes: typeof messageContent === 'string' ? Buffer.byteLength(messageContent, 'utf8') : null,
    jsonParseStatus: parsedContent.jsonParseStatus,
    schemaStatus: parsedContent.status === 'valid_object' ? 'required_fields_valid' : 'not_valid',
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

export async function requestCompletion(provider, body, fetchImplementation = fetch) {
  let response
  try {
    response = await fetchImplementation(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${provider.apiKey}`,
        'content-type': 'application/json'
      },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify(body)
    })
  } catch {
    throw new Error(`${provider.name}: request failed or timed out; details suppressed`)
  }

  if (!response.ok) throw new Error(formatProviderHttpError(provider.name, response.status))
  try {
    return await response.json()
  } catch {
    throw new Error(`${provider.name}: HTTP response was not valid JSON; body suppressed`)
  }
}

function requireSetting(name) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required setting: ${name}`)
  return value
}

function selectedProvider(id) {
  const allProviders = {
    cherryin: {
      id: 'cherryin',
      name: 'CherryIN',
      allowedHosts: ['open.cherryin.net'],
      freeModel: true,
      maxTokens: 128,
      responseFormat: { type: 'json_object' }
    },
    siliconflow: {
      id: 'siliconflow',
      name: 'SiliconFlow',
      allowedHosts: ['api.siliconflow.cn', 'api.siliconflow.com'],
      maxTokens: 512,
      disableThinking: true,
      responseFormat: {
        type: 'json_schema',
        json_schema: {
          name: 'issue_triage',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['bug'] },
              priority: { type: 'string', enum: ['P2'] }
            },
            required: ['type', 'priority'],
            additionalProperties: false
          }
        }
      }
    }
  }

  const provider = allProviders[id]
  if (!provider) throw new Error('Select exactly one supported provider')

  provider.baseUrl = requireSetting('PROVIDER_BASE_URL')
  provider.model = requireSetting('PROVIDER_MODEL')
  provider.apiKey = requireSetting('PROVIDER_API_KEY')

  const url = new URL(provider.baseUrl)
  if (url.protocol !== 'https:' || !provider.allowedHosts.includes(url.hostname) || url.pathname !== '/v1') {
    throw new Error(`${provider.name}: Base URL is outside the approved HTTPS endpoint`)
  }
  if (provider.model.length > 200 || /[\r\n]/.test(provider.model)) {
    throw new Error(`${provider.name}: model ID setting is invalid`)
  }
  return provider
}

function appendDiagnostics(provider, diagnostics, estimatedCost) {
  const fields = [
    `finish_reason=${diagnostics.finishReason}`,
    `content_length_bytes=${diagnostics.contentLengthBytes ?? 'unavailable'}`,
    `json_parse_status=${diagnostics.jsonParseStatus}`,
    `schema_status=${diagnostics.schemaStatus}`,
    `input_tokens=${diagnostics.inputTokens ?? 'unavailable'}`,
    `output_tokens=${diagnostics.outputTokens ?? 'unavailable'}`,
    `reasoning_tokens=${diagnostics.reasoningTokens ?? 'unavailable'}`,
    `total_tokens=${diagnostics.totalTokens ?? 'unavailable'}`
  ]
  console.log(`${provider.name}: ${fields.join(', ')}`)

  if (diagnostics.returnedModel) {
    console.log(`${provider.name}: returned_model=${diagnostics.returnedModel}`)
  }
  if (estimatedCost !== null) {
    console.log(`${provider.name}: estimated_cost_usd=${estimatedCost.toFixed(8)}`)
  } else if (diagnostics.reportedCost !== null) {
    console.log(`${provider.name}: provider_reported_cost_usd=${diagnostics.reportedCost.toFixed(8)}`)
  } else {
    console.log(`${provider.name}: provider_reported_cost=unavailable`)
  }

  const summaryPath = process.env.GITHUB_STEP_SUMMARY
  if (!summaryPath) return
  const costCell =
    estimatedCost !== null
      ? `$${estimatedCost.toFixed(8)} estimated`
      : diagnostics.reportedCost !== null
        ? `$${diagnostics.reportedCost.toFixed(8)} reported`
        : 'Not returned by provider'
  const modelCell = diagnostics.returnedModel
    ? `\`${provider.model}\` → \`${diagnostics.returnedModel}\``
    : `\`${provider.model}\``
  appendFileSync(
    summaryPath,
    `| ${provider.name} | ${modelCell} | ${diagnostics.finishReason} | ${diagnostics.contentLengthBytes ?? '—'} | ${diagnostics.jsonParseStatus} | ${diagnostics.inputTokens ?? '—'} | ${diagnostics.outputTokens ?? '—'} | ${diagnostics.reasoningTokens ?? '—'} | ${diagnostics.totalTokens ?? '—'} | ${costCell} |\n`
  )
}

export async function runSelectedProvider(id) {
  const provider = selectedProvider(id)
  const budget = Number(requireSetting('PRO_BOT_ANNUAL_BUDGET_USD'))
  const warning = Number(requireSetting('PRO_BOT_BUDGET_WARNING_USD'))
  if (!Number.isFinite(budget) || !Number.isFinite(warning) || warning > budget || warning < 0) {
    throw new Error('Annual budget settings are invalid')
  }

  const summaryPath = process.env.GITHUB_STEP_SUMMARY
  if (summaryPath) {
    appendFileSync(
      summaryPath,
      `## ${provider.name} provider test\n\nManual single-provider run. One Chat Completions request maximum; no retries or paid-model fallback. Annual budget settings are informational only: $${budget.toFixed(2)} total, warning at $${warning.toFixed(2)}. This workflow does not maintain cumulative spend or enforce an annual cap.\n\n| Provider | Requested → returned model | Finish reason | Content bytes | JSON parse | Input | Output | Reasoning | Total | Cost |\n|---|---|---|---:|---|---:|---:|---:|---:|---|\n`
    )
  }

  const body = {
    model: provider.model,
    messages: [
      {
        role: 'system',
        content: 'Return exactly one JSON object matching the requested schema. Do not add explanation.'
      },
      {
        role: 'user',
        content:
          'Synthetic test only. Title: "Window stays open". Body: "Sample placeholder text." Return type bug and priority P2.'
      }
    ],
    response_format: provider.responseFormat,
    max_tokens: provider.maxTokens,
    stream: false,
    temperature: 0
  }
  if (provider.disableThinking) body.enable_thinking = false

  const data = await requestCompletion(provider, body)

  const content = data?.choices?.[0]?.message?.content
  const parsed = parseStructuredContent(content)
  const diagnostics = completionDiagnostics(data, parsed)
  const estimatedCost = provider.id === 'siliconflow' ? estimateSiliconFlowCost(diagnostics) : null

  appendDiagnostics(provider, diagnostics, estimatedCost)

  if (provider.freeModel && diagnostics.reportedCost !== null && diagnostics.reportedCost > 0) {
    throw new Error('CherryIN reported a non-zero charge for the free-model test; further calls stopped')
  }
  if (parsed.status !== 'valid_object') {
    throw new Error(
      `${provider.name}: structured JSON validation failed with status ${parsed.status}; answer suppressed`
    )
  }
  if (diagnostics.inputTokens === null || diagnostics.outputTokens === null) {
    throw new Error(`${provider.name}: token usage was unavailable; diagnostics recorded above`)
  }
  if (provider.id === 'siliconflow' && diagnostics.reportedCost !== null && diagnostics.reportedCost > 0) {
    console.warn('SiliconFlow returned a reported charge; no further provider requests will be made by this run')
  }

  console.log(`${provider.name}: Chat Completions, structured output, model access, and usage checks passed`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await runSelectedProvider(process.env.PROVIDER_SELECTION)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Provider test failed; details suppressed')
    process.exitCode = 1
  }
}
