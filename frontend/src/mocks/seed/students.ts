import type { ClassroomDto, LevelDto } from '../../api/generated/schema'
import type { StudentGender } from '../../api/types/students'
import { SCHOOL_A_ID, SCHOOL_B_ID, deterministicUuid } from './constants'
import type {
  MockStudentRecord,
  MockEnrollmentRecord,
  MockGuardianRecord,
  MockStudentGuardianRecord,
  MockUserRecord,
} from './types'

interface SeedStudentsParams {
  levels: LevelDto[]
  rng: () => number
  pickName: (male: boolean) => { first: string; last: string }
  now: '2025-08-15T09:00:00Z'
  parentNameA: { first: string; last: string }
  users: MockUserRecord[]
  schoolAClassrooms: ClassroomDto[]
  schoolBClassrooms: ClassroomDto[]
}

/** Élèves, inscriptions et tuteurs. */
export function seedStudents({
  levels,
  rng,
  pickName,
  now,
  parentNameA,
  users,
  schoolAClassrooms,
  schoolBClassrooms,
}: SeedStudentsParams) {
  // ---- Élèves, Inscriptions et Tuteurs ----
  const students: MockStudentRecord[] = []
  const enrollments: MockEnrollmentRecord[] = []
  const guardians: MockGuardianRecord[] = []
  const studentGuardians: MockStudentGuardianRecord[] = []
  const studentsWithDependencies = new Set<string>()
  const studentMatriculeCounterBySchool: Record<string, number> = {
    [SCHOOL_A_ID]: 0,
    [SCHOOL_B_ID]: 0,
  }

  let studentSeq = 1
  let enrollmentSeq = 1
  let guardianSeq = 1
  let sgSeq = 1

  const seedStudentsForSchool = (
    schoolId: string,
    schoolCode: 'A' | 'B',
    targetClassrooms: ClassroomDto[],
  ) => {
    let counter = 0
    const createdStudents: MockStudentRecord[] = []
    for (const classroom of targetClassrooms) {
      const levelOrder = levels.find((l) => l.id === classroom.level)?.order ?? 1
      for (let i = 0; i < 15; i += 1) {
        counter += 1
        const gender: StudentGender = rng() < 0.5 ? 'M' : 'F'
        const name = pickName(gender === 'M')
        const age = 5 + levelOrder
        const birthYear = 2025 - age
        const birthMonth = String(Math.floor(rng() * 12) + 1).padStart(2, '0')
        const birthDay = String(Math.floor(rng() * 28) + 1).padStart(2, '0')
        const student: MockStudentRecord = {
          id: deterministicUuid('88888888', studentSeq++),
          school: schoolId,
          matricule: `DEMO-${schoolCode}-${String(counter).padStart(4, '0')}`,
          first_name: name.first,
          last_name: name.last,
          birth_date: `${birthYear}-${birthMonth}-${birthDay}`,
          gender,
          photo_url: null,
          created_at: now,
          updated_at: now,
        }
        students.push(student)
        createdStudents.push(student)
        enrollments.push({
          id: deterministicUuid('77777777', enrollmentSeq++),
          school: schoolId,
          student: student.id,
          classroom: classroom.id,
          academic_year: classroom.academic_year,
        })
        if (i === 0 && classroom.name === 'CP1') {
          studentsWithDependencies.add(student.id)
        }
      }
    }
    studentMatriculeCounterBySchool[schoolId] = counter

    // Tuteurs liés (dont parent@ecole-demo-a.test pour les 2 premiers élèves de l'école A)
    let cursor = 0
    for (let gIdx = 0; gIdx < 12 && cursor < createdStudents.length; gIdx += 1) {
      const isPrimaryDemoParent = schoolId === SCHOOL_A_ID && gIdx === 0
      const gMale = isPrimaryDemoParent ? true : rng() < 0.5
      const gName = isPrimaryDemoParent ? parentNameA : pickName(gMale)
      const phoneOffset = (schoolCode === 'A' ? 67100000 : 69100000) + gIdx + 1
      const guardian: MockGuardianRecord = {
        id: deterministicUuid('66666666', guardianSeq++),
        school: schoolId,
        user: isPrimaryDemoParent ? users[4]!.id : null,
        first_name: gName.first,
        last_name: gName.last,
        phone: `+237 6${String(phoneOffset).slice(-8).padStart(8, '0')}`,
        email: isPrimaryDemoParent
          ? 'parent@ecole-demo-a.test'
          : `tuteur${gIdx + 1}@ecole-demo-${schoolCode.toLowerCase()}.test`,
      }
      guardians.push(guardian)

      const siblingsCount = isPrimaryDemoParent ? 2 : (gIdx % 3) + 1
      for (let k = 0; k < siblingsCount && cursor < createdStudents.length; k += 1) {
        const student = createdStudents[cursor++]!
        studentGuardians.push({
          id: deterministicUuid('cccccccc', sgSeq++),
          school: schoolId,
          student: student.id,
          guardian: guardian.id,
          relationship: gMale ? 'FATHER' : 'MOTHER',
        })
      }
    }

    // S'assure que chaque élève restant a au moins un tuteur par défaut
    const linkedStudentIds = new Set(
      studentGuardians.filter((sg) => sg.school === schoolId).map((sg) => sg.student),
    )
    const fallbackGuardian = guardians.find((g) => g.school === schoolId && !g.user)
    if (fallbackGuardian) {
      for (const student of createdStudents) {
        if (!linkedStudentIds.has(student.id)) {
          studentGuardians.push({
            id: deterministicUuid('cccccccc', sgSeq++),
            school: schoolId,
            student: student.id,
            guardian: fallbackGuardian.id,
            relationship: 'TUTOR',
          })
        }
      }
    }
  }

  seedStudentsForSchool(SCHOOL_A_ID, 'A', schoolAClassrooms)
  seedStudentsForSchool(SCHOOL_B_ID, 'B', schoolBClassrooms)

  return {
    enrollments,
    guardians,
    studentGuardians,
    students,
    studentsWithDependencies,
    studentMatriculeCounterBySchool,
  }
}
