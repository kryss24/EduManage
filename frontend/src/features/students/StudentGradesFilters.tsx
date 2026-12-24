import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { SequenceDto } from '../../api/generated/schema'
import type { PaginatedResponse } from '../../api/pagination'
import type { SubjectDto } from '../../api/types/teachersSubjects'

interface StudentGradesFiltersProps {
  gradeSubjectId: string
  setGradeSubjectId: Dispatch<SetStateAction<string>>
  studentSubjectsQuery: UseQueryResult<PaginatedResponse<SubjectDto>, Error>
  gradeSequenceId: string
  setGradeSequenceId: Dispatch<SetStateAction<string>>
  sequences: SequenceDto[]
}

export function StudentGradesFilters({
  gradeSubjectId,
  setGradeSubjectId,
  studentSubjectsQuery,
  gradeSequenceId,
  setGradeSequenceId,
  sequences,
}: StudentGradesFiltersProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label
          htmlFor="student-grade-subject"
          className="block text-xs font-medium text-[var(--color-text-muted)] mb-1"
        >
          Matière
        </label>
        <select
          id="student-grade-subject"
          value={gradeSubjectId}
          onChange={(e) => setGradeSubjectId(e.target.value)}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Toutes les matières</option>
          {(studentSubjectsQuery.data?.results ?? []).map((subj) => (
            <option key={subj.id} value={subj.id}>
              {subj.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor="student-grade-sequence"
          className="block text-xs font-medium text-[var(--color-text-muted)] mb-1"
        >
          Séquence
        </label>
        <select
          id="student-grade-sequence"
          value={gradeSequenceId}
          onChange={(e) => setGradeSequenceId(e.target.value)}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Toutes les séquences</option>
          {sequences.map((seq) => (
            <option key={seq.id} value={seq.id}>
              Séquence {seq.number}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
