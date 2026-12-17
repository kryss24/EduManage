import { http, HttpResponse } from 'msw'
import type {
  ClassroomGradeStudentSummaryDto,
  GradeGridSaveResponseDto,
  GradeGridSaveRowResultDto,
  GradeRecordDto,
  SubjectGradeStatusDto,
} from '../../api/types/grades'
import {
  PROVISIONAL_PASS_THRESHOLD,
  classifyEntryStatus,
  computeProvisionalSubjectAverage,
  computeProvisionalWeightedAverage,
  getProvisionalPassStatus,
} from '../../utils/gradeCalculations'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  applySort,
  getTeacherAssignedClassroomIds,
  paginate,
  requireFeatureAccess,
  validateOrdering,
} from '../helpers'
import type { MockSubjectRecord, MockUserRecord } from '../seed'

function resolveCurrentSequenceForSchool(schoolId: string) {
  const activeYear = mockDb.years.find((y) => y.school === schoolId && y.is_active) ?? null
  if (!activeYear) return null
  const seqs = mockDb.sequences
    .filter((s) => s.academic_year === activeYear.id && s.school === schoolId)
    .sort((a, b) => a.number - b.number)
  const today = new Date().toISOString().slice(0, 10)
  return (
    seqs.find((s) => s.start_date <= today && today <= s.end_date) ??
    seqs.find((s) => s.number === 3) ??
    seqs[0] ??
    null
  )
}

function getTeacherRecordIdsForUser(user: MockUserRecord, schoolId: string): string[] {
  return mockDb.teachers
    .filter((t) => t.school === schoolId && t.user === user.id)
    .map((t) => t.id)
}

function canUserEditSubject(
  user: MockUserRecord,
  schoolId: string,
  subject: MockSubjectRecord,
): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'SCHOOL_ADMIN') {
    return true
  }
  if (user.role === 'TEACHER') {
    const teacherIds = getTeacherRecordIdsForUser(user, schoolId)
    return teacherIds.includes(subject.teacher)
  }
  return false
}

function isValidQuarterGrade(value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false
  if (value < 0 || value > 20) return false
  return Math.round(value * 100) % 25 === 0
}

function buildGridResponse(subject: MockSubjectRecord, sequenceId: string, schoolId: string, canEdit: boolean) {
  const classroom = mockDb.classrooms.find((c) => c.id === subject.classroom && c.school === schoolId)!
  const teacher = mockDb.teachers.find((t) => t.id === subject.teacher && t.school === schoolId)
  const sequence = mockDb.sequences.find((s) => s.id === sequenceId && s.school === schoolId)!
  const year = mockDb.years.find((y) => y.id === sequence.academic_year && y.school === schoolId)!

  const enrolledIds = mockDb.enrollments
    .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
    .map((e) => e.student)

  const rows = mockDb.students
    .filter((st) => st.school === schoolId && enrolledIds.includes(st.id))
    .sort((a, b) => {
      const ln = a.last_name.localeCompare(b.last_name, 'fr')
      return ln !== 0 ? ln : a.first_name.localeCompare(b.first_name, 'fr')
    })
    .map((st) => {
      const existing = mockDb.grades.find(
        (g) =>
          g.school === schoolId &&
          g.student === st.id &&
          g.subject === subject.id &&
          g.sequence === sequence.id,
      )
      return {
        student: st.id,
        matricule: st.matricule,
        first_name: st.first_name,
        last_name: st.last_name,
        value: existing ? existing.value : null,
        updated_at: existing ? existing.updated_at : null,
      }
    })

  const gradedValues = rows.map((r) => r.value)
  const gradedCount = gradedValues.filter((v) => v !== null).length
  const totalStudents = rows.length
  const isLocked = mockDb.lockedSubjectSequences.has(`${subject.id}:${sequence.id}`)

  return {
    subject: {
      id: subject.id,
      name: subject.name,
      coefficient: subject.coefficient,
      classroom: classroom.id,
      classroom_name: classroom.name,
      teacher: subject.teacher,
      teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
      teacher_section: teacher?.language_section ?? ('FR' as const),
    },
    sequence: {
      id: sequence.id,
      number: sequence.number,
      trimester: sequence.trimester,
      academic_year: year.id,
      academic_year_label: year.label,
    },
    is_year_archived: year.is_archived,
    can_edit: canEdit && !year.is_archived && !isLocked,
    lock_reason: year.is_archived
      ? 'Année archivée en lecture seule.'
      : isLocked
        ? 'Séquence validée ou publiée.'
        : null,
    workflow_status: isLocked ? ('PUBLISHED' as const) : ('OPEN' as const),
    graded_count: gradedCount,
    total_students: totalStudents,
    entry_status: classifyEntryStatus(gradedCount, totalStudents),
    class_average: computeProvisionalSubjectAverage(gradedValues),
    average_is_provisional: true,
    rows,
  }
}

