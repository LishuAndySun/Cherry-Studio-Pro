import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'

import {
  PROVIDER_REGISTRY,
  completionDiagnostics,
  estimateSiliconFlowCost,
  parseStructuredContent,
  requestCompletion,
  runRole,
  resolveRoleConfig,
  validateRoleOutput
} from './pro-bot-provider-client.mjs'

const primaryOutput = { type: 'bug', priority: 'P2', scope: 'local' }
const advancedOutput = {
  summary: 'The close action leaves the window visible.',
  impact: 'Users may need to close the window again.',
  duplicate_assessment: {
    likely_duplicate: false,
    rationale: 'The comparison describes a different trigger.'
  },
  decision_card: {
    recommendation: 'investigate',
    confidence: 'medium',
    next_steps: ['Reproduce the close action', 'Inspect the close event handler']
  }
}

const sharedEnvironment = {
  CHERRYIN_BASE_URL: 'https://open.cherryin.net/v1',
  CHERRYIN_API_KEY: 'synthetic-test-key',
  PRO_BOT_PRIMARY_MODEL: 'agent/deepseek-v3.2(free)',
  PRO_BOT_ADVANCED_MODEL: 'agent/deepseek-v3.2(free)',
  PRO_BOT_PRIMARY_MAX_TOKENS: '192',
  PRO_BOT_ADVANCED_MAX_TOKENS: '512'
}
const lunaEnvironment = {
  AI_CI_ENABLED: 'true',
  AI_CI_PROVIDER: 'openai',
  AI_CI_MODEL: 'openai/gpt-6-luna',
  AI_CI_FALLBACK_ENABLED: 'false',
  OPENAI_API_KEY: 'synthetic-test-key'
}

await test('generic parser accepts arbitrary JSON objects and does not impose smoke-test values', () => {
  const parsed = parseStructuredContent('{"category":"custom","score":7}')
  assert.equal(parsed.jsonParseStatus, 'valid_json')
  assert.equal(parsed.status, 'valid_object')
  assert.deepEqual(parsed.value, { category: 'custom', score: 7 })
  assert.equal(parseStructuredContent('null').status, 'valid_non_object')
  assert.equal(parseStructuredContent('{broken').status, 'invalid_json')
  assert.equal(parseStructuredContent(undefined).status, 'missing_content')
  assert.equal(parseStructuredContent([{ type: 'text', text: '{}' }]).status, 'non_text_content')
})

await test('Primary validates classification, priority, and scope independently', () => {
  const parsed = parseStructuredContent(JSON.stringify(primaryOutput))
  const validation = validateRoleOutput('primary', parsed.value)
  assert.equal(validation.status, 'valid_primary_classification')
  assert.equal(validation.valid, true)
  assert.equal(validateRoleOutput('primary', { ...primaryOutput, priority: 'urgent' }).valid, false)
  assert.equal(validateRoleOutput('primary', { ...primaryOutput, extra: 'value' }).valid, false)
})

await test('Advanced validates duplicate assessment and Decision Card independently', () => {
  const parsed = parseStructuredContent(JSON.stringify(advancedOutput))
  const validation = validateRoleOutput('advanced', parsed.value)
  assert.equal(validation.status, 'valid_advanced_analysis')
  assert.equal(validation.valid, true)
  assert.equal(
    validateRoleOutput('advanced', {
      ...advancedOutput,
      decision_card: { ...advancedOutput.decision_card, next_steps: [] }
    }).valid,
    false
  )
})

await test('role settings keep models, prompts, and token ceilings separate on CherryIN', () => {
  const primary = resolveRoleConfig('primary', sharedEnvironment)
  const advanced = resolveRoleConfig('advanced', sharedEnvironment)

  assert.equal(primary.provider.id, 'cherryin')
  assert.equal(advanced.provider.id, 'cherryin')
  assert.equal(primary.model, sharedEnvironment.PRO_BOT_PRIMARY_MODEL)
  assert.equal(advanced.model, sharedEnvironment.PRO_BOT_ADVANCED_MODEL)
  assert.equal(primary.maxTokens, 192)
  assert.equal(advanced.maxTokens, 512)
  assert.notEqual(primary.systemPrompt, advanced.systemPrompt)
  assert.notEqual(primary.userPrompt, advanced.userPrompt)
  assert.ok(primary.systemPrompt.includes('code fences'))
  assert.ok(primary.userPrompt.includes('{"type":"bug","priority":"P2","scope":"local"}'))
  assert.ok(advanced.systemPrompt.includes('duplicate_assessment'))
  assert.ok(advanced.systemPrompt.includes('decision_card'))
  assert.equal(PROVIDER_REGISTRY.siliconflow.liveCallsEnabled, false)
})

