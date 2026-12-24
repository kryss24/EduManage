import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { findBudgetErrors, measureBudgets } from './budgets.mjs'

let dist

function buildDist(files) {
    dist = mkdtempSync(join(tmpdir(), 'budgets-'))
    mkdirSync(join(dist, 'assets'))
    writeFileSync(join(dist, 'index.html'), '<script src="/assets/index-a.js"></script>')
    for (const [name, content] of Object.entries(files)) {
        writeFileSync(join(dist, 'assets', name), content)
    }
    return measureBudgets(dist)
}

// Contenu aléatoire : gzip ne le réduit presque pas
const filler = (kb) =>
    `/*${randomBytes(kb * 512).toString('hex')}*/${randomBytes(kb * 512).toString('base64')}`

afterEach(() => rmSync(dist, { recursive: true, force: true }))

describe('Budgets de poids du build', () => {
    it('accepte un build léger et ne compte qu’une fois le code partagé au démarrage', () => {
        const result = buildDist({
            'index-a.js': `import"./shared-b.js";import("./page-c.js")`,
            'shared-b.js': filler(20),
            'page-c.js': `import{x}from"./shared-b.js";x()`,
        })
        expect(findBudgetErrors(result)).toEqual([])
        expect(result.routes.map((r) => r.name)).toEqual(['page-c.js'])
        expect(result.routes[0].bytes).toBeLessThan(1024)
    })

    it('refuse un démarrage ou une page trop lourds, dépendances comprises', () => {
        const errors = findBudgetErrors(
            buildDist({
                'index-a.js': filler(300),
                'page-c.js': `import{x}from"./chart-d.js";x()`,
                'chart-d.js': filler(200),
            }),
        )
        expect(errors).toHaveLength(3)
        expect(errors.join()).toMatch(/démarrage/)
        expect(errors.join()).toMatch(/page-c\.js/)
    })
})
