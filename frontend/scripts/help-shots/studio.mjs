import { readFileSync, writeFileSync } from 'node:fs'

const PASSWORD = /DEMO_PASSWORD = '([^']+)'/.exec(
    readFileSync('src/mocks/seed/constants.ts', 'utf8'),
)[1]
const NOW = '2027-01-13T10:00:00'
const SCALE = 1.5

/** Une personne connectée à la démo, et de quoi photographier un bouton dans son écran. */
export async function createStudio({ browser, url, account, phone, sizes }) {
    const viewport = phone ? { width: 390, height: 800 } : { width: 1100, height: 820 }
    const context = await browser.newContext({
        viewport,
        locale: 'fr-FR',
        deviceScaleFactor: SCALE,
        serviceWorkers: 'allow',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)

    const signIn = async (now) => {
        await page.clock.setFixedTime(new Date(now))
        await page.goto(`${url}/login`)
        await page.getByLabel('Adresse e-mail').fill(account)
        await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD)
        await page.getByRole('button', { name: 'Se connecter' }).click()
        await page.waitForURL((address) => !/login/.test(address.pathname))
        await page.addStyleTag({
            content: '.fixed.bottom-4.right-4, [aria-label="Cookies"] { display: none !important }',
        })
        await page.getByRole('button', { name: /compris/i }).first().click({ timeout: 800 }).catch(() => {})
    }
    await signIn(NOW)

    /** Navigation dans l'application : un rechargement effacerait les données simulées. */
    const go = async (path) => {
        await page.evaluate((to) => {
            history.pushState({}, '', to)
            dispatchEvent(new PopStateEvent('popstate'))
        }, path)
        await page.waitForTimeout(900)
    }

    /** Photo de l'écran autour de `target`, entouré comme au surligneur. */
    const shot = async (name, target, { height = phone ? 380 : 340, mark = true, top = false } = {}) => {
        const element = target.first()
        await element.waitFor()
        // Une section qui finit de se charger déplace le bouton : on attend qu'il ne bouge plus
        let place = ''
        for (let tries = 0; tries < 10; tries++) {
            await element.evaluate((node, block) => node.scrollIntoView({ block }), top ? 'start' : 'center')
            await page.waitForTimeout(200)
            const now = JSON.stringify(await element.boundingBox())
            if (now === place) break
            place = now
        }
        const clip = await element.evaluate(
            (node, options) => {
                const box = node.getBoundingClientRect()
                const dialog = node.closest('[role="dialog"]')
                const area = (dialog ?? document.querySelector('main') ?? document.body).getBoundingClientRect()
                const left = Math.max(0, area.left)
                const right = Math.min(innerWidth, area.right)
                const top = Math.max(0, area.top)
                const bottom = Math.min(innerHeight, area.bottom)
                const width = right - left
                const height = Math.min(options.height, bottom - top)
                if (options.mark) {
                    const mark = document.createElement('div')
                    mark.id = 'capture-mark'
                    mark.style.cssText = `position:fixed;z-index:99999;pointer-events:none;left:${box.left - 5}px;top:${box.top - 5}px;width:${box.width + 10}px;height:${box.height + 10}px;border:3px solid #f96604;border-radius:10px;background:rgb(249 102 4 / .14)`
                    document.body.append(mark)
                }
                const wanted = options.top ? box.top - 16 : box.top + box.height / 2 - height / 2
                return {
                    x: Math.round(left),
                    y: Math.round(Math.min(Math.max(wanted, top), bottom - height)),
                    width: Math.round(width),
                    height: Math.round(height),
                }
            },
            { height, mark, top },
        )
        const png = await page.screenshot({ clip })
        await page.evaluate(() => document.getElementById('capture-mark')?.remove())
        // Le navigateur sait écrire du WebP : aucune dépendance à ajouter
        const webp = await page.evaluate(async (data) => {
            const image = new Image()
            image.src = `data:image/png;base64,${data}`
            await image.decode()
            const canvas = document.createElement('canvas')
            canvas.width = image.width
            canvas.height = image.height
            canvas.getContext('2d').drawImage(image, 0, 0)
            return canvas.toDataURL('image/webp', 0.8).split(',')[1]
        }, png.toString('base64'))
        writeFileSync(`public/captures/${name}.webp`, Buffer.from(webp, 'base64'))
        sizes[name] = [clip.width, clip.height]
    }

    return {
        page,
        go,
        shot,
        /** Recommence avec des données neuves, à une autre date. */
        at: signIn,
        button: (name, exact = true) => page.getByRole('button', { name, exact }),
        dialog: () => page.getByRole('dialog'),
        reset: () => page.keyboard.press('Escape'),
        close: () => context.close(),
    }
}
