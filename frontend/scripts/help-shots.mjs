/**
 * Captures des guides, prises dans la démonstration : `npm run guides:captures [rôle[:scène]…]`.
 * Construit la démo, refait les scènes de `help-shots/`, écrit `public/captures/*.webp`
 * et leurs tailles. `GUIDES_URL` évite de reconstruire une démo déjà ouverte.
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createStudio } from './help-shots/studio.mjs'
import { SCENES } from './help-shots/scenes.mjs'

const SIZES = 'src/features/help/shots.json'
const PORT = 4198
const roles = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES)

let server
let url = process.env.GUIDES_URL
if (!url) {
    const out = 'dist-captures'
    execFileSync('npx', ['vite', 'build', '--mode', 'demo', '--outDir', out, '--logLevel', 'error'], { stdio: 'inherit' })
    server = spawn('node_modules/.bin/vite', ['preview', '--outDir', out, '--port', String(PORT), '--strictPort'])
    url = `http://localhost:${PORT}`
    for (let i = 0; i < 50 && !(await fetch(url).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 200))
}

mkdirSync('public/captures', { recursive: true })
const sizes = JSON.parse(readFileSync(SIZES, 'utf8'))
const failures = []
const browser = await chromium.launch({
    executablePath: process.env.E2E_CHROMIUM || undefined,
    // Dates et boutons du navigateur en français
    args: ['--lang=fr-FR'],
    env: { ...process.env, LANGUAGE: 'fr', LANG: 'fr_FR.UTF-8' },
})
try {
    for (const wanted of roles) {
        const [role, only] = wanted.split(':')
        const { account, phone, scenes } = SCENES[role]
        const studio = await createStudio({ browser, url, account, phone, sizes })
        for (const [name, scene] of Object.entries(scenes)) {
            if (only && only !== name) continue
            await scene(studio).catch((error) => failures.push(`${role} / ${name} : ${error.message.split('\n').slice(0, 4).join(' ')}`))
            await studio.reset()
        }
        await studio.close()
    }
} finally {
    await browser.close()
    server?.kill()
}
const sorted = Object.fromEntries(Object.entries(sizes).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(SIZES, `${JSON.stringify(sorted, null, 2)}\n`)
failures.forEach((line) => console.error(`ÉCHEC ${line}`))
process.exitCode = failures.length ? 1 : 0
