import type { ZoneDto, ZoneKey } from '../../api/types/documentTemplates'
import type { HonorPeriodKey } from '../../api/types/honorRolls'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { inPeriod, periodLabel } from '../../config/honorPeriods'
import { formatDateFr } from '../../utils/formatters'
import type { SheetContent } from '../templates/DocumentSheet'
import { useTemplatesQuery } from '../templates/hooks'
import type { Paper } from '../templates/sheetStyle'

/** Modèle de l'école, ou document d'EduManage (`template` absent). */
export interface HonorRollDesign {
  paper: Paper
  zones: ZoneDto[]
  background?: string | null
  name: string
  templateId: string | null
}

export interface HonoredPupil {
  name: string
  matricule: string
  classroom: string
  year: string
  average: number
  rank: number
  classSize: number
  period: HonorPeriodKey
  city: string
  photo: string | null
}

const STANDARD_PAPER = { width: 297, height: 210 }

/** Toujours deux décimales, comme sur le document imprimé. */
export const formatAverage = (average: number) =>
  `${average.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / 20`

export const pupilName = (pupil: { first_name: string; last_name: string }) =>
  `${pupil.last_name} ${pupil.first_name}`

const zone = (
  key: ZoneKey,
  [x, y, width, height]: [number, number, number, number],
  size: number,
  options: Partial<ZoneDto> = {},
): ZoneDto => ({
  key,
  side: 'front',
  x,
  y,
  width,
  height,
  size,
  bold: false,
  align: 'left',
  color: '#032b61',
  cover: null,
  ...options,
})

/** Mêmes places que `backend/apps/reports/pdf/honor_roll.py`. */
export function standardZones(hasPhoto: boolean): ZoneDto[] {
  const x = hasPhoto ? 105 : 30
  const width = hasPhoto ? 165 : 237
  const align = hasPhoto ? 'left' : 'center'
  return [
    zone('logo', [22, 18, 28, 21], 10),
    zone('school_name', [92, 22, 113, 12], 18, { bold: true, align: 'center' }),
    zone('year', [207, 23, 68, 9], 11, { align: 'right', color: '#5b6472' }),
    zone('issued_on', [22, 176, 75, 9], 11),
    zone('head_signature', [207, 167, 56, 28], 10, { align: 'center' }),
    zone('student_name', [x, 97, width, 17], 30, { bold: true, align }),
    zone('classroom', [x, 116, width, 10], 16, { align, color: '#5b6472' }),
    zone('period', [x, 130, width, 10], 15, { align }),
    ...(hasPhoto ? [zone('photo', [60, 94, 36, 46], 10)] : []),
  ]
}

export function useHonorRollDesign(): HonorRollDesign {
  const template = useTemplatesQuery().data?.find(
    (item) => item.kind === 'honor_roll' && item.is_used,
  )
  const background = useProtectedImage(template?.pages[0]?.url)
  if (!template) {
    return { paper: STANDARD_PAPER, zones: [], name: 'Modèle EduManage', templateId: null }
  }
  const { zones, name, id } = template
  return { paper: template, zones, background, name, templateId: id }
}

export function pupilContent(
  pupil: HonoredPupil,
  school: SheetContent,
  isStandard: boolean,
): SheetContent {
  const average = formatAverage(pupil.average)
  const today = formatDateFr(new Date().toISOString())
  const place = pupil.city ? `${pupil.city}, le` : 'Le'
  return {
    texts: {
      ...school.texts,
      student_name: pupil.name,
      matricule: pupil.matricule,
      classroom: isStandard ? `Classe de ${pupil.classroom}` : pupil.classroom,
      year: isStandard ? `Année scolaire ${pupil.year}` : pupil.year,
      average,
      rank: `${pupil.rank}${pupil.rank === 1 ? 'er' : 'e'} sur ${pupil.classSize}`,
      period: isStandard
        ? `pour sa moyenne de ${average} ${inPeriod(pupil.period)}`
        : periodLabel(pupil.period),
      issued_on: `${place} ${today}`,
    },
    images: { ...school.images, photo: pupil.photo },
  }
}
