import type { ClassroomDto, AcademicYearDto, SequenceDto } from '../../api/generated/schema'
import type { SubjectGradeStatusDto } from '../../api/types/grades'
import { Input } from '../../components/ui'
import type { GradesFilters } from './useGradesFilters'

interface GradesFiltersProps {
  filters: GradesFilters
  isTeacher: boolean
  classrooms: ClassroomDto[]
  activeYear: AcademicYearDto | null
  effectiveSequenceId: string
  sequences: SequenceDto[]
  currentSequence: SequenceDto | null
  activeTab: 'entry' | 'records' | 'validation'
  subjectStatuses: SubjectGradeStatusDto[]
}

export function GradesFilters({
  filters,
  isTeacher,
  classrooms,
  activeYear,
  effectiveSequenceId,
  sequences,
  currentSequence,
  activeTab,
  subjectStatuses,
}: GradesFiltersProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1fr_1fr] gap-3 items-end border-b border-[var(--color-ruling)] pb-5">
      <div>
        <label
          htmlFor="grades-filter-classroom"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Classe
        </label>
        <select
          id="grades-filter-classroom"
          value={filters.classroomId}
          onChange={(e) => {
            filters.setClassroomId(e.target.value)
            filters.setSubjectId('')
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">{isTeacher ? 'Toutes mes classes' : 'Toutes les classes'}</option>
          {classrooms.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="grades-filter-sequence"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Séquence {activeYear ? `(${activeYear.label})` : ''}
        </label>
        <select
          id="grades-filter-sequence"
          value={effectiveSequenceId}
          onChange={(e) => {
            filters.setSequenceId(e.target.value)
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          {sequences.map((seq) => (
            <option key={seq.id} value={seq.id}>
              Séquence {seq.number} (Trim. {seq.trimester})
              {currentSequence?.id === seq.id ? ' — en cours' : ''}
            </option>
          ))}
        </select>
      </div>

      {activeTab === 'records' && (
        <>
          <div>
            <label
              htmlFor="grades-filter-subject"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Matière
            </label>
            <select
              id="grades-filter-subject"
              value={filters.subjectId}
              onChange={(e) => {
                filters.setSubjectId(e.target.value)
                filters.setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les matières</option>
              {subjectStatuses.map((s) => (
                <option key={s.subject} value={s.subject}>
                  {s.subject_name} ({s.classroom_name})
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Rechercher élève / matière"
            placeholder="Nom, matricule..."
            value={filters.search}
            onChange={(e) => {
              filters.setSearch(e.target.value)
              filters.setPage(1)
            }}
          />
        </>
      )}
    </div>
  )
}
