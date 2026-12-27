import { HttpResponse } from 'msw'
import type { ParentChildDto } from '../../../api/types/parent'
import {
  computeProvisionalWeightedAverage,
  computeProvisionalSubjectAverage,
  getProvisionalAppreciation,
} from '../../../utils/gradeCalculations'
import { authenticateBearer, mockDb, parentSchoolIds } from '../../db'
import { bandsFor, getMockSchoolSettings } from '../../schoolSettings'
import type { MockUserRecord } from '../../seed'
import { getGuardianChildStudentIds } from '../payments'

export function requireParentUser(
  request: Request,
): { user: MockUserRecord; schoolIds: string[] } | { error: Response } {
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
  return { user, schoolIds: parentSchoolIds(user) }
}

export const schoolName = (id: string) => mockDb.schools.find((s) => s.id === id)?.name ?? ''

/** Enfants de toutes les écoles du parent. */
export function buildParentChildrenList(user: MockUserRecord): ParentChildDto[] {
  return parentSchoolIds(user).flatMap((schoolId) => childrenInSchool(user, schoolId))
}

function childrenInSchool(user: MockUserRecord, schoolId: string): ParentChildDto[] {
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
        ) ?? mockDb.enrollments.find((e) => e.school === schoolId && e.student === st.id)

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
        school: schoolId,
        school_name: schoolName(schoolId),
        student_id: st.id,
        matricule: st.matricule,
        first_name: st.first_name,
        last_name: st.last_name,
        classroom: classroom?.id ?? '',
        classroom_name: classroom?.name ?? 'Non inscrit',
        academic_year: year?.id ?? '',
        academic_year_label: year?.label ?? '',
        fr_teacher_name: frTeacher ? `${frTeacher.first_name} ${frTeacher.last_name}`.trim() : null,
        en_teacher_name: enTeacher ? `${enTeacher.first_name} ${enTeacher.last_name}`.trim() : null,
      }
    })
}

export function computePublishedSequenceStats(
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
  const bands = bandsFor(schoolId, classroomId, sequenceId)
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
      appreciation: getProvisionalAppreciation(stGrade?.value ?? null, bands),
    }
  })

  return {
    overall_average: targetAvg,
    rank: settings.parents_see_rank ? targetRank : null,
    class_size: enrolledIds.length,
    appreciation: getProvisionalAppreciation(targetAvg, bands),
    subjects,
  }
}
