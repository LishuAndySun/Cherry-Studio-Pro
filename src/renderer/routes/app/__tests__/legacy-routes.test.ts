import { describe, expect, it } from 'vitest'

import { Route as LaunchpadRoute } from '../launchpad'
import { Route as ReleaseNotesRoute } from '../release-notes'

describe('deprecated routes', () => {
  it.each([LaunchpadRoute, ReleaseNotesRoute])('redirects old routes to chat', (route) => {
    const beforeLoad = route.options.beforeLoad as () => void
    expect(beforeLoad).toThrow(
      expect.objectContaining({ options: expect.objectContaining({ to: '/app/chat', replace: true }) })
    )
  })
})
