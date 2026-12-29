import source from '../../../../backend/apps/reports/zones.py?raw'
import type { DocumentKind } from '../../api/types/documentTemplates'
import { MARK_COLUMNS, MASK, REQUIRED_ZONES, ZONE_GROUPS, zoneGroupsOf } from '../../config/documentZones'
import { createZone, resizeTo, toDto, withColumns } from './zones'

const PAPER = { width: 210, height: 297 }
const create = (key: Parameters<typeof createZone>[1], center?: { x: number; y: number }) =>
  createZone({ kind: 'report_card', ...PAPER }, key, 'front', center)

describe('Zones d’un modèle', () => {
  it('connaît les mêmes informations que le serveur', () => {
    const declared = (name: string) => {
      const body = source.split(`class ${name}(`)[1]!.split('\n\n\n')[0]!
      return [...body.matchAll(/^ {4}[A-Z_]+ = "(\w+)"/gm)].map((match) => match[1]!)
    }
    const known = [...ZONE_GROUPS.flatMap((group) => group.zones), MASK].map((zone) => zone.key)
    expect([...known].sort()).toEqual(declared('ZoneKey').sort())
    expect(MARK_COLUMNS.map((column) => column.key).sort()).toEqual(declared('MarkColumn').sort())
  })

  it('propose des places qui tiennent sur le document, dans les deux sens', () => {
    const papers: [DocumentKind, number, number][] = [
      ['report_card', 210, 297],
      ['report_card', 297, 210],
      ['student_card', 85.6, 54],
      ['student_card', 54, 85.6],
    ]
    for (const [kind, width, height] of papers) {
      const offered = zoneGroupsOf(kind).flatMap((group) => group.zones)
      expect(REQUIRED_ZONES[kind].every((key) => offered.some((zone) => zone.key === key))).toBe(true)
      for (const { key } of [...offered, MASK]) {
        const zone = createZone({ kind, width, height }, key, 'front')
        expect(zone.x, key).toBeGreaterThanOrEqual(0)
        expect(zone.y, key).toBeGreaterThanOrEqual(0)
        expect(zone.x + zone.width, key).toBeLessThanOrEqual(width + 0.05)
        expect(zone.y + zone.height, key).toBeLessThanOrEqual(height + 0.05)
      }
    }
  })

  it('reste sur la page quand elle est posée ou étirée', () => {
    const zone = create('rank', { x: 209, y: 296 })
    expect(zone.x + zone.width).toBeCloseTo(210)
    expect(zone.y + zone.height).toBeCloseTo(297)
    const wide = resizeTo(zone, { ...zone, width: 900, height: 0 }, PAPER)
    expect([wide.width, wide.height]).toEqual([zone.width, 2])
  })

  it('donne au tableau la largeur de ses colonnes', () => {
    const table = create('marks')
    const narrow = resizeTo(table, { ...table, width: 90 }, PAPER)
    expect(narrow.width).toBeCloseTo(90, 0)
    expect(narrow.columns!.reduce((sum, c) => sum + c.width, 0)).toBeCloseTo(narrow.width)
    const all = MARK_COLUMNS.map(({ key, width }) => ({ key, width }))
    const full = withColumns(table, all, PAPER)
    expect(full.x + full.width).toBeLessThanOrEqual(210)
    expect(toDto([full])[0]).not.toHaveProperty('id')
  })
})
