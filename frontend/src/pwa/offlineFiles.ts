/** Un réseau lent met parfois près d'une minute à tout télécharger. */
const MAX_WAIT_MS = 90_000

export class OfflineFilesError extends Error {}

/**
 * Attend que l'application elle-même soit gardée sur l'appareil. Sans ses fichiers, une grille
 * gardée ne pourrait pas être rouverte sans réseau.
 */
export async function waitForOfflineFiles(): Promise<void> {
  const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
  // Développement, ou navigateur sans cette fonction : rien à attendre
  if (!(await container?.getRegistration())) return

  const { port1, port2 } = new MessageChannel()
  await new Promise<void>((resolve, reject) => {
    const fail = () => reject(new OfflineFilesError())
    const timer = setTimeout(fail, MAX_WAIT_MS)
    port1.onmessage = (event: MessageEvent<boolean>) => {
      clearTimeout(timer)
      if (event.data) resolve()
      else fail()
    }
    void container!.ready.then(({ active }) =>
      active?.postMessage({ type: 'KEEP_FILES' }, [port2]),
    )
  }).finally(() => port1.close())
}
