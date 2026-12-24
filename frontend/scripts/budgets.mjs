import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { gzipSync } from 'node:zlib'

export const MAX_INITIAL_BYTES = 200 * 1024
export const MAX_ROUTE_BYTES = 120 * 1024

/** Fichiers JS importés statiquement par un autre (hors `import()` à la demande). */
function staticImports(code) {
    return [...code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)].map((m) => m[1])
}

/**
 * Poids gzip du JS chargé au démarrage, puis de chaque fichier chargé à la demande
 * (avec ses dépendances, sans ce qui est déjà chargé au démarrage).
 */
export function measureBudgets(distDir) {
    const assetsDir = join(distDir, 'assets')
    const chunks = new Map(
        readdirSync(assetsDir)
            .filter((name) => name.endsWith('.js'))
            .map((name) => {
                const content = readFileSync(join(assetsDir, name))
                return [
                    name,
                    {
                        bytes: gzipSync(content).length,
                        imports: staticImports(content.toString('utf8')),
                    },
                ]
            }),
    )

    const collect = (name, seen, excluded = new Set()) => {
        if (seen.has(name) || excluded.has(name) || !chunks.has(name)) return seen
        seen.add(name)
        chunks.get(name).imports.forEach((dependency) => collect(dependency, seen, excluded))
        return seen
    }
    const weigh = (names) => [...names].reduce((sum, name) => sum + chunks.get(name).bytes, 0)

    const html = readFileSync(join(distDir, 'index.html'), 'utf8')
    const initial = new Set()
    for (const match of html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)) {
        collect(basename(match[1]), initial)
    }

    const routes = [...chunks.keys()]
        .filter((name) => !initial.has(name))
        .map((name) => ({ name, bytes: weigh(collect(name, new Set(), initial)) }))
        .sort((a, b) => b.bytes - a.bytes)

    return { initialBytes: weigh(initial), routes }
}

export function findBudgetErrors({ initialBytes, routes }) {
    const kb = (bytes) => `${(bytes / 1024).toFixed(2)} Ko`
    const errors = []
    if (initialBytes === 0) {
        errors.push('aucun JS de démarrage trouvé dans index.html, mesure impossible.')
    }
    if (initialBytes > MAX_INITIAL_BYTES) {
        errors.push(`le démarrage pèse ${kb(initialBytes)}, limite ${kb(MAX_INITIAL_BYTES)} gzip.`)
    }
    for (const route of routes) {
        if (route.bytes > MAX_ROUTE_BYTES) {
            errors.push(
                `${route.name} pèse ${kb(route.bytes)}, limite ${kb(MAX_ROUTE_BYTES)} gzip.`,
            )
        }
    }
    return errors
}
