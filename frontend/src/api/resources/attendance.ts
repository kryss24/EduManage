import { apiFetch, giveUp } from '../client'
import type {
  AbsenceDto,
  ChildAttendanceDto,
  ChildReasonDto,
  JustificationDto,
  MarkInput,
  ReasonInput,
  RollCallDayDto,
  RollCallInput,
  RollCallSheetDto,
  RollCallTarget,
} from '../types/attendance'

const BASE = '/attendance/'

interface Page<T> {
  next: string | null
  results: T[]
}

/** Le résumé du jour compte toutes les lignes : aucune page ne doit manquer. */
async function listAll<T>(path: string, filters: Record<string, string>): Promise<T[]> {
  const rows: T[] = []
  for (let page = 1; ; page += 1) {
    const params = new URLSearchParams({ ...filters, page: String(page), page_size: '100' })
    const { next, results } = await apiFetch<Page<T>>(`${BASE}${path}/?${params}`)
    rows.push(...results)
    if (!next) return rows
  }
}

function reasonForm({ proof, ...fields }: ReasonInput & { student?: string }): FormData {
  const body = new FormData()
  for (const [name, value] of Object.entries(fields)) body.append(name, value)
  if (proof) body.append('proof', proof)
  return body
}

export const listRollCalls = (date: string) =>
  apiFetch<RollCallDayDto>(`${BASE}roll-calls/?${new URLSearchParams({ date })}`)

export const getRollCallSheet = ({ classroom, date, start_time }: RollCallTarget) =>
  apiFetch<RollCallSheetDto>(
    `${BASE}roll-calls/sheet/?${new URLSearchParams({ classroom, date, start_time })}`,
  )

/** Seuls les absents et les retardataires sont envoyés. Avec la même clé, un second envoi ne compte pas. */
export const closeRollCall = (body: RollCallInput, key: string, school?: string) =>
  apiFetch<RollCallSheetDto>(`${BASE}roll-calls/`, {
    method: 'POST',
    body,
    schoolId: school,
    headers: { 'Idempotency-Key': key },
    signal: giveUp(),
  })

/** Seuls les élèves à changer sont envoyés. */
export const correctRollCall = ({
  id,
  ...body
}: {
  id: string
  reason: string
  marks: MarkInput[]
}) => apiFetch<RollCallSheetDto>(`${BASE}roll-calls/${id}/correct/`, { method: 'POST', body })

export const listAbsences = (filters: { date?: string; classroom?: string; student?: string }) =>
  listAll<AbsenceDto>(
    'absences',
    Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
  )

export const listJustifications = () => listAll<JustificationDto>('justifications', {})

export const justifyAbsence = (input: ReasonInput & { student: string }) =>
  apiFetch<JustificationDto>(`${BASE}justifications/`, { method: 'POST', body: reasonForm(input) })

export const decideJustification = ({
  id,
  ...body
}: {
  id: string
  accepted: boolean
  answer?: string
}) =>
  apiFetch<JustificationDto>(`${BASE}justifications/${id}/decide/`, { method: 'POST', body })

/** Lue par la direction seulement : à télécharger avec le jeton. */
export const proofUrl = (id: string) => `/api${BASE}justifications/${id}/proof/`

export const getChildAttendance = (student: string) =>
  apiFetch<ChildAttendanceDto>(`/parent/children/${student}/attendance/`)

export const sendAbsenceReason = ({ student, ...input }: ReasonInput & { student: string }) =>
  apiFetch<ChildReasonDto>(`/parent/children/${student}/absence-reasons/`, {
    method: 'POST',
    body: reasonForm(input),
  })
