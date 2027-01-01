import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { findBudgetErrors, MAX_INITIAL_BYTES, MAX_ROUTE_BYTES, measureBudgets } from './budgets.mjs'

const DIST_DIR = new URL('../dist', import.meta.url).pathname

const FORBIDDEN_FILES = ['mockServiceWorker.js']
const FORBIDDEN_PATTERNS = [
    'mockServiceWorker',
    'setupWorker',
    '[DEMO] École Les Palmiers',
    '[DEMO] École Horizon',
    'edumanage_mock_refresh',
    'MockControlPanel',
]

function walkFiles(dir) {
    const results = []
    for (const entry of readdirSync(dir)) {
        const full = join(dir, entry)
        if (statSync(full).isDirectory()) {
            results.push(...walkFiles(full))
        } else {
            results.push(full)
        }
    }
    return results
}

if (!existsSync(DIST_DIR)) {
    console.error(
        'Erreur : le dossier dist/ est introuvable. Lancez npm run build avant verify:prod.',
    )
    process.exit(1)
}

const files = walkFiles(DIST_DIR)

for (const forbidden of FORBIDDEN_FILES) {
    if (files.some((file) => file.endsWith(`/${forbidden}`) || file.endsWith(forbidden))) {
        console.error(`Erreur sécurité build : fichier interdit trouvé dans dist/ : ${forbidden}`)
        process.exit(1)
    }
}

// Absente après un `vite build` seul : c'est `prerender.mjs` qui l'écrit
const homePage = files.find((file) => file.endsWith('/accueil.html'))
if (homePage && /démo|fictive/i.test(readFileSync(homePage, 'utf8'))) {
    console.error('Erreur build : la page d’accueil de la vraie version propose encore la démo.')
    process.exit(1)
}

const jsFiles = files.filter((file) => file.endsWith('.js'))
for (const jsFile of jsFiles) {
    const content = readFileSync(jsFile, 'utf8')
    for (const pattern of FORBIDDEN_PATTERNS) {
        if (content.includes(pattern)) {
            console.error(
                `Erreur sécurité build : chaîne caractéristique de mock ("${pattern}") trouvée dans ${jsFile}`,
            )
            process.exit(1)
        }
    }
}

const { initialBytes, routes } = measureBudgets(DIST_DIR)
const kb = (bytes) => `${(bytes / 1024).toFixed(2)} Ko`
const heaviest = routes[0]

console.log(`Budget JS initial (gzip) : ${kb(initialBytes)} / ${kb(MAX_INITIAL_BYTES)}`)
if (heaviest) {
    console.log(
        `Page la plus lourde (gzip) : ${heaviest.name}, ${kb(heaviest.bytes)} / ${kb(MAX_ROUTE_BYTES)}`,
    )
}

const errors = findBudgetErrors({ initialBytes, routes })
if (errors.length > 0) {
    errors.forEach((message) => console.error(`Erreur budget performance : ${message}`))
    process.exit(1)
}

console.log('Vérification du build de production réussie : aucun mock, budgets respectés.')
