import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { withApi } from './vercel-output.mjs'

const config = JSON.parse(readFileSync('vercel-output.json', 'utf8'))
const policy = (value) => value.routes[0].headers['content-security-policy']

describe('Configuration envoyée à Vercel', () => {
    it('ne change rien pour la démo', () => {
        expect(withApi(config, undefined)).toEqual(config)
    })

    it("autorise l'adresse de l'API, et elle seule", () => {
        const result = withApi(config, 'https://api.exemple.cm')
        expect(policy(result)).toContain("connect-src 'self' https://api.exemple.cm;")
        expect(result.routes.slice(1)).toEqual(config.routes.slice(1))
    })

    it.each(['http://api.exemple.cm', 'https://api.exemple.cm/api', 'https://*', 'api.exemple.cm'])(
        'refuse %s',
        (origin) => expect(() => withApi(config, origin)).toThrow('API_ORIGIN'),
    )
})
