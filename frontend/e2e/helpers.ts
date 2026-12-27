import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'DemoPassword2026!'
export const ACCOUNTS = {
  admin: 'admin@ecole-demo-a.test',
  teacher: 'enseignant.cp1.fr@ecole-demo-a.test',
  cashier: 'caisse@ecole-demo-a.test',
  cashierParent: 'caisse.parent@ecole-demo-a.test',
  parent: 'parent@ecole-demo-a.test',
}

export async function login(page: Page, account: keyof typeof ACCOUNTS) {
  await page.goto('/login')
  await page.getByLabel('Adresse e-mail').fill(ACCOUNTS[account])
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).not.toHaveURL(/login/)
}

/** Grille de mathématiques de CP1, ouverte depuis le tableau de bord. */
export async function openMathGrid(page: Page) {
  await login(page, 'teacher')
  await page.getByRole('link', { name: 'Continuer les notes de Mathématiques, CP1' }).click()
  await expect(page.getByLabel(/^Note de /).first()).toBeVisible()
}

export async function prepareOffline(page: Page) {
  await page.getByRole('button', { name: 'Préparer hors connexion' }).click()
  await page.getByRole('button', { name: 'Garder cette grille' }).click()
  await expect(page.getByText(/Grille prête hors connexion/)).toBeVisible()
}

export async function saveFirstGrade(page: Page, value: string) {
  await page.getByLabel(/^Note de /).first().fill(value)
  await page.getByRole('button', { name: 'Enregistrer' }).first().click()
}

/** Contenu des grilles gardées sur l'appareil. */
export function readLocalGrids(page: Page): Promise<unknown[]> {
  return page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const opening = indexedDB.open('edumanage-hors-ligne')
        opening.onerror = () => reject(opening.error)
        opening.onsuccess = () => {
          const db = opening.result
          if (!db.objectStoreNames.contains('grids')) return resolve([])
          const reading = db.transaction('grids').objectStore('grids').getAll()
          reading.onsuccess = () => {
            db.close()
            resolve(reading.result)
          }
        }
      }),
  )
}
