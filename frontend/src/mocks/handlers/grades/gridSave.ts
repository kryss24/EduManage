import { http, HttpResponse } from 'msw'
import type { GradeGridSaveResponseDto } from '../../../api/types/grades'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { canUserEditSubject, getEffectiveWorkflowStatus } from './helpers'
import { saveGradeEntry } from './saveGradeEntry'
import { buildGridResponse } from './serializers'

export const gradeGridSaveHandlers = [
  http.put('/api/grades/grid/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      subject?: string
      sequence?: string
      grades?: Array<{ student?: string; value?: unknown; base_updated_at?: string | null }>
      detect_conflicts?: boolean
    }

    if (!body.subject || !body.sequence || !Array.isArray(body.grades)) {
      return HttpResponse.json(
        { detail: 'Corps invalide : subject, sequence et grades sont obligatoires.' },
        { status: 400 },
      )
    }

    const subject = mockDb.subjects.find((s) => s.id === body.subject && s.school === auth.schoolId)
    const sequence = mockDb.sequences.find(
      (s) => s.id === body.sequence && s.school === auth.schoolId,
    )
    if (!subject || !sequence) {
      return HttpResponse.json({ detail: 'Matière ou séquence introuvable.' }, { status: 404 })
    }

    if (!canUserEditSubject(auth.user, auth.schoolId, subject)) {
      return HttpResponse.json(
        { detail: 'Vous ne pouvez saisir ou modifier que les notes de vos propres matières.' },
        { status: 403 },
      )
    }

    const classroom = mockDb.classrooms.find((c) => c.id === subject.classroom)
    const year = mockDb.years.find((y) => y.id === sequence.academic_year)
    if (!classroom || !year || classroom.academic_year !== sequence.academic_year) {
      return HttpResponse.json(
        { detail: "Cette séquence n'appartient pas à l'année scolaire de la classe." },
        { status: 400 },
      )
    }
    if (year.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Année scolaire archivée : la saisie des notes est bloquée.',
        },
        { status: 409 },
      )
    }
    const idempotencyKey = request.headers.get('Idempotency-Key')
    if (idempotencyKey && mockDb.gradeIdempotencyKeys.has(idempotencyKey)) {
      const cached = JSON.parse(
        mockDb.gradeIdempotencyKeys.get(idempotencyKey)!,
      ) as GradeGridSaveResponseDto
      return HttpResponse.json(cached)
    }

    const currentWfStatus = getEffectiveWorkflowStatus(
      auth.schoolId,
      classroom.id,
      sequence.id,
      subject.id,
    )
    const isLocked =
      currentWfStatus !== 'OPEN' ||
      mockDb.lockedSubjectSequences.has(`${subject.id}:${sequence.id}`)
    if (isLocked && !body.detect_conflicts) {
      return HttpResponse.json(
        {
          code: 'sequence_locked',
          detail: 'Cette séquence est déjà soumise, validée ou publiée.',
        },
        { status: 409 },
      )
    }

    const enrolledIds = new Set(
      mockDb.enrollments
        .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
        .map((e) => e.student),
    )

    const now = new Date().toISOString()
    const results = body.grades.map((entry) =>
      saveGradeEntry(entry, {
        auth,
        subject,
        sequence,
        enrolledIds,
        isLocked,
        detectConflicts: Boolean(body.detect_conflicts),
        now,
      }),
    )
    const savedCount = results.filter((row) => row.status === 'saved').length
    const errorCount = results.length - savedCount

    const updatedGrid = buildGridResponse(subject, sequence.id, auth.schoolId, true)
    const responsePayload: GradeGridSaveResponseDto = {
      subject: subject.id,
      sequence: sequence.id,
      saved_count: savedCount,
      error_count: errorCount,
      graded_count: updatedGrid.graded_count,
      total_students: updatedGrid.total_students,
      entry_status: updatedGrid.entry_status,
      class_average: updatedGrid.class_average,
      average_is_provisional: true,
      results,
    }

    if (idempotencyKey) {
      mockDb.gradeIdempotencyKeys.set(idempotencyKey, JSON.stringify(responsePayload))
    }

    return HttpResponse.json(responsePayload)
  }),
]
