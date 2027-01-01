import { expect, test } from '@playwright/test'
import { login } from './helpers'

test('le guide s’affiche avec ses images et mène à l’écran', async ({ page }) => {
  await login(page, 'admin')
  await page.getByRole('link', { name: 'Aide' }).click()
  await page.getByRole('link', { name: /^Créer les classes/ }).click()
  const image = page.getByRole('img', { name: /Ouvrez Classes/ })
  await image.scrollIntoViewIfNeeded()
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0)
  await page.getByRole('link', { name: 'Ouvrir Classes' }).first().click()
  await expect(page).toHaveURL(/\/classrooms$/)
})

test('l’aide du parent tient sur un petit téléphone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await login(page, 'parent')
  await page.getByRole('link', { name: /Profil/ }).click()
  await page.getByRole('link', { name: 'Aide', exact: true }).click()
  await page.getByRole('link', { name: 'Installer l’application' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Installer l’application')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
