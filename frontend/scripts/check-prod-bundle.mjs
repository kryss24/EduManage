import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST_DIR = new URL('../dist', import.meta.url).pathname
const MAX_INITIAL_JS_GZIP_BYTES = 200 * 1024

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
  console.error('Erreur : le dossier dist/ est introuvable. Lancez npm run build avant verify:prod.')
  process.exit(1)
}

const files = walkFiles(DIST_DIR)

for (const forbidden of FORBIDDEN_FILES) {
  if (files.some((file) => file.endsWith(`/${forbidden}`) || file.endsWith(forbidden))) {
    console.error(`Erreur sécurité build : fichier interdit trouvé dans dist/ : ${forbidden}`)
    process.exit(1)
  }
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

const indexHtml = readFileSync(join(DIST_DIR, 'index.html'), 'utf8')
const entryMatches = [...indexHtml.matchAll(/src="\/(assets\/[^"]+\.js)"/g)]
let totalInitialGzipBytes = 0

for (const match of entryMatches) {
  const relPath = match[1]
  const fullPath = join(DIST_DIR, relPath)
  if (existsSync(fullPath)) {
    const gz = gzipSync(readFileSync(fullPath))
    totalInitialGzipBytes += gz.length
  }
}

const kb = (totalInitialGzipBytes / 1024).toFixed(2)
console.log(`Budget JS initial (gzip) : ${kb} Ko / 200.00 Ko`)
if (totalInitialGzipBytes > MAX_INITIAL_JS_GZIP_BYTES) {
  console.error(`Erreur budget performance : ${kb} Ko dépasse la limite de 200 Ko gzip.`)
  process.exit(1)
}

console.log('Vérification du build de production réussie : aucun mock, budget respecté.')
