import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { allGuides, GUIDES_BY_ROLE } from '../src/features/help/guides'
import sizes from '../src/features/help/shots.json'

const cited = new Set(
    Object.values(GUIDES_BY_ROLE)
        .flatMap(allGuides)
        .flatMap(({ steps }) => steps.flatMap(({ shot }) => shot ?? [])),
)
const files = readdirSync('public/captures')
const scenes = ['direction', 'people']
    .map((name) => readFileSync(`scripts/help-shots/scenes-${name}.mjs`, 'utf8'))
    .join('')

describe('captures des guides', () => {
    it('chaque image citée existe, avec sa taille, et aucune ne traîne', () => {
        const expected = [...cited].sort()
        expect(files.map((file) => file.replace('.webp', '')).sort()).toEqual(expected)
        expect(Object.keys(sizes).sort()).toEqual(expected)
    })

    it('chaque image se refait avec le script', () => {
        for (const name of cited) expect(scenes, name).toContain(`shot('${name}'`)
    })
})
