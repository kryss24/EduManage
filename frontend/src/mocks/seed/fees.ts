import type { ClassroomDto } from '../../api/generated/schema'
import { deterministicUuid, SCHOOL_A_ID, SCHOOL_B_ID } from './constants'
import type { MockFeeConfigRecord } from './types'

interface SeedFeesParams {
  schoolAClassrooms: ClassroomDto[]
  now: '2025-08-15T09:00:00Z'
  schoolBClassrooms: ClassroomDto[]
}

/** Barèmes de scolarité. */
export function seedFees({ schoolAClassrooms, now, schoolBClassrooms }: SeedFeesParams) {
  // ---- Configurations de pension (F3) ----
  const feeConfigs: MockFeeConfigRecord[] = []
  let feeConfigSeq = 1
  let feeInstSeq = 1

  const presetFeeClassesA = ['CP1', 'CP2', 'CE1', 'CE2']
  presetFeeClassesA.forEach((clsName, idx) => {
    const classroom = schoolAClassrooms.find((c) => c.name === clsName)
    if (!classroom) return
    const total = idx < 2 ? 145000 : 160000
    const first = 50000
    const second = idx < 2 ? 55000 : 60000
    const third = total - first - second
    feeConfigs.push({
      id: deterministicUuid('f0000000', feeConfigSeq++),
      school: SCHOOL_A_ID,
      academic_year: classroom.academic_year,
      classroom: classroom.id,
      total_amount: total,
      installments: [
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 1,
          label: 'Inscription',
          amount: first,
          due_date: '2025-09-15',
        },
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 2,
          label: 'Tranche 1',
          amount: second,
          due_date: '2025-11-15',
        },
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 3,
          label: 'Tranche 2',
          amount: third,
          due_date: '2026-02-15',
        },
      ],
      created_at: now,
      updated_at: now,
    })
  })

  const cp1SchoolB = schoolBClassrooms.find((c) => c.name === 'CP1')
  if (cp1SchoolB) {
    feeConfigs.push({
      id: deterministicUuid('f0000000', feeConfigSeq++),
      school: SCHOOL_B_ID,
      academic_year: cp1SchoolB.academic_year,
      classroom: cp1SchoolB.id,
      total_amount: 175000,
      installments: [
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 1,
          label: 'Inscription',
          amount: 75000,
          due_date: '2025-09-15',
        },
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 2,
          label: 'Tranche 1',
          amount: 100000,
          due_date: '2025-12-10',
        },
      ],
      created_at: now,
      updated_at: now,
    })
  }

  return { cp1SchoolB, feeConfigs, presetFeeClassesA }
}
