/**
 * Prépare `.vercel/output` à partir de `dist/`, pour `vercel deploy --prebuilt`.
 * Usage : node scripts/vercel-output.mjs [https://api.mondomaine.com]
 * Sans adresse d'API : la démo, qui ne parle à aucun serveur.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Autorise le navigateur à joindre l'API. Sans cela, il bloque toutes les requêtes. */
export function withApi(config, apiOrigin) {
    if (!apiOrigin) return config
    const url = URL.canParse(apiOrigin) ? new URL(apiOrigin) : null
    if (url?.protocol !== 'https:' || url.origin !== apiOrigin || apiOrigin.includes('*')) {
        throw new Error(
            `API_ORIGIN doit ressembler à https://api.mondomaine.com, sans rien après : « ${apiOrigin} »`,
        )
    }
    const text = JSON.stringify(config)
    const allowed = "connect-src 'self'"
    if (!text.includes(allowed)) throw new Error(`Règle introuvable : ${allowed}`)
    return JSON.parse(text.replace(allowed, `${allowed} ${apiOrigin}`))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const config = withApi(JSON.parse(readFileSync('vercel-output.json', 'utf8')), process.argv[2])
    rmSync('.vercel/output', { recursive: true, force: true })
    mkdirSync('.vercel/output', { recursive: true })
    cpSync('dist', '.vercel/output/static', { recursive: true })
    writeFileSync('.vercel/output/config.json', JSON.stringify(config, null, 2))
}