export const gradesHandlers = [
  http.get('/api/grades/subject-statuses/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const classroomId = url.searchParams.get('classroom')
    const sequenceId = url.searchParams.get('sequence')

    const sequence = sequenceId
      ? mockDb.sequences.find((s) => s.id === sequenceId && s.school === auth.schoolId) ?? null
      : resolveCurrentSequenceForSchool(auth.schoolId)

    if (sequenceId && !sequence) {
      return HttpResponse.json({ detail: 'Séquence introuvable.' }, { status: 404 })
    }

    let subjects = mockDb.subjects.filter((s) => s.school === auth.schoolId)
    if (classroomId) {
      const cls = mockDb.classrooms.find((c) => c.id === classroomId && c.school === auth.schoolId)
      if (!cls) {
        return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
      }
      subjects = subjects.filter((s) => s.classroom === cls.id)
    }

    if (auth.user.role === 'TEACHER') {
      const teacherIds = getTeacherRecordIdsForUser(auth.user, auth.schoolId)
      subjects = subjects.filter((s) => teacherIds.includes(s.teacher))
    }

    const results: SubjectGradeStatusDto[] = subjects.map((subj) => {
      const classroom = mockDb.classrooms.find((c) => c.id === subj.classroom)!
      const teacher = mockDb.teachers.find((t) => t.id === subj.teacher)
      const totalStudents = mockDb.enrollments.filter(
        (e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year,
      ).length
      const subjGrades = sequence
        ? mockDb.grades.filter(
            (g) => g.school === auth.schoolId && g.subject === subj.id && g.sequence === sequence.id,
          )
        : []
      const gradedCount = subjGrades.length
      return {
        subject: subj.id,
        subject_name: subj.name,
        classroom: classroom.id,
        classroom_name: classroom.name,
        coefficient: subj.coefficient,
        teacher: subj.teacher,
        teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
        teacher_section: teacher?.language_section ?? 'FR',
        graded_count: gradedCount,
        total_students: totalStudents,
        entry_status: classifyEntryStatus(gradedCount, totalStudents),
        class_average: computeProvisionalSubjectAverage(subjGrades.map((g) => g.value)),
        workflow_status:
          sequence && mockDb.lockedSubjectSequences.has(`${subj.id}:${sequence.id}`)
            ? 'PUBLISHED'
            : 'OPEN',
        can_edit: canUserEditSubject(auth.user, auth.schoolId, subj),
      }
    })

    return HttpResponse.json({
      sequence: sequence
        ? { id: sequence.id, number: sequence.number, trimester: sequence.trimester }
        : null,
      results,
    })
  }),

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

    const subject = mockDb.subjects.find(
      (s) => s.id === subjectId && s.school === auth.schoolId,
    )
    const sequence = mockDb.sequences.find(
      (s) => s.id === sequenceId && s.school === auth.schoolId,
    )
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

  http.put('/api/grades/grid/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      subject?: string
      sequence?: string
      grades?: Array<{ student?: string; value?: unknown }>
    }

    if (!body.subject || !body.sequence || !Array.isArray(body.grades)) {
      return HttpResponse.json(
        { detail: 'Corps invalide : subject, sequence et grades sont obligatoires.' },
        { status: 400 },
      )
    }

    const subject = mockDb.subjects.find(
      (s) => s.id === body.subject && s.school === auth.schoolId,
    )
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
    if (mockDb.lockedSubjectSequences.has(`${subject.id}:${sequence.id}`)) {
      return HttpResponse.json(
        {
          code: 'sequence_locked',
          detail: 'Cette séquence est déjà validée ou publiée.',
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

    const enrolledIds = new Set(
      mockDb.enrollments
        .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
        .map((e) => e.student),
    )

    const now = new Date().toISOString()
    const results: GradeGridSaveRowResultDto[] = []
    let savedCount = 0
    let errorCount = 0

    for (const entry of body.grades) {
      const studentId = entry.student ?? ''
      if (!enrolledIds.has(studentId)) {
        errorCount += 1
        results.push({
          student: studentId,
          status: 'error',
          value: typeof entry.value === 'number' ? entry.value : null,
          error: "Cet élève n'est pas inscrit dans cette classe.",
        })
        continue
      }

      if (entry.value === null) {
        const idx = mockDb.grades.findIndex(
          (g) =>
            g.school === auth.schoolId &&
            g.student === studentId &&
            g.subject === subject.id &&
            g.sequence === sequence.id,
        )
        if (idx !== -1) {
          mockDb.grades.splice(idx, 1)
        }
        savedCount += 1
        results.push({ student: studentId, status: 'saved', value: null })
        continue
      }

      if (!isValidQuarterGrade(entry.value)) {
        errorCount += 1
        results.push({
          student: studentId,
          status: 'error',
          value: typeof entry.value === 'number' ? entry.value : null,
          error: 'La note doit être comprise entre 0 et 20 par pas de 0,25.',
        })
        continue
      }

      const existing = mockDb.grades.find(
        (g) =>
          g.school === auth.schoolId &&
          g.student === studentId &&
          g.subject === subject.id &&
          g.sequence === sequence.id,
      )
      if (existing) {
        existing.value = entry.value
        existing.entered_by = auth.user.id
        existing.updated_at = now
      } else {
        mockDb.grades.push({
          id: nextMockUuid('e0000000'),
          school: auth.schoolId,
          student: studentId,
          subject: subject.id,
          sequence: sequence.id,
          value: entry.value,
          entered_by: auth.user.id,
          updated_at: now,
        })
      }
      mockDb.subjectsWithGrades.add(subject.id)
      mockDb.sequencesWithGrades.add(sequence.id)
      mockDb.studentsWithDependencies.add(studentId)
      savedCount += 1
      results.push({ student: studentId, status: 'saved', value: entry.value })
    }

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

    if (idempotencyKey && errorCount === 0) {
      mockDb.gradeIdempotencyKeys.set(idempotencyKey, JSON.stringify(responsePayload))
    }

    return HttpResponse.json(responsePayload)
  }),

  http.get('/api/grades/records/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['student__last_name', 'value', 'subject__name'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    const teacherClassroomIds =
      auth.user.role === 'TEACHER'
        ? new Set(getTeacherAssignedClassroomIds(auth.user, auth.schoolId))
        : null

    let items: GradeRecordDto[] = mockDb.grades
      .filter((g) => g.school === auth.schoolId)
      .map((g) => {
        const student = mockDb.students.find((s) => s.id === g.student)
        const subject = mockDb.subjects.find((s) => s.id === g.subject)
        const classroom = subject
          ? mockDb.classrooms.find((c) => c.id === subject.classroom)
          : undefined
        const sequence = mockDb.sequences.find((s) => s.id === g.sequence)
        if (!student || !subject || !classroom || !sequence) return null
        if (teacherClassroomIds && !teacherClassroomIds.has(classroom.id)) return null
        return {
          id: g.id,
          student: student.id,
          student_matricule: student.matricule,
          student_name: `${student.last_name} ${student.first_name}`,
          classroom: classroom.id,
          classroom_name: classroom.name,
          subject: subject.id,
          subject_name: subject.name,
          coefficient: subject.coefficient,
          sequence: sequence.id,
          sequence_number: sequence.number,
          value: g.value,
          pass_status: getProvisionalPassStatus(g.value) ?? 'FAIL',
          updated_at: g.updated_at,
        }
      })
      .filter((x): x is GradeRecordDto => x !== null)

    const classroomParam = url.searchParams.get('classroom')
    if (classroomParam) items = items.filter((r) => r.classroom === classroomParam)
    const subjectParam = url.searchParams.get('subject')
    if (subjectParam) items = items.filter((r) => r.subject === subjectParam)
    const sequenceParam = url.searchParams.get('sequence')
    if (sequenceParam) items = items.filter((r) => r.sequence === sequenceParam)
    const studentParam = url.searchParams.get('student')
    if (studentParam) items = items.filter((r) => r.student === studentParam)
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter(
        (r) =>
          r.student_name.toLowerCase().includes(search) ||
          r.student_matricule.toLowerCase().includes(search) ||
          r.subject_name.toLowerCase().includes(search),
      )
    }

    items = applySort(items, orderingOrErr ?? 'student__last_name', {
      student__last_name: (r) => r.student_name.toLowerCase(),
      value: (r) => r.value,
      subject__name: (r) => r.subject_name.toLowerCase(),
    })

    const summaryAvg = computeProvisionalWeightedAverage(
      items.map((r) => ({ value: r.value, coefficient: r.coefficient })),
    )
    const passCount = items.filter((r) => r.value >= PROVISIONAL_PASS_THRESHOLD).length
    const failCount = items.length - passCount

    return HttpResponse.json({
      ...paginate(items, url),
      summary: {
        average: summaryAvg,
        average_is_provisional: true,
        pass_threshold: PROVISIONAL_PASS_THRESHOLD,
        pass_count: passCount,
        fail_count: failCount,
      },
    })
  }),

  http.get('/api/students/:studentId/grades/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'L')
    if ('error' in auth) return auth.error

    const student = mockDb.students.find(
      (s) => s.id === params.studentId && s.school === auth.schoolId,
    )
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const url = new URL(request.url)
    const academicYearId =
      url.searchParams.get('academic_year') ??
      mockDb.years.find((y) => y.school === auth.schoolId && y.is_active)?.id ??
      null
    const sequenceFilter = url.searchParams.get('sequence')
    const subjectFilter = url.searchParams.get('subject')

    const academicYear = academicYearId
      ? mockDb.years.find((y) => y.id === academicYearId && y.school === auth.schoolId) ?? null
      : null

    const yearSequences = academicYear
      ? mockDb.sequences
          .filter((s) => s.school === auth.schoolId && s.academic_year === academicYear.id)
          .sort((a, b) => a.number - b.number)
      : []
    const yearSeqIdSet = new Set(yearSequences.map((s) => s.id))

    const allYearGrades = mockDb.grades
      .filter((g) => g.school === auth.schoolId && g.student === student.id)
      .filter((g) => (academicYear ? yearSeqIdSet.has(g.sequence) : true))
      .map((g) => {
        const subject = mockDb.subjects.find((s) => s.id === g.subject)
        const sequence = mockDb.sequences.find((s) => s.id === g.sequence)
        if (!subject || !sequence) return null
        return {
          id: g.id,
          subject: subject.id,
          subject_name: subject.name,
          coefficient: subject.coefficient,
          sequence: sequence.id,
          sequence_number: sequence.number,
          value: g.value,
          updated_at: g.updated_at,
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    const filteredGrades = allYearGrades
      .filter((item) => (!sequenceFilter ? true : item.sequence === sequenceFilter))
      .filter((item) => (!subjectFilter ? true : item.subject === subjectFilter))
      .sort((a, b) =>
        a.sequence_number !== b.sequence_number
          ? a.sequence_number - b.sequence_number
          : a.subject_name.localeCompare(b.subject_name, 'fr'),
      )

    const average = computeProvisionalWeightedAverage(
      filteredGrades.map((g) => ({ value: g.value, coefficient: g.coefficient })),
    )

    const evolution = yearSequences
      .map((seq) => {
        const seqGrades = allYearGrades
          .filter((g) => g.sequence === seq.id)
          .filter((g) => (!subjectFilter ? true : g.subject === subjectFilter))
        const avg = computeProvisionalWeightedAverage(
          seqGrades.map((g) => ({ value: g.value, coefficient: g.coefficient })),
        )
        return {
          sequence_id: seq.id,
          sequence_number: seq.number,
          label: `Séq. ${seq.number}`,
          average: avg,
        }
      })
      .filter((pt) => pt.average !== null)

    return HttpResponse.json({
      student: student.id,
      academic_year: academicYear?.id ?? null,
      academic_year_label: academicYear?.label ?? null,
      average,
      average_is_provisional: true,
      pass_threshold: PROVISIONAL_PASS_THRESHOLD,
      pass_status: getProvisionalPassStatus(average),
      grades: filteredGrades,
      evolution,
    })
  }),

  http.get('/api/classrooms/:classroomId/grades-summary/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'L')
    if ('error' in auth) return auth.error

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.classroomId && c.school === auth.schoolId,
    )
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      if (!assignedIds.includes(classroom.id)) {
        return HttpResponse.json({ detail: 'Accès refusé à cette classe.' }, { status: 403 })
      }
    }

    const url = new URL(request.url)
    const seqParam = url.searchParams.get('sequence')
    const classSequences = mockDb.sequences
      .filter((s) => s.school === auth.schoolId && s.academic_year === classroom.academic_year)
      .sort((a, b) => a.number - b.number)

    const targetSeq = seqParam
      ? classSequences.find((s) => s.id === seqParam) ?? null
      : resolveCurrentSequenceForSchool(auth.schoolId) ?? classSequences[0] ?? null

    const classSubjects = mockDb.subjects.filter(
      (s) => s.school === auth.schoolId && s.classroom === classroom.id,
    )
    const subjectIds = new Set(classSubjects.map((s) => s.id))
    const subjectCoeff = new Map(classSubjects.map((s) => [s.id, s.coefficient]))

    const enrolledStudents = mockDb.enrollments
      .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
      .map((e) => mockDb.students.find((s) => s.id === e.student))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .sort((a, b) => {
        const ln = a.last_name.localeCompare(b.last_name, 'fr')
        return ln !== 0 ? ln : a.first_name.localeCompare(b.first_name, 'fr')
      })

    const rawRows = enrolledStudents.map((st) => {
      const stGrades = targetSeq
        ? mockDb.grades.filter(
            (g) =>
              g.school === auth.schoolId &&
              g.student === st.id &&
              g.sequence === targetSeq.id &&
              subjectIds.has(g.subject),
          )
        : []
      const avg = computeProvisionalWeightedAverage(
        stGrades.map((g) => ({ value: g.value, coefficient: subjectCoeff.get(g.subject) ?? 1 })),
      )
      return {
        student_id: st.id,
        matricule: st.matricule,
        first_name: st.first_name,
        last_name: st.last_name,
        average: avg,
        graded_subjects_count: stGrades.length,
        total_subjects_count: classSubjects.length,
      }
    })

    // Classement décroissant sur les élèves ayant au moins une note
    const rankedAverages = rawRows
      .filter((r) => r.average !== null)
      .slice()
      .sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
    const rankByStudentId = new Map<string, number>()
    rankedAverages.forEach((row, idx) => {
      if (idx > 0 && row.average === rankedAverages[idx - 1]!.average) {
        rankByStudentId.set(row.student_id, rankByStudentId.get(rankedAverages[idx - 1]!.student_id)!)
      } else {
        rankByStudentId.set(row.student_id, idx + 1)
      }
    })

    const students: ClassroomGradeStudentSummaryDto[] = rawRows.map((row) => ({
      ...row,
      rank: rankByStudentId.get(row.student_id) ?? null,
    }))

    const evolution = classSequences
      .map((seq) => {
        const studentAverages = enrolledStudents
          .map((st) => {
            const stGrades = mockDb.grades.filter(
              (g) =>
                g.school === auth.schoolId &&
                g.student === st.id &&
                g.sequence === seq.id &&
                subjectIds.has(g.subject),
            )
            return computeProvisionalWeightedAverage(
              stGrades.map((g) => ({ value: g.value, coefficient: subjectCoeff.get(g.subject) ?? 1 })),
            )
          })
          .filter((a): a is number => a !== null)
        return {
          sequence_id: seq.id,
          sequence_number: seq.number,
          label: `Séq. ${seq.number}`,
          average: computeProvisionalSubjectAverage(studentAverages),
        }
      })
      .filter((pt) => pt.average !== null)

    return HttpResponse.json({
      classroom: classroom.id,
      sequence: targetSeq?.id ?? null,
      average_is_provisional: true,
      students,
      evolution,
    })
  }),
]
