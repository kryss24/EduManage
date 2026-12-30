import routesSource from '../AppRoutes.tsx?raw'
import vercel from '../../vercel-output.json'
import { PRIVATE_PAGES, PUBLIC_PAGES } from './pages'

// Adresse écrite sur une route, ou au début d'une ligne de `DIRECTION_ROUTES`
const declared = [...routesSource.matchAll(/(?:path="|^ +\[')(\/[^"']*)["']/gm)].map(
  (match) => match[1]!,
)

describe('pages du site', () => {
  it('donne un titre propre à chaque page de l’application', () => {
    const known = [...PUBLIC_PAGES.map((page) => page.path), ...PRIVATE_PAGES.map(([path]) => path)]
    expect([...known].sort()).toEqual([...declared].sort())
    const titles = [...PUBLIC_PAGES.map((page) => page.title), ...PRIVATE_PAGES.map((p) => p[1])]
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('l’hébergeur connaît chaque adresse : les autres répondent 404', () => {
    const served = vercel.routes.filter((route) => route.dest && !route.status)
    for (const path of declared) {
      const address = path.replace(':id', '123')
      expect(served.some((route) => new RegExp(route.src!).test(address)), address).toBe(true)
    }
    expect(served.some((route) => new RegExp(route.src!).test('/nexiste-pas'))).toBe(false)
  })
})
