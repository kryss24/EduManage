import type { GradeGridDto, GradeGridRowDto } from '../../api/types/grades'
import type { OfflineGrid } from './db'

/** Grille affichable sans réseau, à partir de ce qui est gardé sur l'appareil. */
export function toGridDto(grid: OfflineGrid): GradeGridDto {
  const graded = grid.rows.filter((row) => row.value !== null).length
  return {
    subject: {
      id: grid.subject.id,
      name: grid.subject.name,
      coefficient: grid.subject.coefficient,
      classroom: '',
      classroom_name: grid.classroom_name,
      teacher: '',
      teacher_name: '',
      teacher_section: 'FR',
    },
    sequence: {
      id: grid.sequence.id,
      number: grid.sequence.number,
      trimester: Math.ceil(grid.sequence.number / 2),
      academic_year: '',
      academic_year_label: '',
    },
    is_year_archived: false,
    can_edit: true,
    workflow_status: 'OPEN',
    graded_count: graded,
    total_students: grid.rows.length,
    entry_status: 'PARTIAL',
    class_average: null,
    average_is_provisional: true,
    grade_step: grid.grade_step,
    rows: grid.rows.map((row) => ({
      student: row.student,
      matricule: row.matricule,
      last_name: row.name,
      first_name: '',
      value: row.value,
      updated_at: row.updated_at,
    })),
  }
}

/** Les notes en attente remplacent celles du serveur à l'écran. */
export function withPendingEdits(rows: GradeGridRowDto[], grid?: OfflineGrid): GradeGridRowDto[] {
  if (!grid) return rows
  return rows.map((row) => {
    const pending =
      grid.edits[row.student]?.value ??
      grid.conflicts.find((c) => c.student === row.student)?.local_value
    const isErased = grid.edits[row.student]?.value === null
    if (isErased) return { ...row, value: null }
    return pending === undefined ? row : { ...row, value: pending }
  })
}
