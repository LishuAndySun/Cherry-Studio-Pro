// Derive a single reservation key from a scheduled event, not the runner clock.
// An atomic, persistent reservation is still required before any API request.
export function batchSlot({ eventName, schedule, scheduledAt }) {
  if (eventName !== 'schedule') throw new Error('AI batch requires a scheduled event')
  const slots = { '0 23 * * *': '0800', '0 13 * * *': '2200' }
  const slot = slots[schedule]
  if (!slot) throw new Error('Unsupported AI batch schedule')
  const timestamp = new Date(scheduledAt)
  if (!Number.isFinite(timestamp.getTime())) throw new Error('Invalid scheduled event time')
  const jst = new Date(timestamp.getTime() + 9 * 60 * 60 * 1000)
  const expectedHour = slot === '0800' ? 8 : 22
  if (jst.getUTCHours() !== expectedHour || jst.getUTCMinutes() !== 0) {
    throw new Error('Scheduled time does not match the batch slot')
  }
  return `${jst.toISOString().slice(0, 10)}-${slot}`
}

export async function reserveBatchSlot(input, reserve) {
  const slot = batchSlot(input)
  if (!(await reserve(slot))) throw new Error('AI batch slot already reserved')
  return slot
}
