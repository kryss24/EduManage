import { http, HttpResponse } from 'msw'
import type { ParentChildDto, ParentSequenceOptionDto } from '../../api/types/parent'
import {
  computeProvisionalSubjectAverage,
  computeProvisionalWeightedAverage,
  getProvisionalAppreciation,
} from '../../utils/gradeCalculations'
import { applySimulation, authenticateBearer, mockDb, nextMockUuid } from '../db'
import { isValidPhone } from '../helpers'
import type { MockUserRecord } from '../seed'
import { computeStudentTuition, getGuardianChildStudentIds } from './payments'
import { getMockSchoolSettings } from '../schoolSettings'

function requireParentUser(
  request: Request,
): { user: MockUserRecord; schoolId: string } | { error: Response } {
  const user = authenticateBearer(request)
  if (!user) {
    return {
      error: HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 }),
    }
  }
  if (user.role !== 'PARENT' || !user.schoolId) {
    return {
      error: HttpResponse.json(
        { detail: "Accès strictement réservé à l'espace parent." },
        { status: 403 },
      ),
    }
  }
  return { user, schoolId: user.schoolId }
}

function buildParentChildrenList(user: MockUserRecord, schoolId: string): ParentChildDto[] {
  const childIds = getGuardianChildStudentIds(user, schoolId)
  const activeYear = mockDb.years.find((y) => y.school === schoolId && y.is_active)

  return mockDb.students
    .filter((st) => st.school === schoolId && childIds.has(st.id))
    .map((st) => {
      const enrollment =
        mockDb.enrollments.find(
          (e) =>
            e.school === schoolId &&
            e.student === st.id &&
            (!activeYear || e.academic_year === activeYear.id),
        ) ??
        mockDb.enrollments.find((e) => e.school === schoolId && e.student === st.id)

      const classroom = enrollment
        ? mockDb.classrooms.find((c) => c.id === enrollment.classroom && c.school === schoolId)
        : undefined
      const year = enrollment
        ? mockDb.years.find((y) => y.id === enrollment.academic_year)
        : activeYear

      const cts = classroom
        ? mockDb.classroomTeachers.filter((ct) => ct.classroom === classroom.id)
        : []
      const frAssignment = cts.find((ct) => ct.section === 'FR')
      const enAssignment = cts.find((ct) => ct.section === 'EN')
      const frTeacher = frAssignment
        ? mockDb.teachers.find((t) => t.id === frAssignment.teacher)
        : undefined
      const enTeacher = enAssignment
        ? mockDb.teachers.find((t) => t.id === enAssignment.teacher)
        : undefined

      return {
        student_id: st.id,
        matricule: st.matricule,
        first_name: st.first_name,
        last_name: st.last_name,
        classroom: classroom?.id ?? '',
        classroom_name: classroom?.name ?? 'Non inscrit',
        academic_year: year?.id ?? '',
        academic_year_label: year?.label ?? '',
        fr_teacher_name: frTeacher
          ? `${frTeacher.first_name} ${frTeacher.last_name}`.trim()
          : null,
        en_teacher_name: enTeacher
          ? `${enTeacher.first_name} ${enTeacher.last_name}`.trim()
          : null,
      }
    })
}

