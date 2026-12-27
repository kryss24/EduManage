import type { LicenceDto } from '../../api/types/licences'

const AT = '2026-12-27T08:00:00Z'
const id = (n: number) => `43000000-0000-4000-8000-00000000000${n}`

/** Repris des trois formules du backend : espace parent et logo à partir de Standard. */
export const seedLicences = (): LicenceDto[] => [
  {
    id: id(1),
    name: 'Starter',
    modules: [
      'students',
      'teachers',
      'grades',
      'offline_grades',
      'report_cards',
      'payments',
      'salaries',
      'financial_reports',
    ],
    includes: [],
    updated_at: AT,
  },
  {
    id: id(2),
    name: 'Standard',
    modules: ['parent_space', 'notices', 'support_requests', 'school_logo'],
    includes: [id(1)],
    updated_at: AT,
  },
  { id: id(3), name: 'Premium', modules: [], includes: [id(2)], updated_at: AT },
]
