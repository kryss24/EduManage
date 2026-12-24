import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const ROOT = resolve('dist-e2e')
const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.webmanifest': 'application/manifest+json',
}

/** Sert le build ; changer `version` revient à déployer une nouvelle version. */
let version = 1
let server: Server
let url: string

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const wanted = join(ROOT, new URL(request.url ?? '/', 'http://localhost').pathname)
    const file =
      wanted.startsWith(ROOT) && existsSync(wanted) && statSync(wanted).isFile()
        ? wanted
        : join(ROOT, 'index.html')
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    })
    if (file.endsWith('sw.js')) response.end(`${readFileSync(file, 'utf8')}\n// ${version}`)
    else createReadStream(file).pipe(response)
  })
  await new Promise<void>((done) => server.listen(0, 'localhost', done))
  url = `http://localhost:${(server.address() as AddressInfo).port}/login`
})
test.afterAll(() => server.close())

test('l’application restée en veille trouve et applique la nouvelle version', async ({ page }) => {
  await page.goto(url)
  await expect(page.getByLabel('Adresse e-mail')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)

  const wakeUp = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const prompt = page.getByText('Nouvelle version disponible.')
  // Laisse finir la recherche faite par le navigateur à l'ouverture
  await page.waitForTimeout(3000)
  version = 2
  await wakeUp()
  await expect(prompt).toBeVisible()

  await page.getByRole('button', { name: 'Recharger' }).click()
  await page.waitForEvent('load')
  await expect(page.getByLabel('Adresse e-mail')).toBeVisible()
  await expect(prompt).toBeHidden()
  expect(
    await page.evaluate(async () =>
      Boolean((await navigator.serviceWorker.getRegistration())?.waiting),
    ),
  ).toBe(false)
})
