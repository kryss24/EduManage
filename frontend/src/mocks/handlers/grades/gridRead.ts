import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { canUserEditSubject } from './helpers'
import { buildGridResponse } from './serializers'

export const gradeGridReadHandlers = [
  http.get('/api/grades/grid/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const subjectId = url.searchParams.get('subject')
    const sequenceId = url.searchParams.get('sequence')
    if (!subjectId || !sequenceId) {
      return HttpResponse.json(
        { detail: 'Les paramètres subject et sequence sont requis.' },
        { status: 400 },
      )
    }

    const subject = mockDb.subjects.find((s) => s.id === subjectId && s.school === auth.schoolId)
    const sequence = mockDb.sequences.find((s) => s.id === sequenceId && s.school === auth.schoolId)
    if (!subject || !sequence) {
      return HttpResponse.json({ detail: 'Matière ou séquence introuvable.' }, { status: 404 })
    }

    const classroom = mockDb.classrooms.find((c) => c.id === subject.classroom)
    if (!classroom || classroom.academic_year !== sequence.academic_year) {
      return HttpResponse.json(
        { detail: "Cette séquence n'appartient pas à l'année scolaire de la classe." },
        { status: 400 },
      )
    }

    if (auth.user.role === 'TEACHER' && !canUserEditSubject(auth.user, auth.schoolId, subject)) {
      return HttpResponse.json(
        { detail: 'Vous ne pouvez consulter que les grilles de vos propres matières.' },
        { status: 403 },
      )
    }

    return HttpResponse.json(
      buildGridResponse(
        subject,
        sequence.id,
        auth.schoolId,
        canUserEditSubject(auth.user, auth.schoolId, subject),
      ),
    )
  }),
]
