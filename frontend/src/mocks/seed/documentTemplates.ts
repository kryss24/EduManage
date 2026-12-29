import type { DocumentTemplateDto, ZoneDto } from '../../api/types/documentTemplates'
import { SCHOOL_A_ID } from './constants'

/** `used` : zones de la version en service. */
export type MockDocumentTemplateRecord = Omit<
  DocumentTemplateDto,
  'missing_zones' | 'has_unused_changes'
> & { school: string; used: ZoneDto[] | null }

const svg = (width: number, height: number, content: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 8}" height="${height * 8}" viewBox="0 0 ${width} ${height}" font-family="sans-serif">${content}</svg>`,
  )}`

/** Bulletin déjà rempli pour un ancien élève fictif : les zones le recouvrent. */
const REPORT = svg(
  210,
  297,
  `<path d="M0 0h210v297H0z" fill="#fffdf6"/><path d="M0 0h210v6H0zM0 291h210v6H0z" fill="#1d6b45"/>
  <g fill="#1d6b45" font-size="4.5"><text x="15" y="60">Nom</text><text x="15" y="69">Classe</text><text x="15" y="78">Période</text><text x="15" y="215">Moyenne générale</text><text x="118" y="215">Rang</text><text x="15" y="240">L’enseignant</text><text x="130" y="240">La direction</text></g>
  <text x="105" y="40" font-size="9" font-weight="700" text-anchor="middle" fill="#1d6b45">BULLETIN DE NOTES</text>
  <g font-size="5" fill="#333"><text x="45" y="60">Ancien Élève</text><text x="45" y="69">CE1</text><text x="45" y="78">Trimestre 3</text><text x="65" y="215">11,20 / 20</text><text x="135" y="215">14e</text></g>
  <path d="M15 46h180M15 220h180" stroke="#1d6b45" stroke-width=".6"/>`,
)

const CARD = svg(
  85.6,
  54,
  `<path d="M0 0h85.6v54H0z" fill="#fff"/><path d="M0 0h85.6v13H0z" fill="#1d6b45"/><path d="M0 51h85.6v3H0z" fill="#f0b429"/><text x="42.8" y="8.5" font-size="5" font-weight="700" text-anchor="middle" fill="#fff">CARTE D’ÉLÈVE</text>`,
)

const CARD_BACK = svg(
  85.6,
  54,
  `<path d="M0 0h85.6v54H0z" fill="#fff"/><path d="M0 0h85.6v3H0z" fill="#f0b429"/><text x="42.8" y="25" font-size="3" text-anchor="middle" fill="#333">Cette carte est personnelle.</text>`,
)

const zone = (
  key: ZoneDto['key'],
  [x, y, width, height]: [number, number, number, number],
  more: Partial<ZoneDto> = {},
): ZoneDto => ({
  key,
  side: 'front',
  x,
  y,
  width,
  height,
  size: 12,
  bold: false,
  align: 'left',
  color: '#032b61',
  cover: '#fffdf6',
  ...more,
})

const REPORT_ZONES: ZoneDto[] = [
  zone('school_name', [45, 12, 120, 12], { size: 18, bold: true, align: 'center' }),
  zone('logo', [15, 10, 20, 20], { cover: null }),
  zone('student_name', [44, 54, 90, 8], { size: 14, bold: true }),
  zone('classroom', [44, 63.5, 50, 7.5]),
  zone('period', [44, 72.5, 80, 7.5]),
  zone('photo', [168, 50, 27, 34], { cover: null }),
  zone('marks', [15, 90, 180, 112], {
    size: 11,
    row_height: 9,
    header: true,
    borders: true,
    cover: null,
    columns: [
      { key: 'subject', width: 60 },
      { key: 'value', width: 25 },
      { key: 'coefficient', width: 25 },
      { key: 'appreciation', width: 70 },
    ],
  }),
  zone('average', [64, 209, 45, 8], { size: 14, bold: true }),
  zone('rank', [134, 209, 45, 8]),
  zone('head_signature', [130, 244, 60, 35], { size: 10, cover: null }),
]

export function seedDocumentTemplates(): MockDocumentTemplateRecord[] {
  return [
    {
      id: 'd0c00001-0000-4000-8000-000000000001',
      school: SCHOOL_A_ID,
      kind: 'report_card',
      name: 'Bulletin 2026',
      width: 210,
      height: 297,
      pages: [{ side: 'front', url: REPORT }],
      zones: REPORT_ZONES,
      used: REPORT_ZONES,
      is_used: true,
      created_at: '2026-09-02T08:00:00Z',
    },
    {
      id: 'd0c00001-0000-4000-8000-000000000002',
      school: SCHOOL_A_ID,
      kind: 'student_card',
      name: 'Carte 2026',
      width: 85.6,
      height: 54,
      pages: [
        { side: 'front', url: CARD },
        { side: 'back', url: CARD_BACK },
      ],
      zones: [zone('student_name', [32, 17, 49, 7], { size: 11, bold: true, cover: null })],
      used: null,
      is_used: false,
      created_at: '2026-09-04T08:00:00Z',
    },
  ]
}
