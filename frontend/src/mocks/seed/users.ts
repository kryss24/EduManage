import type { ClassroomDto } from '../../api/generated/schema'
import { SCHOOL_A_ID, deterministicUuid, DEMO_PASSWORD, SCHOOL_B_ID } from './constants'
import type { MockUserRecord } from './types'

interface SeedUsersParams {
  pickName: (male: boolean) => { first: string; last: string }
  classrooms: ClassroomDto[]
  now: '2025-08-15T09:00:00Z'
}

/** Comptes de démonstration. */
export function seedUsers({ pickName, classrooms, now }: SeedUsersParams) {
  const teacherNameA = pickName(false)
  const parentNameA = pickName(true)
  const teacherClassroomIdsA = classrooms
    .filter((c) => c.school === SCHOOL_A_ID && (c.name === 'CP1' || c.name === 'CP2'))
    .map((c) => c.id)

  const users: MockUserRecord[] = [
    {
      id: deterministicUuid('10000000', 1),
      email: 'superadmin@edumanage.test',
      first_name: 'Super',
      last_name: 'Administrateur',
      role: 'SUPER_ADMIN',
      phone: '+237 670000001',
      password: DEMO_PASSWORD,
      schoolId: null,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 2),
      email: 'admin@ecole-demo-a.test',
      first_name: 'Paul',
      last_name: 'Mbarga',
      role: 'SCHOOL_ADMIN',
      phone: '+237 670000002',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 3),
      email: 'enseignant.cp1.fr@ecole-demo-a.test',
      first_name: teacherNameA.first,
      last_name: teacherNameA.last,
      role: 'TEACHER',
      phone: '+237 670000003',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: teacherClassroomIdsA,
    },
    {
      id: deterministicUuid('10000000', 4),
      email: 'caisse@ecole-demo-a.test',
      first_name: 'Nadine',
      last_name: 'Bisso',
      role: 'CASHIER',
      phone: '+237 670000004',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 5),
      email: 'parent@ecole-demo-a.test',
      first_name: parentNameA.first,
      last_name: parentNameA.last,
      role: 'PARENT',
      phone: '+237 670000005',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 6),
      email: 'admin@ecole-demo-b.test',
      first_name: 'Claire',
      last_name: 'Etoundi',
      role: 'SCHOOL_ADMIN',
      phone: '+237 670000006',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_B_ID,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: [],
    },
  ]

  return { users, teacherNameA, parentNameA }
}
