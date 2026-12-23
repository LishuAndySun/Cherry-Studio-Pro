import assert from 'node:assert/strict'
import test from 'node:test'

import { completionDiagnostics, parseStructuredContent, validateRoleOutput } from './pro-bot-provider-client.mjs'

const primaryOutput = { type: 'bug', priority: 'P2', scope: 'local', reason: 'Limited impact.' }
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
})
