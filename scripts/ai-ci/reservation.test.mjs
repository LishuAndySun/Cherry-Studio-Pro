import assert from 'node:assert/strict'
import test from 'node:test'

import { reserveSlot } from './reservation.mjs'

const input = { owner: 'owner', repo: 'repo', token: 'test-token', commit: 'a'.repeat(40), slot: '2026-12-22-0800' }

void test('reserves exactly one shared ref for concurrent runs', async () => {
  const refs = new Set()
  const fetchImplementation = async (_url, options) => {
    const { ref, sha } = JSON.parse(options.body)
    assert.equal(sha, input.commit)
    assert.equal(ref, 'refs/tags/ai-ci-reservations/2026-12-22-0800')
    if (refs.has(ref)) return { status: 422 }
    refs.add(ref)
    return { status: 201 }
  }
  const results = await Promise.all(Array.from({ length: 20 }, () => reserveSlot({ ...input, fetchImplementation })))
  assert.equal(results.filter(Boolean).length, 1)
})

void test('fails closed for errors and malformed reservation details', async () => {
  await assert.rejects(reserveSlot({ ...input, fetchImplementation: async () => ({ status: 503 }) }), /HTTP 503/)
  await assert.rejects(reserveSlot({ ...input, slot: '2026-12-22-1200' }), /Invalid slot/)
  await assert.rejects(reserveSlot({ ...input, token: '' }), /Missing reservation token/)
})
