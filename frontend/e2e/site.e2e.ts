import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'

interface Route {
  src?: string
  dest?: string
  status?: number
  headers?: Record<string, string>
  continue?: boolean
  handle?: 'filesystem'
}

const ROOT = resolve('dist-e2e')
const { routes } = JSON.parse(readFileSync('vercel-output.json', 'utf8')) as { routes: Route[] }
const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
}

const fileOf = (path: string) => {
  const file = join(ROOT, path)
  return file.startsWith(ROOT) && existsSync(file) && statSync(file).isFile() ? file : null
}

/** Applique `vercel-output.json` comme l'hébergeur : en-têtes, adresses et code 404. */
function answer(path: string) {
  const headers: Record<string, string> = {}
  for (const route of routes) {
    if (route.handle) {
      const file = fileOf(path)
      if (file) return { file, status: 200, headers }
      continue
    }
    const match = new RegExp(route.src!).exec(path)
    if (!match) continue
    Object.assign(headers, route.headers)
    if (route.continue) continue
    const file = fileOf(route.dest!.replace('$1', match[1] ?? ''))
    return { file: file!, status: route.status ?? 200, headers }
  }
  throw new Error(`Aucune règle pour ${path}`)
}

let server: Server
let url: string

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const { file, status, headers } = answer(new URL(request.url!, 'http://localhost').pathname)
    response.writeHead(status, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      ...headers,
    })
    createReadStream(file).pipe(response)
  })
  await new Promise<void>((done) => server.listen(0, 'localhost', done))
  url = `http://localhost:${(server.address() as AddressInfo).port}`
})
test.afterAll(() => server.close())

test('la politique de sécurité laisse fonctionner toute l’application', async ({ page }) => {
  const blocked: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) blocked.push(message.text())
  })
  const response = await page.goto(`${url}/login`)
  expect(response!.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  await expect(page).toHaveTitle('Connexion | EduManage')

  await page.getByRole('button', { name: /^Administrateur d.école/ }).click()
  await expect(page).toHaveTitle('Tableau de bord | EduManage')
  const nav = page.getByRole('navigation', { name: 'Navigation principale' })
  for (const name of ['Élèves', 'Finance', 'Paramètres']) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveTitle(`${name} | EduManage`)
    await expect(page.getByText(/^Chargement/)).toHaveCount(0)
  }
  expect(blocked).toEqual([])
})

test('l’accueil se lit sans JavaScript, puis l’application prend la place', async ({
  browser,
  page,
}) => {
  const reader = await browser.newContext({ javaScriptEnabled: false })
  const plain = await reader.newPage()
  await plain.goto(url)
  await expect(plain.getByRole('heading', { level: 1 })).toHaveText(/Toute votre école/)
  await expect(plain.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /\/partage\.png$/,
  )
  await plain.getByRole('link', { name: 'Mentions légales' }).click()
  await expect(plain.getByRole('heading', { level: 1 })).toHaveText('Mentions légales')
  await reader.close()

  await page.goto(url)
  // La démo installe d'abord ses données simulées : long sur une machine chargée
  await expect(page.locator('#prerendu')).toHaveCount(0, { timeout: 30_000 })
  await page.getByRole('tab', { name: 'Caisse' }).click()
  await expect(page.getByRole('heading', { name: /La caisse suit/ })).toBeVisible()
})

test('chaque adresse répond avec le bon code', async ({ page, request }) => {
  for (const [path, status, noindex] of [
    ['/', 200, false],
    ['/robots.txt', 200, false],
    ['/sitemap.xml', 200, false],
    ['/partage.png', 200, false],
    ['/confidentialite', 200, false],
    ['/mentions-legales', 200, false],
    ['/login', 200, true],
    ['/students/123', 200, true],
    ['/nexiste-pas', 404, false],
    ['/assets/nexiste-pas.js', 404, false],
  ] as const) {
    const response = await request.get(url + path)
    expect(response.status(), path).toBe(status)
    expect(response.headers()['x-robots-tag'], path).toBe(noindex ? 'noindex' : undefined)
  }
  await page.goto(`${url}/nexiste-pas`)
  await page.getByRole('link', { name: 'Retour à l’accueil' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Toute votre école/)
})
