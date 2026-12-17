import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  getTeacherAssignedClassroomIds,
  requireFeatureAccess,
} from '../helpers'
import { buildMinimalBatchExportBytes, buildMinimalPdfBytes } from '../pdfFixtures'
import { getGuardianChildStudentIds } from './payments'

function isClassroomSequencePublished(schoolId: string, classroomId: string, sequenceId: string): boolean {
  const wf = mockDb.gradeWorkflows.find(
    (w) => w.school === schoolId && w.classroom === classroomId && w.sequence === sequenceId,
  )
  return wf?.status === 'PUBLISHED'
}

export const documentsHandlers = [
  http.get('/api/payments/:paymentId/receipt.pdf', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    const record = mockDb.payments.find(
      (p) => p.id === params.paymentId && p.school === auth.schoolId,
    )
    if (!record) {
      return HttpResponse.json({ detail: 'Paiement introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'PARENT') {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!children.has(record.student)) {
        return HttpResponse.json({ detail: 'Paiement introuvable.' }, { status: 404 })
      }
    }

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const student = mockDb.students.find((s) => s.id === record.student)
    const classroom = mockDb.classrooms.find((c) => c.id === record.classroom)
    const pdfBytes = buildMinimalPdfBytes([
      `${school.name} - ${school.city}`,
      `RECU DE SCOLARITE OFFICIEL N° ${record.receipt_number}`,
      `Eleve : ${student ? `${student.first_name} ${student.last_name} (${student.matricule})` : record.student}`,
      `Classe : ${classroom?.name ?? record.classroom}`,
      `Montant encaisse : ${record.amount} FCFA`,
      `Caissier : ${record.recorded_by_name} | Statut : ${record.status === 'CANCELLED' ? 'ANNULE' : 'VALIDE'}`,
    ])

    return new HttpResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="recu-${record.receipt_number}.pdf"`,
      },
    })
  }),

  http.get('/api/students/:studentId/report-card.pdf', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'report_cards', 'L')
    if ('error' in auth) return auth.error

    const student = mockDb.students.find(
      (s) => s.id === params.studentId && s.school === auth.schoolId,
    )
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'PARENT') {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!children.has(student.id)) {
        return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
      }
    }

    const url = new URL(request.url)
    const sequenceId = url.searchParams.get('sequence')
    if (!sequenceId) {
      return HttpResponse.json(
        { detail: 'Le paramètre sequence est obligatoire.' },
        { status: 400 },
      )
    }

    const sequence = mockDb.sequences.find(
      (s) => s.id === sequenceId && s.school === auth.schoolId,
    )
    if (!sequence) {
      return HttpResponse.json({ detail: 'Séquence introuvable.' }, { status: 404 })
    }

    const enrollment = mockDb.enrollments.find(
      (e) =>
        e.school === auth.schoolId &&
        e.student === student.id &&
        e.academic_year === sequence.academic_year,
    )
    const classroom = enrollment
      ? mockDb.classrooms.find((c) => c.id === enrollment.classroom)
      : undefined
    if (!classroom) {
      return HttpResponse.json(
        { detail: 'Aucune inscription trouvée pour cet élève sur cette séquence.' },
        { status: 404 },
      )
    }

    if (auth.user.role === 'TEACHER') {
      const assigned = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      if (!assigned.includes(classroom.id)) {
        return HttpResponse.json(
          { detail: "Vous n'avez pas accès au bulletin de cette classe." },
          { status: 403 },
        )
      }
    }

    if (!isClassroomSequencePublished(auth.schoolId, classroom.id, sequence.id)) {
      return HttpResponse.json(
        {
          code: 'sequence_not_published',
          detail:
            'Le bulletin ne peut être téléchargé qu’après publication définitive des notes de cette séquence.',
        },
        { status: 409 },
      )
    }

    const school = mockDb.schools.find((s) => s.id === auth.schoolId)!
    const pdfBytes = buildMinimalPdfBytes([
      `EduManage - Bulletin scolaire (Sequence ${sequence.number})`,
      `Ecole : ${school.name}`,
      `Classe : ${classroom.name}`,
      `Eleve : ${student.last_name} ${student.first_name} (${student.matricule})`,
    ])

    return new HttpResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="bulletin-${student.matricule}-seq${sequence.number}.pdf"`,
      },
    })
  }),

  http.post('/api/classrooms/:classroomId/report-cards/export/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'report_cards', 'L')
    if ('error' in auth) return auth.error

    if (auth.user.role === 'PARENT' || auth.user.role === 'CASHIER') {
      return HttpResponse.json(
        { detail: "Vous n'êtes pas autorisé à lancer un export groupé." },
        { status: 403 },
      )
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.classroomId && c.school === auth.schoolId,
    )
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'TEACHER') {
      const assigned = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      if (!assigned.includes(classroom.id)) {
        return HttpResponse.json(
          { detail: "Vous n'avez pas accès à cette classe." },
          { status: 403 },
        )
      }
    }

    const body = (await request.json()) as { sequence?: string }
    const sequence = mockDb.sequences.find(
      (s) => s.id === body.sequence && s.school === auth.schoolId,
    )
    if (!sequence || sequence.academic_year !== classroom.academic_year) {
      return HttpResponse.json({ detail: 'Séquence invalide pour cette classe.' }, { status: 400 })
    }

    if (!isClassroomSequencePublished(auth.schoolId, classroom.id, sequence.id)) {
      return HttpResponse.json(
        {
          code: 'sequence_not_published',
          detail:
            'L’export groupé des bulletins n’est disponible qu’après publication définitive de la séquence.',
        },
        { status: 409 },
      )
    }

    const totalStudents = mockDb.enrollments.filter(
      (e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year,
    ).length
    const jobId = nextMockUuid('9f000000')
    const job = {
      job_id: jobId,
      school: auth.schoolId,
      classroom: classroom.id,
      classroom_name: classroom.name,
      sequence: sequence.id,
      sequence_number: sequence.number,
      polls: 0,
      status: 'PENDING' as const,
      progress: 0,
      total_students: totalStudents,
      processed_students: 0,
      filename: null,
      error: null,
    }
    mockDb.documentExportJobs.set(jobId, job)

    return HttpResponse.json(
      {
        job_id: job.job_id,
        classroom: job.classroom,
        classroom_name: job.classroom_name,
        sequence: job.sequence,
        sequence_number: job.sequence_number,
        status: job.status,
        progress: job.progress,
        total_students: job.total_students,
        processed_students: job.processed_students,
        filename: null,
        download_url: null,
        error: null,
      },
      { status: 202 },
    )
  }),

  http.get('/api/documents/exports/:jobId/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'report_cards', 'L')
    if ('error' in auth) return auth.error

    const job = mockDb.documentExportJobs.get(String(params.jobId))
    if (!job || job.school !== auth.schoolId) {
      return HttpResponse.json({ detail: 'Tâche introuvable.' }, { status: 404 })
    }

    if (job.status !== 'COMPLETED' && job.status !== 'FAILED') {
      job.polls += 1
      if (job.polls === 1) {
        job.status = 'RUNNING'
        job.progress = 55
        job.processed_students = Math.max(1, Math.floor(job.total_students / 2))
      } else {
        job.status = 'COMPLETED'
        job.progress = 100
        job.processed_students = job.total_students
        job.filename = `bulletins-${job.classroom_name.toLowerCase().replace(/\s+/g, '-')}-seq${job.sequence_number}.pdf`
      }
    }

    return HttpResponse.json({
      job_id: job.job_id,
      classroom: job.classroom,
      classroom_name: job.classroom_name,
      sequence: job.sequence,
      sequence_number: job.sequence_number,
      status: job.status,
      progress: job.progress,
      total_students: job.total_students,
      processed_students: job.processed_students,
      filename: job.filename,
      download_url:
        job.status === 'COMPLETED' ? `/documents/exports/${job.job_id}/download/` : null,
      error: job.error,
    })
  }),

  http.get('/api/documents/exports/:jobId/download/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'report_cards', 'L')
    if ('error' in auth) return auth.error

    const job = mockDb.documentExportJobs.get(String(params.jobId))
    if (!job || job.school !== auth.schoolId) {
      return HttpResponse.json({ detail: 'Tâche introuvable.' }, { status: 404 })
    }

    if (job.status !== 'COMPLETED') {
      return HttpResponse.json(
        { code: 'export_not_ready', detail: 'L’export n’est pas encore prêt.' },
        { status: 409 },
      )
    }

    const bytes = buildMinimalBatchExportBytes(job.classroom_name, job.sequence_number)
    return new HttpResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${job.filename ?? 'bulletins.pdf'}"`,
      },
    })
  }),
]
