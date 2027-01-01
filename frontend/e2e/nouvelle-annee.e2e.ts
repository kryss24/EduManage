import { expect, test } from '@playwright/test'
import { login } from './helpers'

test('nouvelle année préparée par questions, puis élèves réinscrits', async ({ page }) => {
  await login(page, 'admin')
  await page.getByRole('link', { name: 'Paramètres' }).click()
  await page.getByRole('tab', { name: 'Année et niveaux' }).click()
  await page.getByRole('button', { name: 'Nouvelle année scolaire' }).click()
  await expect(page.getByLabel('Nom de l’année')).toHaveValue('2026-2027')

  const next = page.getByRole('button', { name: 'Suivant' })
  await next.click()
  await page.getByLabel('Places en CP1').fill('45')
  await next.click()
  await page.getByLabel('Anglais en CE1').selectOption({ label: 'À pourvoir' })
  await next.click()
  await page.getByRole('radio', { name: 'Oui, avec une hausse' }).check()
  await page.getByLabel('Hausse', { exact: true }).fill('10')
  await expect(page.getByLabel('Pension de CE1 en 2026-2027')).toHaveValue(/^176\s000$/)
  await next.click()
  await expect(page.getByText('Et les élèves sous cette moyenne ?')).toBeVisible()
  await next.click()

  await expect(page.getByText('Hausse de 10 %, 4 classes')).toBeVisible()
  await page.getByRole('button', { name: 'Créer l’année 2026-2027' }).click()
  await expect(page.getByText('L’année 2026-2027 est créée.')).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: '2026-2027' })
  await expect(row.getByText('À venir')).toBeVisible()
  await expect(row.getByText(/à réinscrire/)).toBeVisible()
  await expect(row.getByRole('button', { name: 'Faire passer les élèves' })).toBeVisible()
})