await test('diagnostics retain Usage for invalid JSON without retaining model content', () => {
  const parsed = parseStructuredContent('null')
  const diagnostics = completionDiagnostics(
    {
      model: 'agent/deepseek-v3.2(free)',
      choices: [{ finish_reason: 'length', message: { content: 'null' } }],
      usage: {
        prompt_tokens: 14,
        completion_tokens: 128,
        total_tokens: 142,
        completion_tokens_details: { reasoning_tokens: 111 }
      }
    },
    parsed,
    { status: 'valid_non_object' }
  )

  assert.equal(diagnostics.finishReason, 'length')
  assert.equal(diagnostics.contentLengthBytes, 4)
  assert.equal(diagnostics.jsonParseStatus, 'valid_json')
  assert.equal(diagnostics.schemaStatus, 'valid_non_object')
  assert.equal(diagnostics.inputTokens, 14)
  assert.equal(diagnostics.outputTokens, 128)
  assert.equal(diagnostics.reasoningTokens, 111)
  assert.equal(diagnostics.totalTokens, 142)
  assert.equal(Object.hasOwn(diagnostics, 'content'), false)
  assert.equal(Object.hasOwn(diagnostics, 'value'), false)
  assert.ok(Math.abs(estimateSiliconFlowCost(diagnostics) - 0.0000236) < 1e-12)
})

await test('CherryIN retries one rate-limited request and does not log response bodies', async () => {
  let calls = 0
  let observedRetryDelay = null
  const provider = {
    name: 'CherryIN',
    baseUrl: 'https://open.cherryin.net/v1',
    apiKey: 'synthetic-test-key',
    maxRetries: 1
  }

  const result = await requestCompletion(
    provider,
    { model: 'synthetic' },
    {
      fetchImplementation: async (url, options) => {
        calls += 1
        assert.equal(url, 'https://open.cherryin.net/v1/chat/completions')
        assert.equal(options.method, 'POST')
        assert.ok(options.signal)
        if (calls === 1) {
          return new Response('synthetic rate-limit details', {
            status: 429,
            headers: { 'retry-after': '99' }
          })
        }
        return Response.json({ choices: [{ message: { content: '{"ok":true}' } }] })
      },
      retryDelayMs: 0,
      sleep: async (duration) => {
        observedRetryDelay = duration
      }
    }
  )

  assert.equal(calls, 2)
  assert.equal(observedRetryDelay, 30_000)
  assert.equal(result.choices[0].message.content, '{"ok":true}')
})

await test('HTTP 402 is not retried and the response body is suppressed', async () => {
  let calls = 0
  const provider = {
    name: 'CherryIN',
    baseUrl: 'https://open.cherryin.net/v1',
    apiKey: 'synthetic-test-key',
    maxRetries: 1
  }

  await assert.rejects(
    requestCompletion(
      provider,
      {},
      {
        fetchImplementation: async () => {
          calls += 1
          return new Response('synthetic billing details', { status: 402 })
        },
        retryDelayMs: 0,
        sleep: async () => {}
      }
    ),
    (error) => error.message === 'CherryIN: HTTP 402; response body suppressed'
  )
  assert.equal(calls, 1)
})

await test('actual role request routes to Luna without local spending limits', async () => {
  let calls = 0
  const result = await runRole('primary', {
    environment: lunaEnvironment,
    fetchImplementation: async (url, options) => {
      calls += 1
      assert.equal(url, 'https://api.openai.com/v1/chat/completions')
      assert.equal(JSON.parse(options.body).model, 'openai/gpt-6-luna')
      return Response.json({
        choices: [{ message: { content: JSON.stringify(primaryOutput) } }],
        usage: { prompt_tokens: 40, completion_tokens: 8, total_tokens: 48, cost: '0.00001' }
      })
    }
  })
  assert.equal(calls, 1)
  assert.equal(result.provider, 'openai')
})

