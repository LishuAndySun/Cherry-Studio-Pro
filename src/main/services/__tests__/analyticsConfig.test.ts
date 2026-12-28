import { afterEach, expect, it, vi } from 'vitest'

import { requestExperiment } from '@cherrystudio/analytics-client'

import { analyticsOrigin, experimentHints } from '../analytics/config'

vi.mock('electron', () => ({ app: { isPackaged: true } }))
vi.mock('@application', async () => (await import('@test-mocks/main/application')).mockApplicationFactory({}))

afterEach(() => vi.unstubAllGlobals())

it('does not fetch upstream experiment configuration', async () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  expect(await experimentHints()).toBeUndefined()
  expect(request).not.toHaveBeenCalled()
})

it('reads only the selected public configuration and sends events without credentials', async () => {
  const request = vi.fn(async () => Response.json({ success: true }))
  vi.stubGlobal('fetch', request)
  const { signal } = new AbortController()
  const key = 'cherrystudio.onboarding-login'
  const check = { check_only: true }
  const batch = { assignment_id: crypto.randomUUID(), withdraw: true }
  await requestExperiment(analyticsOrigin(), key, signal, 'decide', check)
  await requestExperiment(analyticsOrigin(), key, signal, 'events', batch)
  for (const [path, body] of [
    ['experiments/decide', check],
    ['experiments/events', batch]
  ] as const) {
    expect(request).toHaveBeenCalledWith(`https://analytics.cherry-ai.com/api/${path}?experiment_id=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: expect.anything()
    })
  }
})
