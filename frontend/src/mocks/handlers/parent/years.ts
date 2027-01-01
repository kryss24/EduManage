import type { ParentChildDto, ParentChildResultsDto } from '../../../api/types/parent'
import { mockDb } from '../../db'
import { computeStudentTuition } from '../payments/helpers'
import { computePublishedSequenceStats } from './helpers'

/** Inscriptions connues du parent : une année à venir reste cachée jusqu'à son activation. */
function enrollmentsOf({ school, student_id }: ParentChildDto) {
  const years = mockDb.years.filter((y) => y.school === school)
  const active = years.find((y) => y.is_active)
  return mockDb.enrollments
    .filter((e) => e.student === student_id && e.school === school)
    .map((e) => ({
      classroom: mockDb.classrooms.find((c) => c.id === e.classroom)!,
      year: years.find((y) => y.id === e.academic_year)!,
    }))
    .filter(({ year }) => year.is_active || !active || year.start_date < active.start_date)
    .sort((a, b) => b.year.start_date.localeCompare(a.year.start_date))
}

/** L'enfant dans l'année demandée, `null` si elle n'est pas la sienne. */
export function childInYear(child: ParentChildDto, year: string | null): ParentChildDto | null {
  if (!year || year === child.academic_year) return child
  const found = enrollmentsOf(child).find((item) => item.year.id === year)
  return found
    ? {
        ...child,
        classroom: found.classroom.id,
        classroom_name: found.classroom.name,
        academic_year: year,
        academic_year_label: found.year.label,
      }
    : null
}

export function schoolYearsOf(
  child: ParentChildDto,
): Pick<ParentChildResultsDto, 'years' | 'annual'> {
  const known = enrollmentsOf(child)
  const averages = mockDb.sequences
    .filter((s) => s.academic_year === child.academic_year)
    .flatMap(({ id }) => {
      const stats = computePublishedSequenceStats(
        child.school,
        child.student_id,
        child.classroom,
        child.academic_year,
        id,
      )
      return stats?.overall_average != null ? [stats.overall_average] : []
    })
  const index = known.findIndex(({ year }) => year.id === child.academic_year)
  const [next, from] = [known[index - 1], known[index]]
  const average = averages.reduce((total, value) => total + value, 0) / 6
  return {
    years: known.map(({ year, classroom }) => ({
      id: year.id,
      label: year.label,
      is_active: year.is_active,
      classroom_name: classroom.name,
      remaining_amount:
        year.debts_waived && !year.is_active
          ? 0
          : (computeStudentTuition(child.school, child.student_id, year.id)?.total_remaining ?? 0),
    })),
    annual:
      averages.length === 6
        ? {
            average: Math.round(average * 100) / 100,
            outcome: !next
              ? null
              : next.classroom.level === from?.classroom.level
                ? 'REPEATS'
                : 'ADMITTED',
            next_classroom_name: next?.classroom.name ?? '',
          }
        : null,
  }
}
