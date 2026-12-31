import { expect, test, type Page } from '@playwright/test'
import { encode } from 'uqr'
import { login } from './helpers'

test.use({ viewport: { width: 360, height: 800 } })

interface Week {
  classrooms: { name: string; pupils: { card_code: string }[] }[]
}

/** Une caméra dont on choisit ce qu'elle filme : les QR sont lus comme sur un vrai téléphone. */
async function installCamera(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const context = canvas.getContext('2d')!
      setInterval(() => {
        context.fillStyle = '#d8d2c4'
        context.fillRect(0, 0, 640, 480)
        const rows = (window as { filmed?: boolean[][] }).filmed
        if (!rows) return
        const side = Math.floor(300 / rows.length)
        context.fillStyle = '#fff'
        context.fillRect(140, 60, 360, 360)
        context.fillStyle = '#000'
        rows.forEach((row, y) =>
          row.forEach((isBlack, x) => {
            if (isBlack) context.fillRect(170 + x * side, 90 + y * side, side, side)
          }),
        )
      }, 60)
      return canvas.captureStream(15)
    }
  })
}

const film = (page: Page, code: string) =>
  page.evaluate(
    (rows) => {
      ;(window as { filmed?: boolean[][] }).filmed = rows
    },
    encode(code, { border: 0 }).data,
  )

const readWeek = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Week | undefined>((resolve, reject) => {
        const opening = indexedDB.open('edumanage-hors-ligne')
        opening.onerror = () => reject(opening.error)
        opening.onsuccess = () => {
          const db = opening.result
          if (!db.objectStoreNames.contains('weeks')) return db.close(), resolve(undefined)
          const reading = db.transaction('weeks').objectStore('weeks').getAll()
          reading.onsuccess = () => {
            db.close()
            resolve((reading.result[0] as { week: Week } | undefined)?.week)
          }
        }
      }),
  )

test('cartes scannées, réseau coupé avant la fin, appel envoyé au retour', async ({
  page,
  context,
}) => {
  await installCamera(page)
  await page.clock.setFixedTime(new Date('2027-01-13T07:32:00'))
  await login(page, 'teacher')
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
  await page.getByRole('link', { name: 'Mes cours' }).click()
  await expect.poll(async () => (await readWeek(page))?.classrooms.length).toBeGreaterThan(0)
  const { pupils } = (await readWeek(page))!.classrooms.find((c) => c.name === 'CP1')!

  await page.getByRole('link', { name: 'Faire l’appel, Matin, CP1' }).click()
  await page.getByRole('link', { name: 'Scanner les cartes' }).click()
  await film(page, pupils[0]!.card_code)
  await expect(page.getByText(`1 élève scanné sur ${pupils.length}`)).toBeVisible()
  await context.setOffline(true)
  await film(page, pupils[1]!.card_code)
  await expect(page.getByText(`2 élèves scannés sur ${pupils.length}`)).toBeVisible()

  await page.getByRole('button', { name: 'Continuer vers l’appel' }).click()
  await page.getByRole('button', { name: 'Présent' }).first().click()
  await page.getByRole('button', { name: 'Confirmer et terminer l’appel' }).click()
  await expect(page.getByRole('heading', { name: 'À envoyer (1)' })).toBeVisible()
  await expect(page.getByText(/^Appel de CP1, Matin, 07:30.*: 3 présents/)).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: /^À envoyer/ })).toBeHidden()
  await expect(page.getByText('Terminé à 07:32')).toBeVisible()
})
