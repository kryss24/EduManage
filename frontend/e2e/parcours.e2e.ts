import { expect, test } from '@playwright/test'
import { login, openMathGrid, saveFirstGrade } from './helpers'

test.describe('Connexion : chaque rôle arrive chez lui', () => {
  for (const [account, path, heading] of [
    ['admin', '/dashboard', 'Tableau de bord'],
    ['teacher', '/dashboard', 'Bonjour Carine'],
    ['cashier', '/finance', 'Centre financier'],
    ['parent', '/parent', 'Grace Kamga'],
  ] as const) {
    test(account, async ({ page }) => {
      await login(page, account)
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
    })
  }
})

test('un enseignant enregistre une note en ligne', async ({ page }) => {
  await openMathGrid(page)
  await saveFirstGrade(page, '17')
  await expect(page.getByText('1 note enregistrée avec succès.')).toBeVisible()
  await page.getByRole('button', { name: '← Retour aux notes' }).click()
  await page.goBack()
  await expect(page.getByLabel(/^Note de /).first()).toHaveValue('17')
})

test('un double clic n’enregistre qu’un seul paiement', async ({ page }) => {
  await login(page, 'cashier')
  await page.getByRole('tab', { name: 'Pensions & Encaissements' }).click()
  await page.getByRole('button', { name: /^Ewane Chantal.*DEMO-A-0003/ }).click()
  await expect(page.getByRole('heading', { name: /^Fiche pension/ })).toBeVisible()
  const heading = page.getByRole('heading', { name: /^Paiements enregistrés/ })
  const before = Number(/\((\d+)\)/.exec(await heading.innerText())![1])
  await page.getByRole('button', { name: 'Enregistrer un paiement' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Montant à encaisser (FCFA)').fill('5000')
  await dialog.getByRole('button', { name: 'Confirmer l’encaissement' }).dblclick()
  await expect(dialog.getByText('Paiement enregistré')).toBeVisible()
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).click()
  await expect(heading).toHaveText(`Paiements enregistrés (${before + 1})`)
})

test.describe('Appel sur un petit téléphone', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test("l'enseignant fait l'appel de sa classe", async ({ page }) => {
    // Un mercredi matin : les appels suivent la date du jour
    await page.clock.setFixedTime(new Date('2027-01-13T10:00:00'))
    await login(page, 'teacher')
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
    await page.getByRole('link', { name: 'Mes cours' }).click()
    await page.getByRole('link', { name: 'Faire l’appel, Matin, CP1' }).click()
    await page.getByRole('button', { name: 'Absent' }).first().click()
    await expect(page.getByText(/présents, 1 absent, 0 retard$/)).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Terminer l’appel' }).click()
    await expect(page.getByText('Terminé à 10:00')).toBeVisible()
  })
})

test.describe('Espace parent sur un petit téléphone', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test('chaque page tient en 360 px, sans téléchargement de bulletin', async ({ page }) => {
    await login(page, 'parent')
    for (const label of ['Résultats', 'Assistance', 'Notifications', 'Profil', 'Accueil']) {
      await page
        .getByRole('navigation', { name: 'Navigation parent' })
        .getByRole('link', { name: new RegExp(`^${label}`) })
        .click()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow, label).toBeLessThanOrEqual(0)
      await expect(page.getByRole('button', { name: /télécharger.*bulletin/i })).toHaveCount(0)
    }
  })
})
