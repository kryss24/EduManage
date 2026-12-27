/**
 * Après `vite build` : une page HTML par adresse publique, `sitemap.xml` et `robots.txt`.
 * Usage : node scripts/prerender.mjs <mode> [dossier]
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const [mode = 'production', dist = 'dist'] = process.argv.slice(2)
const ssrDir = resolve('node_modules/.tmp/prerender')

await build({
    mode,
    logLevel: 'warn',
    build: { ssr: 'src/prerender.tsx', outDir: ssrDir, emptyOutDir: true, copyPublicDir: false },
})
const { site } = await import(pathToFileURL(join(ssrDir, 'prerender.js')).href)
rmSync(ssrDir, { recursive: true })

const escape = (text) =>
    text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

function head({ title, description, path, indexed }) {
    const tags = [
        `<title>${escape(title)}</title>`,
        `<meta name="description" content="${escape(description)}" />`,
    ]
    if (!indexed) return [...tags, '<meta name="robots" content="noindex" />'].join('\n    ')
    const url = `${site.url}${path}`
    const properties = {
        'og:type': 'website',
        'og:locale': 'fr_FR',
        'og:site_name': 'EduManage',
        'og:title': title,
        'og:description': description,
        'og:url': url,
        'og:image': `${site.url}/partage.png`,
        'og:image:width': '1200',
        'og:image:height': '630',
        'og:image:alt': 'EduManage : toute votre école, dans un seul cahier.',
    }
    return [
        ...tags,
        `<link rel="canonical" href="${url}" />`,
        '<meta name="twitter:card" content="summary_large_image" />',
        ...Object.entries(properties).map(
            ([name, content]) => `<meta property="${name}" content="${escape(content)}" />`,
        ),
    ].join('\n    ')
}

const shell = readFileSync(join(dist, 'index.html'), 'utf8')
const TITLE = /<title>.*<\/title>/
const ROOT = '<div id="root"></div>'
if (!TITLE.test(shell) || !shell.includes(ROOT)) throw new Error('index.html : balises introuvables')

for (const page of site.pages) {
    if (/(?:src|href)="\/src\//.test(page.html)) throw new Error(`${page.file} : fichier non construit`)
    const content = page.html ? `<div id="prerendu">${page.html}</div>\n    ${ROOT}` : ROOT
    const html = shell.replace(TITLE, () => head(page)).replace(ROOT, () => content)
    writeFileSync(join(dist, page.file), html)
}

const urls = site.pages.filter((page) => page.indexed).map((page) => site.url + page.path)
writeFileSync(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join('\n')}
</urlset>
`,
)
// Les pages privées sont écartées par l'en-tête X-Robots-Tag : les bloquer ici le masquerait
writeFileSync(
    join(dist, 'robots.txt'),
    `User-agent: *\nDisallow: /api/\n\nSitemap: ${site.url}/sitemap.xml\n`,
)
console.log(`${site.pages.length} pages HTML, ${urls.length} dans sitemap.xml (${site.url})`)
// Un module de l'application garde un canal ouvert entre onglets : Node attendrait sans fin
process.exit(0)
