import type { ClassroomDto } from '../../api/generated/schema'
import {
  SCHOOL_A_ID,
  deterministicUuid,
  FRENCH_SUBJECTS,
  ENGLISH_SUBJECTS,
  SCHOOL_B_ID,
} from './constants'
import type {
  MockTeacherRecord,
  MockClassroomTeacherRecord,
  MockSubjectRecord,
  MockUserRecord,
} from './types'

interface SeedTeachersParams {
  classrooms: ClassroomDto[]
  users: MockUserRecord[]
  teacherNameA: { first: string; last: string }
  pickName: (male: boolean) => { first: string; last: string }
  now: '2025-08-15T09:00:00Z'
}

/** Enseignants, affectations et matières. */
export function seedTeachers({
  classrooms,
  users,
  teacherNameA,
  pickName,
  now,
}: SeedTeachersParams) {
  // ---- Enseignants & Affectations ----
  const teachers: MockTeacherRecord[] = []
  const classroomTeachers: MockClassroomTeacherRecord[] = []
  const subjects: MockSubjectRecord[] = []
  const subjectsWithGrades = new Set<string>()
  let teacherCounter = 1
  let ctCounter = 1
  let subjectCounter = 1

  const newTeacher = (
    fields: Omit<MockTeacherRecord, 'id' | 'is_active' | 'created_at' | 'updated_at'>,
  ): MockTeacherRecord => ({
    id: deterministicUuid('99999999', teacherCounter++),
    is_active: true,
    created_at: now,
    updated_at: now,
    ...fields,
  })

  const schoolAClassrooms = classrooms.filter((c) => c.school === SCHOOL_A_ID && c.name !== 'CM2 B')
  const pairsA: ReadonlyArray<{ classes: string[]; frUserId: string | null; slug: string }> = [
    { classes: ['CP1', 'CP2'], frUserId: users[2]!.id, slug: 'cp1' },
    { classes: ['CE1', 'CE2'], frUserId: null, slug: 'ce1' },
    { classes: ['CM1', 'CM2'], frUserId: null, slug: 'cm1' },
  ]

  pairsA.forEach((pair, pairIdx) => {
    const frName = pairIdx === 0 ? teacherNameA : pickName(false)
    const enName = pickName(true)

    const frTeacher: MockTeacherRecord = newTeacher({
      school: SCHOOL_A_ID,
      user: pair.frUserId,
      first_name: frName.first,
      last_name: frName.last,
      email:
        pairIdx === 0
          ? 'enseignant.cp1.fr@ecole-demo-a.test'
          : `enseignant.${pair.slug}.fr@ecole-demo-a.test`,
      phone: `+237 6700001${pairIdx}1`,
      language_section: 'FR',
      monthly_salary: 145000 + pairIdx * 5000,
    })
    const enTeacher: MockTeacherRecord = newTeacher({
      school: SCHOOL_A_ID,
      user: null,
      first_name: enName.first,
      last_name: enName.last,
      email: `enseignant.${pair.slug}.en@ecole-demo-a.test`,
      phone: `+237 6700001${pairIdx}2`,
      language_section: 'EN',
      ...(pair.slug === 'cm1'
        ? { monthly_salary: null, contract_type: 'HOURLY' as const, hourly_rate: 2500 }
        : { monthly_salary: 145000 + pairIdx * 5000 }),
    })
    teachers.push(frTeacher, enTeacher)

    for (const className of pair.classes) {
      const classroom = schoolAClassrooms.find((c) => c.name === className)
      if (!classroom) continue
      classroomTeachers.push(
        {
          id: deterministicUuid('aaaaaaaa', ctCounter++),
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: frTeacher.id,
          section: 'FR',
        },
        {
          id: deterministicUuid('aaaaaaaa', ctCounter++),
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: enTeacher.id,
          section: 'EN',
        },
      )

      for (const [subjName, coefficient] of FRENCH_SUBJECTS) {
        const subjectId = deterministicUuid('bbbbbbbb', subjectCounter++)
        subjects.push({
          id: subjectId,
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: frTeacher.id,
          name: subjName,
          coefficient,
          created_at: now,
          updated_at: now,
        })
        if (classroom.name === 'CP1' && subjName === 'Mathématiques') {
          subjectsWithGrades.add(subjectId)
        }
      }
      for (const [subjName, coefficient] of ENGLISH_SUBJECTS) {
        subjects.push({
          id: deterministicUuid('bbbbbbbb', subjectCounter++),
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: enTeacher.id,
          name: subjName,
          coefficient,
          created_at: now,
          updated_at: now,
        })
      }
    }
  })

  // Enseignants disponibles (non encore affectés) pour École A (utile pour CM2 B et tests)
  teachers.push(
    newTeacher({
      school: SCHOOL_A_ID,
      user: null,
      first_name: 'Solange',
      last_name: 'Atangana',
      email: 'solange.atangana@ecole-demo-a.test',
      phone: '+237 670000191',
      language_section: 'FR',
      monthly_salary: 140000,
    }),
    newTeacher({
      school: SCHOOL_A_ID,
      user: null,
      first_name: 'Daniel',
      last_name: 'Tchatchoua',
      email: 'daniel.tchatchoua@ecole-demo-a.test',
      phone: '+237 670000192',
      language_section: 'EN',
      monthly_salary: 140000,
    }),
  )

  // Enseignants pour École Horizon (School B)
  const schoolBClassrooms = classrooms.filter((c) => c.school === SCHOOL_B_ID)
  const frTeacherB: MockTeacherRecord = newTeacher({
    school: SCHOOL_B_ID,
    user: null,
    first_name: 'Hélène',
    last_name: 'Bikim',
    email: 'enseignant.fr@ecole-demo-b.test',
    phone: '+237 670000201',
    language_section: 'FR',
    monthly_salary: 155000,
  })
  const enTeacherB: MockTeacherRecord = newTeacher({
    school: SCHOOL_B_ID,
    user: null,
    first_name: 'Francis',
    last_name: 'Ndi',
    email: 'enseignant.en@ecole-demo-b.test',
    phone: '+237 670000202',
    language_section: 'EN',
    monthly_salary: 155000,
  })
  teachers.push(frTeacherB, enTeacherB)

  for (const classroom of schoolBClassrooms) {
    classroomTeachers.push(
      {
        id: deterministicUuid('aaaaaaaa', ctCounter++),
        school: SCHOOL_B_ID,
        classroom: classroom.id,
        teacher: frTeacherB.id,
        section: 'FR',
      },
      {
        id: deterministicUuid('aaaaaaaa', ctCounter++),
        school: SCHOOL_B_ID,
        classroom: classroom.id,
        teacher: enTeacherB.id,
        section: 'EN',
      },
    )
    for (const [subjName, coefficient] of FRENCH_SUBJECTS.slice(0, 2)) {
      subjects.push({
        id: deterministicUuid('bbbbbbbb', subjectCounter++),
        school: SCHOOL_B_ID,
        classroom: classroom.id,
        teacher: frTeacherB.id,
        name: subjName,
        coefficient,
        created_at: now,
        updated_at: now,
      })
    }
  }

  return {
    schoolAClassrooms,
    schoolBClassrooms,
    subjects,
    subjectsWithGrades,
    teachers,
    classroomTeachers,
  }
}
