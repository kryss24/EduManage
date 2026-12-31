import type { TemplateSide, ZoneDto, ZoneKey } from '../../api/types/documentTemplates'

type Options = Partial<Pick<ZoneDto, 'size' | 'bold' | 'align' | 'color'>>

const zone = (
  key: ZoneKey,
  side: TemplateSide,
  [x, y, width, height]: [number, number, number, number],
  options: Options = {},
): ZoneDto => ({
  key,
  side,
  x,
  y,
  width,
  height,
  size: 8,
  bold: false,
  align: 'left',
  color: '#032b61',
  cover: null,
  ...options,
})

export const STANDARD_PAPER = { width: 85.6, height: 54 }

/** Carte d'EduManage : mêmes places que `backend/apps/reports/pdf/student_card.py`. */
export const STANDARD_ZONES: ZoneDto[] = [
  zone('logo', 'front', [4, 3, 9, 9]),
  zone('school_name', 'front', [15, 4, 46, 7], { size: 9, bold: true }),
  zone('year', 'front', [62, 4, 19.6, 7], { size: 7, align: 'right', color: '#5b6472' }),
  zone('photo', 'front', [4.3, 17.3, 23.4, 30.4]),
  zone('student_name', 'front', [32, 16.5, 49, 7], { size: 11, bold: true }),
  zone('classroom', 'front', [43, 24.5, 18.5, 5], { size: 9 }),
  zone('birth_date', 'front', [43, 32, 18.5, 5], { size: 9 }),
  zone('matricule', 'front', [43, 39.5, 18.5, 5], { size: 9, bold: true }),
  zone('qr_code', 'front', [62, 25.5, 21, 21]),
  zone('school_contact', 'back', [6, 9, 73.6, 6], { align: 'center' }),
  zone('head_signature', 'back', [45, 29, 34, 21], { size: 7, align: 'center' }),
]
