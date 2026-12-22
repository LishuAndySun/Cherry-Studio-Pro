import assert from 'node:assert/strict'
import test from 'node:test'

import { batchSlot, reserveBatchSlot } from './batch-slot.mjs'

void test('maps both UTC schedules to their JST date and time', () => {
  assert.equal(
    batchSlot({ eventName: 'schedule', schedule: '0 23 * * *', scheduledAt: '2026-12-21T23:00:00Z' }),
    '2026-12-22-0800'
  )
  assert.equal(
    batchSlot({ eventName: 'schedule', schedule: '0 13 * * *', scheduledAt: '2026-12-22T13:00:00Z' }),
    '2026-12-22-2200'
  )
})

void test('uses the JST calendar date at the slot boundary and fails closed after it passes', () => {
  assert.equal(
    batchSlot({ eventName: 'schedule', schedule: '0 23 * * *', scheduledAt: '2026-12-21T23:59:59Z' }),
    '2026-12-22-0800'
  )
  assert.throws(() => batchSlot({ eventName: 'schedule', schedule: '0 23 * * *', scheduledAt: '2026-12-22T00:00:00Z' }))
  assert.equal(
    batchSlot({ eventName: 'schedule', schedule: '0 13 * * *', scheduledAt: '2026-12-22T13:59:59Z' }),
    '2026-12-22-2200'
  )
  assert.throws(() => batchSlot({ eventName: 'schedule', schedule: '0 13 * * *', scheduledAt: '2026-12-22T14:00:00Z' }))
})

void test('rejects manual, unknown, and mismatched schedules', () => {
  const input = { eventName: 'schedule', schedule: '0 13 * * *', scheduledAt: '2026-12-22T13:00:00Z' }
  for (const change of [
    { eventName: 'workflow_dispatch' },
    { schedule: '* * * * *' },
    { scheduledAt: '2026-12-22T14:00:00Z' }
  ]) {
    assert.throws(() => batchSlot({ ...input, ...change }))
  }
})

void test('rejects duplicate reservations before a request can be made', async () => {
  const slots = new Set()
  const reserve = async (slot) => {
    if (slots.has(slot)) return false
    slots.add(slot)
    return true
  }
  const input = { eventName: 'schedule', schedule: '0 13 * * *', scheduledAt: '2026-12-22T13:00:00Z' }
  await reserveBatchSlot(input, reserve)
  await assert.rejects(reserveBatchSlot(input, reserve), /already reserved/)
})
