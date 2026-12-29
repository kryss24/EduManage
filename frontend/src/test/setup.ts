import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import * as axeMatchers from 'vitest-axe/matchers'
import { afterAll, afterEach, beforeAll, expect } from 'vitest'
import { resetMockDb } from '../mocks/db'
import { server } from '../mocks/node'

expect.extend(axeMatchers)

// Les pages sont chargées à la demande : 1 s (défaut) ne suffit pas toujours en CI
configure({ asyncUtilTimeout: 5000 })

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' })

  // Contourne le bug Vitest/jsdom 30 sur FormData + Blob multipart lors des uploads vers MSW Node
  const nodeBufferId = 'node:' + 'buffer'
  const { File: NodeFile } = (await import(/* @vite-ignore */ nodeBufferId)) as {
    File: typeof File
  }
  const sampleFd = await new Request('http://localhost', {
    method: 'POST',
    body: new URLSearchParams(),
  }).formData()
  const NativeFormData = sampleFd.constructor as typeof FormData
  const mswFetch = globalThis.fetch

  // À la lecture, Node crée des fichiers avec `File` : celui de jsdom ne lui convient pas
  const readForm = Request.prototype.formData
  Request.prototype.formData = async function (this: Request) {
    const jsdomFile = globalThis.File
    globalThis.File = NodeFile
    try {
      return await readForm.call(this)
    } finally {
      globalThis.File = jsdomFile
    }
  }

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.body && typeof FormData !== 'undefined' && init.body instanceof FormData) {
      const converted = new NativeFormData()
      for (const [key, value] of init.body.entries()) {
        if (typeof value !== 'string' && typeof value.arrayBuffer === 'function') {
          const bytes = await value.arrayBuffer()
          const filename = 'name' in value && typeof value.name === 'string' ? value.name : 'blob'
          converted.append(
            key,
            new NodeFile([bytes], filename, { type: value.type }) as unknown as Blob,
          )
        } else {
          converted.append(key, value)
        }
      }
      return mswFetch(input, { ...init, body: converted })
    }
    return mswFetch(input, init)
  }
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
