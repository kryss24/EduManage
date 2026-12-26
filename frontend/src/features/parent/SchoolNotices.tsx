import type { ParentChildDto } from '../../api/types/parent'
import { formatDateFr } from '../../utils/formatters'
import { useSchoolNoticesQuery } from '../notices/hooks'
import { useParentSchools } from './schools'

/** Mots de l'école de l'enfant affiché, qui le concernent. */
export function SchoolNotices({ child }: { child: ParentChildDto }) {
  const { hasSeveral } = useParentSchools()
  const { data } = useSchoolNoticesQuery(child.school)
  const notices = (data?.results ?? []).filter((notice) =>
    notice.student
      ? notice.student === child.student_id
      : notice.classroom === null || notice.classroom === child.classroom,
  )
  if (notices.length === 0) return null

  return (
    <section
      aria-labelledby="notices-title"
      className="mb-5 border-l-4 border-[var(--color-accent)] pl-3"
    >
      <h2 id="notices-title" className="font-cursive leading-loose text-[var(--color-brand-navy)]">
        {notices.length > 1 ? 'Mots de l’école' : 'Mot de l’école'}
      </h2>
      <ul className="space-y-3 text-sm">
        {notices.map((notice) => (
          <li key={notice.id}>
            <p className="break-words whitespace-pre-line">{notice.message}</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {[
                hasSeveral && child.school_name,
                formatDateFr(notice.published_at ?? notice.created_at),
                notice.author_name,
                notice.student_name
                  ? `Pour les parents de ${notice.student_name}`
                  : notice.classroom_name && `Classe ${notice.classroom_name}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
