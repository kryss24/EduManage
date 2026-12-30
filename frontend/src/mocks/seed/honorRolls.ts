import type { HonorPeriodKey, HonorRollFrequency, RemovedPupilDto } from '../../api/types/honorRolls'
import { classStandings, openHonorRolls } from '../honorRolls'
import { SCHOOL_A_ID } from './constants'
import type { MockDatabaseState } from './types'

export interface MockHonorRollRecord {
  school: string
  classroom: string
  period: HonorPeriodKey
  min_average: number
  removals: Pick<RemovedPupilDto, 'student' | 'reason' | 'removed_at' | 'removed_by_name'>[]
}

export interface MockHonorRollState {
  honorRolls: MockHonorRollRecord[]
  honorRollSettings: Map<string, { frequency: HonorRollFrequency; min_average: number }>
  /** Moyenne minimale propre à une classe */
  classHonorMinimums: Map<string, number>
}

/** Listes des trimestres publiés, avec 13 pour le CP1 et un élève retiré au trimestre 1. */
export function seedHonorRolls(db: MockDatabaseState) {
  const classrooms = db.classrooms.filter((c) => c.school === SCHOOL_A_ID)
  const cp1 = classrooms.find((c) => c.name === 'CP1')!.id
  db.classHonorMinimums.set(cp1, 13)
  for (const classroom of classrooms) openHonorRolls(db, SCHOOL_A_ID, classroom.id)
  const roll = db.honorRolls.find((item) => item.classroom === cp1 && item.period === 'T1')
  const third = roll && classStandings(db, cp1, 'T1')[2]
  if (!third || third.average < roll.min_average) return
  roll.removals.push({
    student: third.student,
    reason: 'Conduite',
    removed_at: '2025-12-12T10:00:00Z',
    removed_by_name: 'Direction Palmiers',
  })
}
