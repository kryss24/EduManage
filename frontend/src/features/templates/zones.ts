import type {
  DocumentKind,
  DocumentTemplateDto,
  MarkColumn,
  TemplateSide,
  ZoneDto,
  ZoneKey,
} from '../../api/types/documentTemplates'
import { MARK_COLUMNS, zoneInfo } from '../../config/documentZones'

/** Une zone à l'écran : plusieurs caches ont la même clé, d'où l'identifiant. */
export type DraftZone = ZoneDto & { id: string }

type Paper = Pick<DocumentTemplateDto, 'width' | 'height'>
type Box = Pick<ZoneDto, 'x' | 'y' | 'width' | 'height'>

/** Image, sans texte à mettre en forme */
export const isPicture = (key: ZoneKey) =>
  key === 'photo' || key === 'logo' || key === 'qr_code'

/** En millimètres. Même limite que `SMALLEST_QR` dans `backend/apps/reports/zones.py`. */
export const SMALLEST_QR = 18

const MIN_SIDE = 2
const MIN_COLUMN = 5
export const BASE_PAPER: Record<DocumentKind, Paper> = {
  report_card: { width: 210, height: 297 },
  student_card: { width: 85.6, height: 54 },
  honor_roll: { width: 297, height: 210 },
}

export const round = (value: number) => Math.round(value * 10) / 10

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), Math.max(low, high))

let sequence = 0
export const newZoneId = () => `zone-${(sequence += 1)}`

export const toDraft = (zones: ZoneDto[]): DraftZone[] =>
  zones.map((zone) => ({ ...zone, id: newZoneId() }))

export const toDto = (zones: DraftZone[]): ZoneDto[] =>
  zones.map((zone) => {
    const dto: Partial<DraftZone> = { ...zone }
    delete dto.id
    return dto as ZoneDto
  })

export const missingZones = (required: readonly ZoneKey[], zones: ZoneDto[]) =>
  required.filter((key) => !zones.some((zone) => zone.key === key))

/** Garde la zone entière sur le document. */
export function moveTo(zone: DraftZone, x: number, y: number, paper: Paper): DraftZone {
  return {
    ...zone,
    x: round(clamp(x, 0, paper.width - zone.width)),
    y: round(clamp(y, 0, paper.height - zone.height)),
  }
}

const widthOf = (columns: MarkColumn[]) =>
  round(columns.reduce((sum, column) => sum + column.width, 0))

/** Le tableau a la largeur de ses colonnes : elles s'élargissent ensemble. */
function scaleColumns(columns: MarkColumn[], width: number): MarkColumn[] {
  const ratio = width / widthOf(columns)
  return columns.map((column) => ({
    ...column,
    width: round(Math.max(MIN_COLUMN, column.width * ratio)),
  }))
}

/** Un QR reste carré, et assez grand pour être lu. */
function resizeQr(zone: DraftZone, box: Box, paper: Paper): DraftZone {
  const isTaller = Math.abs(box.height - zone.height) > Math.abs(box.width - zone.width)
  const wanted = isTaller ? box.height : box.width
  const side = round(clamp(wanted, SMALLEST_QR, Math.min(paper.width, paper.height)))
  return moveTo({ ...zone, width: side, height: side }, box.x, box.y, paper)
}

export function resizeTo(zone: DraftZone, box: Box, paper: Paper): DraftZone {
  if (zone.key === 'qr_code') return resizeQr(zone, box, paper)
  const x = clamp(box.x, 0, paper.width - MIN_SIDE)
  const y = clamp(box.y, 0, paper.height - MIN_SIDE)
  const height = round(clamp(box.height, MIN_SIDE, paper.height - y))
  const width = clamp(box.width, MIN_SIDE, paper.width - x)
  if (!zone.columns) return { ...zone, x: round(x), y: round(y), width: round(width), height }
  // Arrondir chaque colonne peut dépasser d'un rien : jamais plus large que la page
  return withColumns({ ...zone, x: round(x), y: round(y), height }, scaleColumns(zone.columns, width), paper)
}

export function withColumns(zone: DraftZone, columns: MarkColumn[], paper: Paper): DraftZone {
  const available = paper.width - zone.x
  const fitted =
    widthOf(columns) > available ? scaleColumns(columns, available - columns.length * 0.1) : columns
  return { ...zone, columns: fitted, width: widthOf(fitted) }
}

/** Nouvelle zone à l'endroit proposé, ou centrée sur le point où elle est déposée. */
export function createZone(
  template: Pick<DocumentTemplateDto, 'kind' | 'width' | 'height'>,
  key: ZoneKey,
  side: TemplateSide,
  center?: { x: number; y: number },
): DraftZone {
  const place = zoneInfo(key).places[template.kind]!
  const base = BASE_PAPER[template.kind]
  // Une page dans l'autre sens : même place, en proportion
  const width = round(Math.min(place.width, template.width * 0.95))
  const height = round(Math.min(place.height, template.height * 0.8))
  const zone: DraftZone = {
    id: newZoneId(),
    key,
    side,
    x: 0,
    y: 0,
    width,
    height,
    size: place.size,
    bold: key === 'student_name' || key === 'average' || key === 'school_name',
    align: 'left',
    color: '#032b61',
    cover: '#ffffff',
  }
  const placed = moveTo(
    zone,
    center ? center.x - width / 2 : (place.x / base.width) * template.width,
    center ? center.y - height / 2 : (place.y / base.height) * template.height,
    template,
  )
  if (key !== 'marks') return placed
  const columns = MARK_COLUMNS.filter((column) =>
    ['subject', 'value', 'coefficient', 'appreciation'].includes(column.key),
  ).map((column) => ({ key: column.key, width: column.width }))
  return withColumns({ ...placed, header: true, borders: true, row_height: 8 }, columns, template)
}