function computePublishedSequenceStats(
  schoolId: string,
  studentId: string,
  classroomId: string,
  academicYearId: string,
  sequenceId: string,
) {
  const wf = mockDb.gradeWorkflows.find(
    (w) =>
      w.school === schoolId &&
      w.classroom === classroomId &&
      w.sequence === sequenceId &&
      w.status === 'PUBLISHED',
  )
  if (!wf) {
    return null
  }

  const classSubjects = mockDb.subjects.filter(
    (s) => s.school === schoolId && s.classroom === classroomId,
  )
  const subjectIds = new Set(classSubjects.map((s) => s.id))
  const subjectCoeff = new Map(classSubjects.map((s) => [s.id, s.coefficient]))

  const enrolledIds = mockDb.enrollments
    .filter((e) => e.classroom === classroomId && e.academic_year === academicYearId)
    .map((e) => e.student)

  const studentAverages = enrolledIds.map((stId) => {
    const stGrades = mockDb.grades.filter(
      (g) =>
        g.school === schoolId &&
        g.student === stId &&
        g.sequence === sequenceId &&
        subjectIds.has(g.subject),
    )
    const avg = computeProvisionalWeightedAverage(
      stGrades.map((g) => ({ value: g.value, coefficient: subjectCoeff.get(g.subject) ?? 1 })),
    )
    return { student_id: stId, average: avg }
  })

  const ranked = studentAverages
    .filter((r) => r.average !== null)
    .slice()
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
  const rankMap = new Map<string, number>()
  ranked.forEach((row, idx) => {
    if (idx > 0 && row.average === ranked[idx - 1]!.average) {
      rankMap.set(row.student_id, rankMap.get(ranked[idx - 1]!.student_id)!)
    } else {
      rankMap.set(row.student_id, idx + 1)
    }
  })

  const settings = getMockSchoolSettings(schoolId)
  const targetAvg = studentAverages.find((s) => s.student_id === studentId)?.average ?? null
  const targetRank = rankMap.get(studentId) ?? null

  const subjects = classSubjects.map((subj) => {
    const teacher = mockDb.teachers.find((t) => t.id === subj.teacher)
    const subjGrades = mockDb.grades.filter(
      (g) => g.school === schoolId && g.subject === subj.id && g.sequence === sequenceId,
    )
    const stGrade = subjGrades.find((g) => g.student === studentId)
    return {
      subject_id: subj.id,
      subject_name: subj.name,
      coefficient: subj.coefficient,
      teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
      value: stGrade?.value ?? null,
      class_average: settings.parents_see_class_average
        ? computeProvisionalSubjectAverage(subjGrades.map((g) => g.value))
        : null,
      appreciation: getProvisionalAppreciation(
        stGrade?.value ?? null,
        settings.appreciation_bands,
      ),
    }
  })

  return {
    overall_average: targetAvg,
    rank: settings.parents_see_rank ? targetRank : null,
    class_size: enrolledIds.length,
    appreciation: getProvisionalAppreciation(targetAvg, settings.appreciation_bands),
    subjects,
  }
}

