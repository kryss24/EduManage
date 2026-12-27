import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { login, openMathGrid, prepareOffline } from './helpers'

/** Contrastes compris, contrairement aux tests jsdom. */
async function expectAccessible(page: Page, name: string) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/^Chargement/)).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
    name,
  ).toEqual([])
}

test('accessibilité des écrans de la direction', async ({ page }) => {
  await login(page, 'admin')
  await expectAccessible(page, 'Tableau de bord')
  const nav = page.getByRole('navigation', { name: 'Navigation principale' })
  for (const name of [
    'Classes',
    'Élèves',
    'Enseignants',
    'Matières',
    'Notes',
    'Finance',
    'Paramètres',
  ]) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expectAccessible(page, name)
  }
})

test('accessibilité de la saisie et des grilles hors connexion', async ({ page }) => {
  await openMathGrid(page)
  await expectAccessible(page, 'Saisie des notes')
  await prepareOffline(page)
  await page.getByRole('link', { name: 'Voir mes grilles hors connexion' }).click()
  await expectAccessible(page, 'Mes grilles hors connexion')
})

test('accessibilité des documents légaux et de la première connexion', async ({ page }) => {
  for (const path of [
    '/confidentialite',
    '/cookies',
    '/conditions-utilisation',
    '/mentions-legales',
  ]) {
    await page.goto(path)
    await expectAccessible(page, path)
  }
  await login(page, 'cashierParent')
  await page.getByRole('button', { name: 'Ouvrir le carnet : Espace parent' }).click()
  await expect(page.getByRole('heading', { name: 'Avant de commencer' })).toBeVisible()
  await expectAccessible(page, 'Première connexion')
})

test('l’application s’affiche vite sur un réseau lent, et encore plus au retour', async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  // Environ une 3G correcte : 1,6 Mbit/s, 150 ms de latence
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  })
  const measure = async () => {
    const start = Date.now()
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
    return Date.now() - start
  }
  const first = await measure()
  await page.waitForFunction(async () => (await caches.keys()).length > 0)
  const second = await measure()
  console.log(`Première visite : ${first} ms ; visite suivante : ${second} ms`)
  expect(first).toBeLessThan(10_000)
  expect(second).toBeLessThan(4_000)
})
