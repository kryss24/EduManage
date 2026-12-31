import type { MarkStatus, PupilMarkDto, RollCallInput, RollCallTarget } from '../../api/types/attendance'
import { clock, plural, readMinutes } from './format'
import type { MarkDraft } from './MarkFields'

export interface RollDraft {
  /** Choix faits à la main. Sans choix : présent, ou absent dès que la classe scanne. */
  marks: Record<string, MarkDraft>
  /** Cartes lues, `{élève: carte et heure}` */
  scans: Record<string, { code: string; at: string }>
}

export const EMPTY_DRAFT: RollDraft = { marks: {}, scans: {} }

const inMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Minutes après le début du cours, ou 0 sous le délai choisi par la direction. */
export function lateAt(at: string, start: string, lateAfter: number): number {
  const late = inMinutes(clock(at)) - inMinutes(start)
  return late >= lateAfter ? late : 0
}

export interface Outcome {
  pupil: PupilMarkDto
  status: MarkStatus
  minutes: number
  /** Heure du scan */
  at: string | null
  /** Minutes de retard pas encore lisibles */
  isIncomplete: boolean
}

/** Ce que chaque élève aura, une fois l'appel terminé. */
export function outcomes(
  draft: RollDraft,
  pupils: PupilMarkDto[],
  start: string,
  lateAfter: number,
): Outcome[] {
  const isScanned = hasScans(draft)
  return pupils.map((pupil) => {
    const scan = draft.scans[pupil.id]
    if (scan) {
      const minutes = lateAt(scan.at, start, lateAfter)
      const status = minutes ? 'LATE' : 'PRESENT'
      return { pupil, status, minutes, at: scan.at, isIncomplete: false }
    }
    const mark = draft.marks[pupil.id]
    const status = mark?.status ?? (isScanned ? 'ABSENT' : 'PRESENT')
    const minutes = status === 'LATE' ? readMinutes(mark!.minutes) : 0
    return { pupil, status, minutes: minutes ?? 0, at: null, isIncomplete: minutes === null }
  })
}

export const hasScans = (draft: RollDraft) => Object.keys(draft.scans).length > 0

/** « 24 présents, 3 absents, 1 retard » : sous le délai, un retard compte présent. */
export function countText(rows: Outcome[], lateAfter: number): string {
  const absent = rows.filter((row) => row.status === 'ABSENT').length
  const late = rows.filter((row) => row.status === 'LATE' && row.minutes >= lateAfter).length
  return [
    plural(rows.length - absent - late, 'présent'),
    plural(absent, 'absent'),
    plural(late, 'retard'),
  ].join(', ')
}

export const nameOf = (pupil: { last_name: string; first_name: string }) =>
  `${pupil.last_name} ${pupil.first_name}`

export function toInput(target: RollCallTarget, draft: RollDraft, rows: Outcome[]): RollCallInput {
  const body: RollCallInput = {
    ...target,
    marks: rows
      .filter((row) => row.status !== 'PRESENT')
      .map(({ pupil, status, minutes }) => ({ student: pupil.id, status, late_minutes: minutes })),
  }
  if (!hasScans(draft)) return body
  return {
    ...body,
    scans: Object.values(draft.scans),
    without_card: rows
      .filter((row) => !row.at && row.status !== 'ABSENT')
      .map((row) => row.pupil.id),
  }
}