export const parentHandlers = [
  http.get('/api/parent/children/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    return HttpResponse.json({
      results: buildParentChildrenList(auth.user, auth.schoolId),
    })
  }),

  http.get('/api/parent/children/:studentId/overview/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const child = buildParentChildrenList(auth.user, auth.schoolId).find(
      (c) => c.student_id === params.studentId,
    )
    if (!child) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const sequences: ParentSequenceOptionDto[] = mockDb.sequences
      .filter((s) => s.school === auth.schoolId && s.academic_year === child.academic_year)
      .sort((a, b) => a.number - b.number)
      .map((s) => ({
        id: s.id,
        number: s.number,
        trimester: s.trimester,
        is_published: mockDb.gradeWorkflows.some(
          (w) =>
            w.school === auth.schoolId &&
            w.classroom === child.classroom &&
            w.sequence === s.id &&
            w.status === 'PUBLISHED',
        ),
      }))

    const url = new URL(request.url)
    const seqParam = url.searchParams.get('sequence')
    const selectedSequence =
      (seqParam ? sequences.find((s) => s.id === seqParam) : undefined) ??
      sequences.slice().reverse().find((s) => s.is_published) ??
      sequences[0] ??
      null

    const publishedStats =
      selectedSequence && child.classroom
        ? computePublishedSequenceStats(
            auth.schoolId,
            child.student_id,
            child.classroom,
            child.academic_year,
            selectedSequence.id,
          )
        : null

    const evolution = sequences
      .filter((seq) => seq.is_published && child.classroom)
      .map((seq) => {
        const stats = computePublishedSequenceStats(
          auth.schoolId,
          child.student_id,
          child.classroom,
          child.academic_year,
          seq.id,
        )
        return {
          sequence_id: seq.id,
          sequence_number: seq.number,
          label: `Séq. ${seq.number}`,
          average: stats?.overall_average ?? null,
        }
      })
      .filter((pt) => pt.average !== null)

    const tuition = computeStudentTuition(auth.schoolId, child.student_id, child.academic_year)
    const nextInst = tuition?.installments
      .filter((i) => i.remaining_amount > 0)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0]

    return HttpResponse.json({
      child,
      sequences,
      selected_sequence: selectedSequence,
      overall_average: publishedStats?.overall_average ?? null,
      rank: publishedStats?.rank ?? null,
      class_size: publishedStats?.class_size ?? 0,
      appreciation: publishedStats?.appreciation ?? null,
      recent_grades: publishedStats
        ? publishedStats.subjects
            .filter((s) => s.value !== null)
            .slice(0, 5)
            .map((s) => ({
              subject_id: s.subject_id,
              subject_name: s.subject_name,
              coefficient: s.coefficient,
              value: s.value!,
              appreciation: s.appreciation,
            }))
        : [],
      evolution,
      tuition_summary: {
        overall_status: tuition?.overall_status ?? 'UNCONFIGURED',
        total_due: tuition?.total_due ?? 0,
        total_paid: tuition?.total_paid ?? 0,
        total_remaining: tuition?.total_remaining ?? 0,
        next_installment: nextInst
          ? {
              label: nextInst.label,
              due_date: nextInst.due_date,
              remaining_amount: nextInst.remaining_amount,
            }
          : null,
      },
    })
  }),

  http.get('/api/parent/children/:studentId/results/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const child = buildParentChildrenList(auth.user, auth.schoolId).find(
      (c) => c.student_id === params.studentId,
    )
    if (!child) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const sequences: ParentSequenceOptionDto[] = mockDb.sequences
      .filter((s) => s.school === auth.schoolId && s.academic_year === child.academic_year)
      .sort((a, b) => a.number - b.number)
      .map((s) => ({
        id: s.id,
        number: s.number,
        trimester: s.trimester,
        is_published: mockDb.gradeWorkflows.some(
          (w) =>
            w.school === auth.schoolId &&
            w.classroom === child.classroom &&
            w.sequence === s.id &&
            w.status === 'PUBLISHED',
        ),
      }))

    const url = new URL(request.url)
    const seqParam = url.searchParams.get('sequence')
    const selectedSequence =
      (seqParam ? sequences.find((s) => s.id === seqParam) : undefined) ??
      sequences.slice().reverse().find((s) => s.is_published) ??
      sequences[0] ??
      null

    const publishedStats =
      selectedSequence && child.classroom
        ? computePublishedSequenceStats(
            auth.schoolId,
            child.student_id,
            child.classroom,
            child.academic_year,
            selectedSequence.id,
          )
        : null

    return HttpResponse.json({
      child,
      sequences,
      selected_sequence: selectedSequence,
      is_published: Boolean(publishedStats),
      overall_average: publishedStats?.overall_average ?? null,
      rank: publishedStats?.rank ?? null,
      class_size: publishedStats?.class_size ?? 0,
      appreciation: publishedStats?.appreciation ?? null,
      subjects: publishedStats?.subjects ?? [],
    })
  }),

  http.get('/api/parent/support-messages/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const results = mockDb.parentSupportMessages
      .filter((m) => m.school === auth.schoolId && m.parent_user === auth.user.id)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((m) => {
        const st = m.student ? mockDb.students.find((s) => s.id === m.student) : undefined
        return {
          id: m.id,
          student: m.student,
          student_name: st ? `${st.first_name} ${st.last_name}`.trim() : null,
          subject: m.subject,
          description: m.description,
          status: m.status,
          school_reply: m.school_reply,
          created_at: m.created_at,
          updated_at: m.updated_at,
        }
      })

    return HttpResponse.json({ results })
  }),

  http.post('/api/parent/support-messages/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    if (!getMockSchoolSettings(auth.schoolId).parents_can_write) {
      return HttpResponse.json(
        { detail: 'L’école ne reçoit pas de messages dans l’application.' },
        { status: 403 },
      )
    }

    const body = (await request.json()) as {
      student?: string | null
      subject?: string
      description?: string
    }
    const subject = (body.subject ?? '').trim()
    const description = (body.description ?? '').trim()
    const studentId = body.student || null

    if (subject.length < 3) {
      return HttpResponse.json(
        { subject: ["L'objet de la demande est obligatoire (3 caractères minimum)."] },
        { status: 400 },
      )
    }
    if (description.length < 5) {
      return HttpResponse.json(
        { description: ['Décrivez votre demande (5 caractères minimum).'] },
        { status: 400 },
      )
    }

    if (studentId) {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!children.has(studentId)) {
        return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
      }
    }

    const nowIso = new Date().toISOString()
    const created = {
      id: nextMockUuid('b2000000'),
      school: auth.schoolId,
      parent_user: auth.user.id,
      student: studentId,
      subject,
      description,
      status: 'OPEN' as const,
      school_reply: null,
      created_at: nowIso,
      updated_at: nowIso,
    }
    mockDb.parentSupportMessages.push(created)
    const st = studentId ? mockDb.students.find((s) => s.id === studentId) : undefined

    return HttpResponse.json(
      {
        id: created.id,
        student: created.student,
        student_name: st ? `${st.first_name} ${st.last_name}`.trim() : null,
        subject: created.subject,
        description: created.description,
        status: created.status,
        school_reply: created.school_reply,
        created_at: created.created_at,
        updated_at: created.updated_at,
      },
      { status: 201 },
    )
  }),

  http.get('/api/parent/notifications/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const results = mockDb.parentNotifications
      .filter((n) => n.school === auth.schoolId && n.parent_user === auth.user.id)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        category: n.category,
        is_read: n.is_read,
        student_id: n.student_id,
        created_at: n.created_at,
      }))

    return HttpResponse.json({
      unread_count: results.filter((n) => !n.is_read).length,
      results,
    })
  }),

  http.post('/api/parent/notifications/read-all/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    mockDb.parentNotifications
      .filter((n) => n.school === auth.schoolId && n.parent_user === auth.user.id)
      .forEach((n) => {
        n.is_read = true
      })

    return HttpResponse.json({ ok: true })
  }),

  http.post('/api/parent/notifications/:notificationId/read/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const item = mockDb.parentNotifications.find(
      (n) =>
        n.id === params.notificationId &&
        n.school === auth.schoolId &&
        n.parent_user === auth.user.id,
    )
    if (!item) {
      return HttpResponse.json({ detail: 'Notification introuvable.' }, { status: 404 })
    }
    item.is_read = true
    return HttpResponse.json({ ok: true })
  }),

  http.get('/api/parent/profile/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
    return HttpResponse.json({
      id: auth.user.id,
      first_name: auth.user.first_name,
      last_name: auth.user.last_name,
      email: auth.user.email,
      phone: auth.user.phone ?? '',
      children_count: children.size,
    })
  }),

  http.patch('/api/parent/profile/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      phone?: string
    }
    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const phone = (body.phone ?? '').trim()

    if (!firstName || !lastName) {
      return HttpResponse.json(
        { first_name: ['Le prénom et le nom sont obligatoires.'] },
        { status: 400 },
      )
    }
    if (phone && !isValidPhone(phone)) {
      return HttpResponse.json(
        { phone: ['Numéro de téléphone invalide.'] },
        { status: 400 },
      )
    }

    auth.user.first_name = firstName
    auth.user.last_name = lastName
    auth.user.phone = phone

    const guardian = mockDb.guardians.find(
      (g) => g.school === auth.schoolId && g.user === auth.user.id,
    )
    if (guardian) {
      guardian.first_name = firstName
      guardian.last_name = lastName
      guardian.phone = phone
    }

    const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
    return HttpResponse.json({
      id: auth.user.id,
      first_name: auth.user.first_name,
      last_name: auth.user.last_name,
      email: auth.user.email,
      phone: auth.user.phone ?? '',
      children_count: children.size,
    })
  }),
]
