import { deterministicUuid } from './constants'
import type { MockDatabaseState } from './types'

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

export const STUCK_SCHOOL_ID = deterministicUuid('11111111', 900_010)
export const FRESH_SCHOOL_ID = deterministicUuid('11111111', 900_011)

/** Une école qui s'est arrêtée au début, une autre qui vient d'arriver : à suivre par EduManage. */
export function seedNewSchools(db: MockDatabaseState) {
  const add = (id: string, name: string, city: string, days: number) =>
    db.schools.push({
      id,
      name: `[DEMO] ${name}`,
      city,
      plan: 'STARTER',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
      created_at: daysAgo(days),
      updated_at: daysAgo(days),
    })
  add(STUCK_SCHOOL_ID, 'École Le Baobab', 'Bafoussam', 34)
  add(FRESH_SCHOOL_ID, 'École La Colombe', 'Kribi', 2)
}
