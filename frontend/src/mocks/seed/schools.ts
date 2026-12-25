import type { AcademicYearDto } from '../../api/generated/schema'
import type { SchoolDto } from '../../api/types/schoolsUsers'
import { SCHOOL_A_ID, SCHOOL_B_ID, deterministicUuid } from './constants'

interface SeedSchoolsParams {
  now: '2025-08-15T09:00:00Z'
}

/** Écoles et années scolaires. */
export function seedSchools({ now }: SeedSchoolsParams) {
  const schools: SchoolDto[] = [
    {
      id: SCHOOL_A_ID,
      name: '[DEMO] École Les Palmiers',
      city: 'Douala',
      plan: 'STANDARD',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: SCHOOL_B_ID,
      name: '[DEMO] École Horizon',
      city: 'Yaoundé',
      plan: 'PREMIUM',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ]

  const yearAId = deterministicUuid('22222222', 1)
  const yearAArchivedId = deterministicUuid('22222222', 2)
  const yearBId = deterministicUuid('22222222', 3)

  const years: AcademicYearDto[] = [
    {
      id: yearAId,
      school: SCHOOL_A_ID,
      label: '2025-2026',
      start_date: '2025-09-01',
      end_date: '2026-06-30',
      is_active: true,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: yearAArchivedId,
      school: SCHOOL_A_ID,
      label: '2024-2025',
      start_date: '2024-09-02',
      end_date: '2025-06-28',
      is_active: false,
      is_archived: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: yearBId,
      school: SCHOOL_B_ID,
      label: '2025-2026',
      start_date: '2025-09-01',
      end_date: '2026-06-30',
      is_active: true,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
  ]

  return { yearAId, yearBId, schools, years }
}
