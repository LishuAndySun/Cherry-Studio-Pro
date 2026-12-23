import assert from 'node:assert/strict'
import test from 'node:test'

import { classify, labelPlan } from './classify.mjs'
import { applyLabels } from './label.mjs'

void test('classifies translation and advanced technical requests deterministically', () => {
  assert.equal(classify('Please translate this'), 'ai:translate')
  assert.equal(classify('Crash report', 'Here is a stack trace and suspected memory leak'), 'ai:advanced')
  assert.equal(classify('Feature request'), null)
  assert.equal(classify('Translate this crash stack trace'), 'ai:translate')
})

void test('defaults to Primary and preserves a manually submitted pending label', () => {
  assert.deepEqual(labelPlan('Simple question', '', []), ['ai:pending'])
  assert.deepEqual(labelPlan('Translate this', '', []), ['ai:translate'])
  assert.deepEqual(labelPlan('Crash stack trace', '', []), ['ai:advanced'])
  assert.deepEqual(labelPlan('simple', '', ['ai:pending']), [])
  assert.deepEqual(labelPlan('simple', '', ['ai:advanced']), [])
})

void test('adds labels once and surfaces permission failures', async () => {
  const env = {
    GH_REPOSITORY: 'owner/repo',
    GH_NUMBER: '4',
    GH_TITLE: 'Please translate',
    GH_BODY: '',
    GH_LABELS: '[]',
    GH_TOKEN: 'mock'
  }
  const calls = []
  const request = async (url, options) => {
    calls.push({ url, options })
    return new Response('[]', { status: 200 })
  }
  assert.equal(await applyLabels({ env, request }), 'labeled')
  assert.deepEqual(JSON.parse(calls[0].options.body), { labels: ['ai:translate'] })
  assert.equal(await applyLabels({ env: { ...env, GH_LABELS: '[{"name":"ai:translate"}]' }, request }), 'unchanged')
  assert.equal(calls.length, 1)
  await assert.rejects(applyLabels({ env, request: async () => new Response('', { status: 403 }) }), /HTTP 403/)
})
