import '@testing-library/jest-dom/vitest'
import * as axeMatchers from 'vitest-axe/matchers'
import { afterAll, afterEach, beforeAll, expect } from 'vitest'
import { resetMockDb } from '../mocks/db'
import { server } from '../mocks/node'

expect.extend(axeMatchers)

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

afterEach(() => {
  server.resetHandlers()
  resetMockDb({ latencyMs: 0, errorMode: 'none' })
  if (typeof document !== 'undefined') {
    document.cookie = 'edumanage_mock_refresh=; Path=/; Max-Age=0'
  }
})

afterAll(() => {
  server.close()
})
