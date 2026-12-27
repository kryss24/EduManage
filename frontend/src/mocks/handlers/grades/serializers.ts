import type { GradeWorkflowDetailDto, GradeWorkflowItemDto } from '../../../api/types/grades'
import {
  classifyEntryStatus,
  computeProvisionalSubjectAverage,
  computeProvisionalWeightedAverage,
  getProvisionalAppreciation,
} from '../../../utils/gradeCalculations'
import { mockDb } from '../../db'
import { bandsFor, getMockSchoolSettings } from '../../schoolSettings'
import type { MockSubjectRecord } from '../../seed'
import { resolveWorkflowRecord, getEffectiveWorkflowStatus } from './helpers'

/** L'enseignant est-il aussi le parent d'un élève de la classe ? */
function hasOwnChildIn(teacherUser: string | null | undefined, students: { id: string }[]) {
  if (!teacherUser) return false
  const guardians = mockDb.guardians.filter((g) => g.user === teacherUser).map((g) => g.id)
  return mockDb.studentGuardians.some(
    (sg) => guardians.includes(sg.guardian) && students.some((s) => s.id === sg.student),
  )
}

export function buildWorkflowDetail(
  schoolId: string,
  classroomId: string,
  sequenceId: string,
  viewerId?: string,
): GradeWorkflowDetailDto | null {
  const classroom = mockDb.classrooms.find((c) => c.id === classroomId && c.school === schoolId)
  const sequence = mockDb.sequences.find((s) => s.id === sequenceId && s.school === schoolId)
  if (!classroom || !sequence || classroom.academic_year !== sequence.academic_year) {
    return null
  }
  const year = mockDb.years.find((y) => y.id === classroom.academic_year && y.school === schoolId)
  if (!year) return null

  const classSubjects = mockDb.subjects.filter(
    (s) => s.school === schoolId && s.classroom === classroom.id,
  )
  const enrolledStudents = mockDb.enrollments
    .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
    .map((e) => mockDb.students.find((st) => st.id === e.student))
    .filter((st): st is NonNullable<typeof st> => Boolean(st))
    .sort((a, b) => {
      const ln = a.last_name.localeCompare(b.last_name, 'fr')
      return ln !== 0 ? ln : a.first_name.localeCompare(b.first_name, 'fr')
    })

  const subjectsSummary = classSubjects.map((subj) => {
    const teacher = mockDb.teachers.find((t) => t.id === subj.teacher)
    const subjGrades = mockDb.grades.filter(
      (g) => g.school === schoolId && g.subject === subj.id && g.sequence === sequence.id,
    )
    const gradedCount = subjGrades.length
    return {
      subject: subj.id,
      subject_name: subj.name,
      coefficient: subj.coefficient,
      teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
      graded_count: gradedCount,
      total_students: enrolledStudents.length,
      entry_status: classifyEntryStatus(gradedCount, enrolledStudents.length),
      class_average: computeProvisionalSubjectAverage(subjGrades.map((g) => g.value)),
      own_grades: Boolean(viewerId && teacher?.user === viewerId),
      own_child: hasOwnChildIn(teacher?.user, enrolledStudents),
    }
  })

  const subjectIds = new Set(classSubjects.map((s) => s.id))
  const subjectCoeff = new Map(classSubjects.map((s) => [s.id, s.coefficient]))
  const appreciation_bands = bandsFor(schoolId, classroom.id, sequence.id)
  const rawStudents = enrolledStudents.map((st) => {
    const stGrades = mockDb.grades.filter(
      (g) =>
        g.school === schoolId &&
        g.student === st.id &&
        g.sequence === sequence.id &&
        subjectIds.has(g.subject),
    )
    const avg = computeProvisionalWeightedAverage(
      stGrades.map((g) => ({ value: g.value, coefficient: subjectCoeff.get(g.subject) ?? 1 })),
    )
    return {
      student_id: st.id,
      matricule: st.matricule,
      first_name: st.first_name,
      last_name: st.last_name,
      average: avg,
      appreciation: getProvisionalAppreciation(avg, appreciation_bands),
      graded_subjects_count: stGrades.length,
      total_subjects_count: classSubjects.length,
    }
  })

  const ranked = rawStudents
    .filter((r) => r.average !== null)
    .slice()
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
  const rankById = new Map<string, number>()
  ranked.forEach((row, idx) => {
    if (idx > 0 && row.average === ranked[idx - 1]!.average) {
      rankById.set(row.student_id, rankById.get(ranked[idx - 1]!.student_id)!)
    } else {
      rankById.set(row.student_id, idx + 1)
    }
  })

  const students = rawStudents.map((row) => ({
    ...row,
    rank: rankById.get(row.student_id) ?? null,
  }))

  const wf = resolveWorkflowRecord(schoolId, classroom.id, sequence.id)
  const completedSubjects = subjectsSummary.filter((s) => s.entry_status === 'COMPLETE').length
  const totalExpected = classSubjects.length * enrolledStudents.length
  const enteredGrades = subjectsSummary.reduce((sum, s) => sum + s.graded_count, 0)

  const summary: GradeWorkflowItemDto = {
    classroom: classroom.id,
    classroom_name: classroom.name,
    level_name: classroom.level_name,
    sequence: sequence.id,
    sequence_number: sequence.number,
    trimester: sequence.trimester,
    academic_year: year.id,
    academic_year_label: year.label,
    is_year_archived: year.is_archived,
    workflow_status: wf?.status ?? getEffectiveWorkflowStatus(schoolId, classroom.id, sequence.id),
    total_subjects: classSubjects.length,
    completed_subjects: completedSubjects,
    entered_grades: enteredGrades,
    total_expected_grades: totalExpected,
    missing_grades: Math.max(0, totalExpected - enteredGrades),
    last_return_comment: wf?.last_return_comment ?? null,
    submitted_by_name: wf?.submitted_by_name ?? null,
    submitted_at: wf?.submitted_at ?? null,
    validated_by_name: wf?.validated_by_name ?? null,
    validated_at: wf?.validated_at ?? null,
    published_by_name: wf?.published_by_name ?? null,
    published_at: wf?.published_at ?? null,
    own_grades: subjectsSummary.some((s) => s.own_grades),
    own_child: subjectsSummary.some((s) => s.own_child),
  }

  return {
    summary,
    subjects: subjectsSummary,
    students,
    history: wf?.history.slice().reverse() ?? [],
  }
}

export function buildGridResponse(
  subject: MockSubjectRecord,
  sequenceId: string,
  schoolId: string,
  canEdit: boolean,
) {
  const classroom = mockDb.classrooms.find(
    (c) => c.id === subject.classroom && c.school === schoolId,
  )!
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
  const workflowStatus = getEffectiveWorkflowStatus(schoolId, classroom.id, sequence.id, subject.id)
  const isLocked =
    workflowStatus !== 'OPEN' || mockDb.lockedSubjectSequences.has(`${subject.id}:${sequence.id}`)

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
        ? 'Séquence soumise, validée ou publiée.'
        : null,
    workflow_status: workflowStatus,
    graded_count: gradedCount,
    total_students: totalStudents,
    entry_status: classifyEntryStatus(gradedCount, totalStudents),
    class_average: computeProvisionalSubjectAverage(gradedValues),
    average_is_provisional: true,
    grade_step: getMockSchoolSettings(schoolId).grade_step,
    rows,
  }
}
