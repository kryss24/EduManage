import { http, HttpResponse } from 'msw'
import type { ChildReasonDto, JustificationDto } from '../../api/types/attendance'
import { toIsoDate } from '../../utils/week'
import { absencesOf, attendance, ownAbsence, pupilName } from '../attendance'
import { applySimulation, mockDb } from '../db'
import { paginate } from '../helpers'
import type { MockUserRecord } from '../seed'
import type { MockJustificationRecord } from '../seed/attendance'
import { attendanceRoute, fullName } from './attendance'
import { buildParentChildrenList, requireParentUser } from './parent/helpers'
import { hasValidImageMagicBytes, toDataUrl } from './students/photo'
import { invalid, notFound, refuse } from './timetable'

const MAX_PROOF_BYTES = 4 * 1024 * 1024

function describeOwn(row: MockJustificationRecord): ChildReasonDto {
  const { id, start_date, end_date, reason, status, answer, proof } = row
  return { id, start_date, end_date, reason, status, answer, has_proof: proof !== null }
}

const describe = (row: MockJustificationRecord): JustificationDto => ({
  ...describeOwn(row),
  student: pupilName(row.student),
  from_parent: row.from_parent,
  created_by: row.created_by,
  created_at: row.created_at,
})

/** Lit le formulaire et crée le motif, ou renvoie le refus. */
async function create(
  form: FormData,
  school: string,
  student: string,
  user: MockUserRecord,
  fromParent: boolean,
): Promise<MockJustificationRecord | Response> {
  const text = (name: string) => String(form.get(name) ?? '').trim()
  const [start_date, end_date, reason] = [text('start_date'), text('end_date'), text('reason')]
  if (!reason) return invalid('reason', 'Ce champ ne peut être vide.')
  if (end_date < start_date) return invalid('end_date', 'La fin vient avant le début.')
  const isNoted = absencesOf(school).some(
    (a) => a.student.id === student && start_date <= a.date && a.date <= end_date,
  )
  if (!isNoted) {
    return invalid('start_date', "Aucune absence ni aucun retard n'est noté à ces dates.")
  }
  const file = form.get('proof')
  const bytes = file && typeof file !== 'string' ? new Uint8Array(await file.arrayBuffer()) : null
  if (bytes && !hasValidImageMagicBytes(bytes)) {
    return invalid('proof', 'Format non supporté. Utilisez une photo PNG ou JPG.')
  }
  if (bytes && bytes.length > MAX_PROOF_BYTES) {
    return invalid('proof', 'La photo dépasse la taille maximale de 4 Mo.')
  }
  const row: MockJustificationRecord = {
    id: crypto.randomUUID(),
    school,
    student,
    start_date,
    end_date,
    reason,
    status: fromParent ? 'PENDING' : 'ACCEPTED',
    answer: '',
    from_parent: fromParent,
    created_by: fullName(user),
    created_at: new Date().toISOString(),
    proof: bytes && toDataUrl(bytes),
  }
  attendance().justifications.push(row)
  return row
}

function childOf(request: Request, studentId: unknown) {
  const auth = requireParentUser(request)
  if ('error' in auth) return auth
  const child = buildParentChildrenList(auth.user).find((c) => c.student_id === studentId)
  if (!child) {
    return { error: HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 }) }
  }
  return { user: auth.user, child }
}

const canWrite = (school: string) => mockDb.schools.find((s) => s.id === school)!.plan !== 'STARTER'

export const attendanceReasonsHandlers = [
  attendanceRoute('get', 'justifications/', 'A', ({ school, url }) =>
    HttpResponse.json(
      paginate(
        attendance()
          .justifications.filter((j) => j.school === school)
          .map(describe)
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        url,
      ),
    ),
  ),
  attendanceRoute('post', 'justifications/', 'A', async ({ school, user, request }) => {
    const form = await request.formData()
    const student = String(form.get('student'))
    if (!mockDb.students.some((s) => s.id === student && s.school === school)) {
      return invalid('student', 'Élève inconnu.')
    }
    const made = await create(form, school, student, user, false)
    return made instanceof Response ? made : HttpResponse.json(describe(made), { status: 201 })
  }),
  attendanceRoute('post', 'justifications/:id/decide/', 'A', async ({ school, id, request }) => {
    const row = attendance().justifications.find((j) => j.id === id && j.school === school)
    if (!row) return notFound()
    const { accepted, answer = '' } = (await request.json()) as {
      accepted: boolean
      answer?: string
    }
    const status = accepted ? 'ACCEPTED' : 'REFUSED'
    if (row.status === status) return refuse('Cette décision est déjà prise.', 'already_decided')
    Object.assign(row, { status, answer })
    return HttpResponse.json(describe(row))
  }),
  attendanceRoute('get', 'justifications/:id/proof/', 'A', async ({ school, id }) => {
    const row = attendance().justifications.find((j) => j.id === id && j.school === school)
    if (!row?.proof) return notFound()
    const bytes = Uint8Array.from(atob(row.proof.split(',')[1]!), (c) => c.charCodeAt(0))
    return new HttpResponse(bytes, { headers: { 'Content-Type': 'image/jpeg' } })
  }),

  http.get('/api/parent/children/:studentId/attendance/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const found = childOf(request, params.studentId)
    if ('error' in found) return found.error
    const { school, student_id, classroom, academic_year } = found.child
    const rows = absencesOf(school).filter((a) => a.student.id === student_id)
    const sum = (list: typeof rows) => list.reduce((total, a) => total + a.minutes, 0)
    const absent = rows.filter((a) => a.status === 'ABSENT')
    // L'année de démonstration est passée : les totaux portent sur les appels récents
    const today = toIsoDate(new Date())
    const started = mockDb.sequences
      .filter((s) => s.academic_year === academic_year && (s.start_date ?? '') <= today)
      .sort((a, b) => a.number - b.number)
    return HttpResponse.json({
      sequence: started.at(-1)?.number ?? null,
      tracked: attendance().rollCalls.some((r) => r.classroom === classroom),
      absent_minutes: sum(absent),
      unjustified_minutes: sum(absent.filter((a) => a.state !== 'ACCEPTED')),
      late_count: rows.length - absent.length,
      can_send_reason: canWrite(school),
      absences: rows.map(ownAbsence),
      reasons: attendance()
        .justifications.filter((j) => j.student === student_id)
        .map(describeOwn),
    })
  }),

  http.post('/api/parent/children/:studentId/absence-reasons/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const found = childOf(request, params.studentId)
    if ('error' in found) return found.error
    const { school, student_id } = found.child
    if (!canWrite(school)) {
      return HttpResponse.json(
        { detail: "L'offre de l'école ne comprend pas les messages.", code: 'plan_feature_unavailable' },
        { status: 403 },
      )
    }
    const form = await request.formData()
    const [start, end] = [String(form.get('start_date')), String(form.get('end_date'))]
    const isWaiting = attendance().justifications.some(
      (j) =>
        j.student === student_id &&
        j.status === 'PENDING' &&
        j.start_date <= end &&
        j.end_date >= start,
    )
    if (isWaiting) {
      return refuse(
        "Un motif attend déjà la réponse de l'école pour ces dates.",
        'justification_pending',
      )
    }
    const made = await create(form, school, student_id, found.user, true)
    return made instanceof Response ? made : HttpResponse.json(describeOwn(made), { status: 201 })
  }),
]