await test('actual role request is OFF by default and rejects DeepSeek, fallback, and invalid models pre-request', async () => {
  let calls = 0
  const fetchImplementation = async () => {
    calls += 1
    return Response.json({})
  }
  assert.deepEqual(await runRole('primary', { environment: {}, fetchImplementation }), { status: 'disabled' })
  for (const settings of [
    { ...lunaEnvironment, AI_CI_PROVIDER: 'deepseek', AI_CI_MODEL: 'deepseek-chat' },
    { ...lunaEnvironment, AI_CI_FALLBACK_ENABLED: 'true' },
    { ...lunaEnvironment, AI_CI_MODEL: 'openai/invalid' }
  ])
    await assert.rejects(runRole('primary', { environment: settings, fetchImplementation }))
  assert.equal(calls, 0)
})

await test('actual role provider failure is surfaced without a fallback request', async () => {
  let calls = 0
  await assert.rejects(
    runRole('primary', {
      environment: lunaEnvironment,
      fetchImplementation: async () => {
        calls += 1
        return new Response('synthetic provider error', { status: 503 })
      }
    }),
    /OpenAI: HTTP 503/
  )
  assert.equal(calls, 1)
})

await test('role retries malformed structured output once without replaying the answer', async (t) => {
  const keys = [
    'CHERRYIN_BASE_URL',
    'CHERRYIN_API_KEY',
    'PRO_BOT_PRIMARY_MODEL',
    'PRO_BOT_PRIMARY_MAX_TOKENS',
    'PRO_BOT_ANNUAL_BUDGET_USD',
    'PRO_BOT_BUDGET_WARNING_USD',
    'GITHUB_STEP_SUMMARY'
  ]
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  Object.assign(process.env, {
    CHERRYIN_BASE_URL: sharedEnvironment.CHERRYIN_BASE_URL,
    CHERRYIN_API_KEY: sharedEnvironment.CHERRYIN_API_KEY,
    PRO_BOT_PRIMARY_MODEL: sharedEnvironment.PRO_BOT_PRIMARY_MODEL,
    PRO_BOT_PRIMARY_MAX_TOKENS: sharedEnvironment.PRO_BOT_PRIMARY_MAX_TOKENS,
    PRO_BOT_ANNUAL_BUDGET_USD: '20',
    PRO_BOT_BUDGET_WARNING_USD: '15'
  })
  delete process.env.GITHUB_STEP_SUMMARY
  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  })

  const rawAnswer = 'SYNTHETIC PRIVATE RAW ANSWER'
  let calls = 0
  let sawCorrection = false
  let replayedRawAnswer = false
  let fetchFailure
  let roleFailure
  try {
    await runRole('primary', {
      environment: lunaEnvironment,
      fetchImplementation: async (url, options) => {
        try {
          calls += 1
          const body = JSON.parse(options.body)
          if (calls === 1) {
            return Response.json({
              choices: [{ finish_reason: 'stop', message: { content: rawAnswer } }],
              usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10, cost: '0' }
            })
          }
          sawCorrection = body.messages.some(
            (message) =>
              message.content ===
              'Your prior response did not pass JSON validation. Return only this exact JSON object with no additional characters: {"type":"bug","priority":"P2","scope":"local"}.'
          )
          replayedRawAnswer = body.messages.some(
            (message) => typeof message.content === 'string' && message.content.includes(rawAnswer)
          )
          return Response.json({
            model: sharedEnvironment.PRO_BOT_PRIMARY_MODEL,
            choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(primaryOutput) } }],
            usage: { prompt_tokens: 10, completion_tokens: 12, total_tokens: 22, cost: 0 }
          })
        } catch (error) {
          fetchFailure = error
          throw error
        }
      }
    })
  } catch (error) {
    roleFailure = error
  }
  assert.equal(fetchFailure, undefined, fetchFailure?.message)
  assert.equal(roleFailure, undefined, roleFailure?.message)
  assert.equal(calls, 2)
  assert.equal(sawCorrection, true)
  assert.equal(replayedRawAnswer, false)
})

await test('native fetch timeout is bounded and handled', async () => {
  const server = createServer((request, response) => {
    if (request.url === '/chat/completions') return
    response.writeHead(404).end()
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  try {
    const address = server.address()
    await assert.rejects(
      requestCompletion(
        { name: 'Mock', baseUrl: `http://127.0.0.1:${address.port}`, apiKey: 'synthetic-test-key' },
        {},
        { maxRetries: 0, requestTimeoutMs: 80 }
      ),
      (error) => error.message === 'Mock: request failed or timed out; details suppressed'
    )
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})
