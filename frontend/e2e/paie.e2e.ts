import { expect, test } from '@playwright/test'
import { login } from './helpers'

const NAME = 'Paul Essomba'

/** Le mois dernier est terminé : ses heures sont toutes relevées. */
function lastMonth(): string {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`
}

test('heures d’un vacataire validées, puis payées au montant calculé', async ({ page }) => {
  await login(page, 'admin')
  await page.getByRole('link', { name: 'Finance' }).click()
  await page.getByRole('tab', { name: 'Heures' }).click()
  await page.getByLabel('Mois', { exact: true }).selectOption(lastMonth())
  await page.getByRole('link', { name: `Voir les heures de ${NAME}` }).click()
  await page.getByRole('button', { name: 'Valider les 3 cours' }).click()
  await expect(page.getByText('3 cours validés.')).toBeVisible()
  await page.getByRole('link', { name: 'Retour aux heures' }).click()

  await page.getByRole('tab', { name: 'Salaires' }).click()
  await page.getByLabel('Mois de paie').fill(lastMonth())
  const row = page.getByRole('row').filter({ hasText: NAME })
  await row.getByRole('button', { name: 'Payer le salaire' }).click()
  const dialog = page.getByRole('dialog', { name: `Payer le salaire de ${NAME}` })
  await expect(dialog.getByText(/validées × 1.500 FCFA/)).toBeVisible()
  await expect(dialog.getByLabel(/Montant/)).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Confirmer le paiement' }).click()
  await expect(page.getByText(`Salaire payé pour ${NAME}`)).toBeVisible()
  await expect(row.getByText('Payé', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Heures' }).click()
  await page.getByLabel('Mois', { exact: true }).selectOption(lastMonth())
  await page.getByRole('link', { name: `Voir les heures de ${NAME}` }).click()
  await page.getByRole('button', { name: /^Validées/ }).click()
  await page.getByRole('button', { name: /^Voir / }).first().click()
  await expect(page.getByText('Ce cours est payé.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retirer du prochain salaire' })).toBeDisabled()
})
