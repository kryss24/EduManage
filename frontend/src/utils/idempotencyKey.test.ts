import { afterEach, expect, it, vi } from 'vitest'
import { createIdempotencyKey } from './idempotencyKey'

afterEach(() => vi.unstubAllGlobals())

it('donne un UUID même sur un ancien téléphone', () => {
  const { crypto } = globalThis
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  expect(createIdempotencyKey()).toMatch(uuid)
  expect(createIdempotencyKey()).not.toBe(createIdempotencyKey())
})
