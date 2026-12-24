import type { SequenceDto, LevelDto, ClassroomDto } from '../../api/generated/schema'
import {
  SCHOOL_A_ID,
  SCHOOL_B_ID,
  SEQUENCE_DATES,
  deterministicUuid,
  LEVEL_NAMES,
} from './constants'

interface SeedStructureParams {
  yearAId: string
  yearBId: string
  now: '2025-08-15T09:00:00Z'
}

/** Séquences, niveaux et classes. */
export function seedStructure({ yearAId, yearBId, now }: SeedStructureParams) {
  const sequences: SequenceDto[] = []
  const sequencesWithGrades = new Set<string>()
  let seqCounter = 1

  for (const [schoolId, yId] of [
    [SCHOOL_A_ID, yearAId],
    [SCHOOL_B_ID, yearBId],
  ] as const) {
    SEQUENCE_DATES.forEach(([start_date, end_date], idx) => {
      const number = idx + 1
      const id = deterministicUuid('33333333', seqCounter++)
      sequences.push({
        id,
        school: schoolId,
        academic_year: yId,
        number,
        trimester: Math.floor((number + 1) / 2),
        start_date,
        end_date,
        created_at: now,
        updated_at: now,
      })
      if (number <= (schoolId === SCHOOL_A_ID ? 6 : 1)) {
        sequencesWithGrades.add(id)
      }
    })
  }

  const levels: LevelDto[] = []
  const levelBySchoolAndName = new Map<string, LevelDto>()
  let levelCounter = 1

  for (const schoolId of [SCHOOL_A_ID, SCHOOL_B_ID]) {
    LEVEL_NAMES.forEach((name, idx) => {
      const level: LevelDto = {
        id: deterministicUuid('44444444', levelCounter++),
        school: schoolId,
        name,
        order: idx + 1,
        created_at: now,
        updated_at: now,
      }
      levels.push(level)
      levelBySchoolAndName.set(`${schoolId}:${name}`, level)
    })
  }

  const classrooms: ClassroomDto[] = []
  const classroomsWithDependencies = new Set<string>()
  let classCounter = 1

  // École Les Palmiers : CP1..CM2 (15 élèves chacun) + CM2 B (vide, pour création/affectation en démo)
  LEVEL_NAMES.forEach((name) => {
    const level = levelBySchoolAndName.get(`${SCHOOL_A_ID}:${name}`)!
    const id = deterministicUuid('55555555', classCounter++)
    classrooms.push({
      id,
      school: SCHOOL_A_ID,
      academic_year: yearAId,
      academic_year_label: '2025-2026',
      level: level.id,
      level_name: level.name,
      name,
      students_count: 15,
      capacity: 40,
      subjects_count: 0,
      created_at: now,
      updated_at: now,
    })
    classroomsWithDependencies.add(id)
  })

  const cm2LevelA = levelBySchoolAndName.get(`${SCHOOL_A_ID}:CM2`)!
  classrooms.push({
    id: deterministicUuid('55555555', classCounter++),
    school: SCHOOL_A_ID,
    academic_year: yearAId,
    academic_year_label: '2025-2026',
    level: cm2LevelA.id,
    level_name: cm2LevelA.name,
    name: 'CM2 B',
    students_count: 0,
    capacity: 40,
    subjects_count: 0,
    created_at: now,
    updated_at: now,
  })

  // École Horizon : CP1..CM2 (15 élèves chacun)
  LEVEL_NAMES.forEach((name) => {
    const level = levelBySchoolAndName.get(`${SCHOOL_B_ID}:${name}`)!
    const id = deterministicUuid('55555555', classCounter++)
    classrooms.push({
      id,
      school: SCHOOL_B_ID,
      academic_year: yearBId,
      academic_year_label: '2025-2026',
      level: level.id,
      level_name: level.name,
      name,
      students_count: 15,
      capacity: 40,
      subjects_count: 0,
      created_at: now,
      updated_at: now,
    })
    classroomsWithDependencies.add(id)
  })

  return { classrooms, levels, sequences, sequencesWithGrades, classroomsWithDependencies }
}
