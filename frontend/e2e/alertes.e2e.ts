import { expect, test, type Page } from '@playwright/test'
import { login } from './helpers'

// Le navigateur allégé que Playwright prend par défaut refuse toujours les notifications
test.use({ viewport: { width: 360, height: 800 }, channel: 'chromium' })

/** Le service d'envoi du navigateur n'existe pas ici : seule son adresse est simulée. */
async function installPushService(page: Page) {
  await page.addInitScript(() => {
    let current: unknown = null
    const endpoint = 'https://fcm.googleapis.com/fcm/send/essai'
    Object.assign(PushManager.prototype, {
      getSubscription: () => Promise.resolve(current),
      subscribe: () => {
        current = {
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh: 'cle', auth: 'secret' } }),
          unsubscribe: () => Promise.resolve(((current = null), true)),
        }
        return Promise.resolve(current)
      },
    })
  })
}

const shown = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const alerts = await registration.getNotifications()
    return alerts.map(({ title, body }) => ({ title, body }))
  })

test('alertes activées, message reçu puis touché', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['notifications'])
  await installPushService(page)
  await login(page, 'parent')
  await page.getByRole('link', { name: /^Notifications/ }).click()
  await page.getByRole('button', { name: 'Activer les alertes' }).click()
  await expect(page.getByText('Alertes activées sur cet appareil.')).toBeVisible()
  await page.getByRole('link', { name: /Profil/ }).click()
  await page.getByRole('button', { name: 'Envoyer un essai' }).click()
  await expect.poll(() => shown(page)).toHaveLength(1)

  // Un vrai message, tel que le serveur l'envoie, remis au service worker par le navigateur
  const devtools = await context.newCDPSession(page)
  const versions = new Promise<string>((resolve) =>
    devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      if (registrations[0]) resolve(registrations[0].registrationId)
    }),
  )
  await devtools.send('ServiceWorker.enable')
  const message = {
    origin: new URL(baseURL!).origin,
    registrationId: await versions,
    data: JSON.stringify({
      title: 'École Les Palmiers',
      body: 'Marie-Claire est notée absente ce matin.',
      url: '/parent/attendance',
      tag: 'absence',
    }),
  }
  // Sur une machine lente, le navigateur perd parfois cette remise simulée : elle est refaite.
  // Même étiquette, donc une seule alerte affichée.
  await expect(async () => {
    await devtools.send('ServiceWorker.deliverPushMessage', message)
    await expect
      .poll(() => shown(page), { timeout: 3_000 })
      .toContainEqual({
        title: 'École Les Palmiers',
        body: 'Marie-Claire est notée absente ce matin.',
      })
  }).toPass({ timeout: 15_000 })
  expect(await shown(page)).toHaveLength(2)

  const [worker] = context.serviceWorkers()
  await worker!.evaluate(`self.registration.getNotifications({ tag: 'absence' }).then(([notification]) => {
    self.dispatchEvent(new NotificationEvent('notificationclick', { notification }))
  })`)
  // Sans rechargement : la session de démonstration ne survivrait pas
  await expect(page.getByRole('heading', { name: 'Absences', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/parent\/attendance$/)
})
