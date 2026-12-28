import { afterEach, describe, expect, it, vi } from 'vitest'
import { OfflineFilesError, waitForOfflineFiles } from './offlineFiles'

function useWorker(answer: boolean) {
  const active = {
    postMessage: (_: unknown, [port]: MessagePort[]) => port!.postMessage(answer),
  }
  vi.stubGlobal('navigator', {
    serviceWorker: { getRegistration: () => Promise.resolve({}), ready: Promise.resolve({ active }) },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('Fichiers de l’application gardés sur l’appareil', () => {
  it('attend la réponse du service worker', async () => {
    useWorker(true)
    await expect(waitForOfflineFiles()).resolves.toBeUndefined()
  })

  it('signale un téléchargement interrompu', async () => {
    useWorker(false)
    await expect(waitForOfflineFiles()).rejects.toBeInstanceOf(OfflineFilesError)
  })

  it('n’attend rien sans service worker', async () => {
    vi.stubGlobal('navigator', {})
    await expect(waitForOfflineFiles()).resolves.toBeUndefined()
  })
})
