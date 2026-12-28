import { expect, test } from '@playwright/test'
import {
  login,
  openMathGrid,
  PASSWORD,
  prepareOffline,
  readLocalGrids,
  saveFirstGrade,
} from './helpers'

test('saisie sans réseau, application rouverte, puis synchronisation', async ({
  page,
  context,
}) => {
  await openMathGrid(page)
  await prepareOffline(page)

  await context.setOffline(true)
  await saveFirstGrade(page, '16')
  await expect(page.getByText(/1 note gardée sur cet appareil/)).toBeVisible()

  // Rechargement sans aucun réseau : l'application s'ouvre et la note est là
  await page.reload()
  await expect(page.getByLabel(/^Note de /).first()).toHaveValue('16')
  await expect(page.getByText('Hors connexion.')).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('Hors connexion.')).toBeHidden()
  // Le serveur simulé oublie les sessions au rechargement : même parcours qu'une session expirée
  // pendant la coupure. L'envoi reprend dès la reconnexion.
  const reauth = page.getByRole('dialog', { name: 'Votre session a expiré' })
  await reauth.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD)
  await reauth.getByRole('button', { name: 'Continuer' }).click()
  await expect(reauth).toBeHidden()
  await expect.poll(() => readLocalGrids(page)).toEqual([])
  await expect(page.getByLabel(/^Note de /).first()).toHaveValue('16')
})

test('un conflit se règle sans rien écraser', async ({ page, context }) => {
  await openMathGrid(page)
  await prepareOffline(page)
  await context.setOffline(true)
  await saveFirstGrade(page, '16')
  await expect(page.getByText(/1 note gardée/)).toBeVisible()

  await page.getByRole('button', { name: 'Panneau simulation' }).click()
  await page.getByLabel('Créer un conflit à la prochaine synchronisation').check()
  await page.getByRole('button', { name: 'Fermer le panneau de simulation' }).click()
  await context.setOffline(false)

  await page.getByRole('link', { name: 'Voir mes grilles', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Notes à départager' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Prendre la note de l’école/ })).toBeVisible()
  await page.getByRole('button', { name: /^Garder ma note : 16/ }).click()
  await expect(page.getByText(/Aucune grille sur cet appareil/)).toBeVisible()
  expect(await readLocalGrids(page)).toEqual([])
})

test('la déconnexion prévient puis efface les données de l’appareil', async ({
  page,
  context,
}) => {
  await openMathGrid(page)
  await prepareOffline(page)
  await context.setOffline(true)
  await saveFirstGrade(page, '16')
  await expect(page.getByText(/1 note gardée/)).toBeVisible()
  expect(await readLocalGrids(page)).toHaveLength(1)
  // Coupure simulée avant le retour du vrai réseau : sinon la note peut partir entre les deux
  await page.getByRole('button', { name: 'Panneau simulation' }).click()
  await page.getByLabel('Couper le réseau').check()
  await context.setOffline(false)
  await saveFirstGrade(page, '15')
  await expect(page.getByText(/1 note gardée/)).toBeVisible()

  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await page.getByRole('button', { name: 'Effacer et se déconnecter' }).click()
  await expect(page).toHaveURL(/login/)
  expect(await readLocalGrids(page)).toEqual([])
})

test('application installable, sans donnée d’élève ni jeton en cache', async ({ page }) => {
  await login(page, 'admin')
  await page.getByRole('link', { name: 'Élèves', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const manifest = await page.evaluate(async () => {
    const href = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href
    return (await (await fetch(href)).json()) as {
      name: string
      lang: string
      display: string
      icons: { src: string; sizes: string; purpose?: string }[]
    }
  })
  expect(manifest).toMatchObject({ name: 'EduManage', lang: 'fr', display: 'standalone' })
  expect(manifest.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512', '512x512'])
  for (const icon of manifest.icons) {
    expect((await page.request.get(icon.src)).headers()['content-type']).toBe('image/png')
  }

  // Chromium vérifie lui-même les critères d'installation
  const cdp = await page.context().newCDPSession(page)
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  expect(
    installabilityErrors.filter((e) => e.errorId !== 'in-incognito').map((e) => e.errorId),
  ).toEqual([])

  const readCache = () =>
    page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      urls.push(...(await cache.keys()).map((request) => new URL(request.url).pathname))
    }
    return urls
  })
  // La démo garde ses fichiers quelques secondes après l'ouverture
  await expect.poll(readCache, { timeout: 20_000 }).toContain('/index.html')
  const cachedUrls = await readCache()
  expect(cachedUrls.filter((url) => url.startsWith('/api/'))).toEqual([])
  const { origins } = await page.context().storageState()
  const storedNames = origins.flatMap((origin) => origin.localStorage.map((item) => item.name))
  // Cookies du serveur simulé, absents en production
  expect(storedNames.filter((name) => name !== '__msw-cookie-store__')).toEqual([])
})

test('l’application s’affiche chez qui avait ouvert l’ancienne démo', async ({ page }) => {
  await page.goto('/manifest.webmanifest')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/mockServiceWorker.js')
    await navigator.serviceWorker.ready
  })
  await login(page, 'admin')
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible()
})
