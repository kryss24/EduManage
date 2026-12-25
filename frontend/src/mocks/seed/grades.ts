import type { SequenceDto, ClassroomDto } from '../../api/generated/schema'
import { SCHOOL_A_ID, GRADE_TRENDS, deterministicUuid, SCHOOL_B_ID } from './constants'
import type {
  MockGradeRecord,
  MockEnrollmentRecord,
  MockSubjectRecord,
  MockUserRecord,
} from './types'

interface SeedGradesParams {
  sequences: SequenceDto[]
  yearAId: string
  schoolAClassrooms: ClassroomDto[]
  enrollments: MockEnrollmentRecord[]
  subjects: MockSubjectRecord[]
  rng: () => number
  users: MockUserRecord[]
  subjectsWithGrades: Set<string>
  cp1SchoolB: ClassroomDto | undefined
}

/** Notes des séquences. */
export function seedGrades({
  sequences,
  yearAId,
  schoolAClassrooms,
  enrollments,
  subjects,
  rng,
  users,
  subjectsWithGrades,
  cp1SchoolB,
}: SeedGradesParams) {
  // ---- Notes initiales (F3) ----
  const grades: MockGradeRecord[] = []
  let gradeSeq = 1
  const roundQuarter = (v: number) => Math.max(0, Math.min(20, Math.round(v * 4) / 4))

  const seqsA = sequences
    .filter((s) => s.school === SCHOOL_A_ID && s.academic_year === yearAId)
    .sort((a, b) => a.number - b.number)
  // Séquences 1 à 5 entièrement saisies, séquence 6 en cours
  const completedSeqsA = seqsA.filter((s) => s.number <= 5)
  const seqA6 = seqsA.find((s) => s.number === 6)

  // Niveau propre à chaque élève et à chaque classe, pour des résultats variés
  const STUDENT_LEVELS = [0, 0, -2.5, 1.5, -4.5, 2.5, -1, 3.5, -3, 0.75, 1, -3.5, 2, 4.5, -1.5]
  const CLASS_LEVELS: Record<string, number> = {
    CP2: 0.5,
    CE1: -1,
    CE2: 0.75,
    CM1: -0.5,
    CM2: 1.25,
  }

  for (const classroom of schoolAClassrooms) {
    const classEnrollments = enrollments.filter(
      (e) => e.classroom === classroom.id && e.academic_year === yearAId,
    )
    const classSubjects = subjects.filter((s) => s.classroom === classroom.id)
    classSubjects.forEach((subj, subjIdx) => {
      classEnrollments.forEach((enr, stuIdx) => {
        const level =
          STUDENT_LEVELS[stuIdx % STUDENT_LEVELS.length]! + (CLASS_LEVELS[classroom.name] ?? 0)
        const base = level + 10 + ((stuIdx * 3 + subjIdx * 2) % 9) * 0.75 + (rng() * 2 - 1)
        const trend = GRADE_TRENDS[stuIdx % GRADE_TRENDS.length]!
        for (const seq of completedSeqsA) {
          // Première séquence = niveau de départ, puis tendance propre à l'élève et écart par matière
          const drift =
            seq.number === 1
              ? 0
              : trend[seq.number - 1]! +
                (((subjIdx * 5 + stuIdx * 3 + seq.number * 7) % 5) - 2) * 0.25
          grades.push({
            id: deterministicUuid('e0000000', gradeSeq++),
            school: SCHOOL_A_ID,
            student: enr.student,
            subject: subj.id,
            sequence: seq.id,
            value: roundQuarter(base + drift),
            entered_by: users[2]!.id,
            updated_at: `${seq.end_date}T10:00:00Z`,
          })
        }
        subjectsWithGrades.add(subj.id)
        // Séquence 6 : saisie partielle uniquement sur CP1 / Mathématiques pour tester les statuts
        if (seqA6 && classroom.name === 'CP1' && subj.name === 'Mathématiques' && stuIdx < 8) {
          grades.push({
            id: deterministicUuid('e0000000', gradeSeq++),
            school: SCHOOL_A_ID,
            student: enr.student,
            subject: subj.id,
            sequence: seqA6.id,
            value: roundQuarter(base + 0.75),
            entered_by: users[2]!.id,
            updated_at: '2026-06-02T10:00:00Z',
          })
        }
      })
    })
  }

  const seqB1 = sequences.find((s) => s.school === SCHOOL_B_ID && s.number === 1)
  if (seqB1 && cp1SchoolB) {
    const classEnrollmentsB = enrollments.filter((e) => e.classroom === cp1SchoolB.id)
    const classSubjectsB = subjects.filter((s) => s.classroom === cp1SchoolB.id)
    classSubjectsB.forEach((subj, subjIdx) => {
      classEnrollmentsB.forEach((enr, stuIdx) => {
        grades.push({
          id: deterministicUuid('e0000000', gradeSeq++),
          school: SCHOOL_B_ID,
          student: enr.student,
          subject: subj.id,
          sequence: seqB1.id,
          value: roundQuarter(11 + ((stuIdx + subjIdx) % 7)),
          entered_by: users[5]!.id,
          updated_at: '2025-10-20T10:00:00Z',
        })
      })
    })
  }

  return { completedSeqsA, grades }
}
