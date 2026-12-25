import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentChildDto } from '../../api/types/parent'
import { Alert, EmptyState } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import { useSchoolNoticesQuery } from '../notices/hooks'
import { useParentChildOverviewQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'
import { ParentSheet, SheetLoading, SheetSection, SheetTitle } from './ParentSheet'
import { useActiveChild } from './useActiveChild'
import { Tuition } from './ParentMoney'
import { SchoolNotes } from './SchoolNotes'
import { LINK_CLASS } from './linkClass'

/** L'essentiel du moment. Les notes, la moyenne et le rang sont dans « Résultats ». */
export function ParentHomePage() {
  const { query, childrenList, activeChild, selectChild } = useActiveChild()
  const noticesQuery = useSchoolNoticesQuery()
  const notices = (noticesQuery.data?.results ?? []).filter((notice) =>
    notice.student
      ? notice.student === activeChild?.student_id
      : notice.classroom === null || notice.classroom === activeChild?.classroom,
  )

  if (query.isError) {
    return (
      <ParentSheet>
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      </ParentSheet>
    )
  }
  if (query.isLoading) {
    return (
      <ParentSheet>
        <SheetLoading>Ouverture du carnet...</SheetLoading>
      </ParentSheet>
    )
  }
  if (!activeChild) {
    return (
      <ParentSheet>
        <EmptyState
          title="Aucun enfant rattaché"
          description="Contactez l’administration de l’école pour associer votre compte."
        />
      </ParentSheet>
    )
  }

  return (
    <ParentSheet
      tabs={
        <ParentChildSelector
          childrenList={childrenList}
          selectedStudentId={activeChild.student_id}
          onSelect={selectChild}
        />
      }
    >
      {notices.length > 0 && (
        <section
          aria-labelledby="notices-title"
          className="mb-5 border-l-4 border-[var(--color-accent)] pl-3"
        >
          <h2
            id="notices-title"
            className="font-cursive leading-loose text-[var(--color-brand-navy)]"
          >
            {notices.length > 1 ? 'Mots de l’école' : 'Mot de l’école'}
          </h2>
          <ul className="space-y-3 text-sm">
            {notices.map((notice) => (
              <li key={notice.id}>
                <p className="break-words whitespace-pre-line">{notice.message}</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {[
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
      )}
      <ChildHome key={activeChild.student_id} child={activeChild} />
    </ParentSheet>
  )
}

function ChildHome({ child }: { child: ParentChildDto }) {
  const overviewQuery = useParentChildOverviewQuery(child.student_id)
  const overview = overviewQuery.data
  const published = (overview?.sequences ?? []).filter((s) => s.is_published)
  const lastPublished = published[published.length - 1]

  return (
    <>
      <SheetTitle note={`${child.classroom_name} · Année ${child.academic_year_label}`}>
        {child.first_name} {child.last_name}
      </SheetTitle>
      {(child.fr_teacher_name || child.en_teacher_name) && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {child.fr_teacher_name && (
            <>
              <dt className="text-[var(--color-text-muted)]">Français</dt>
              <dd>{child.fr_teacher_name}</dd>
            </>
          )}
          {child.en_teacher_name && (
            <>
              <dt className="text-[var(--color-text-muted)]">Anglais</dt>
              <dd>{child.en_teacher_name}</dd>
            </>
          )}
        </dl>
      )}

      <SchoolNotes childId={child.student_id} />

      {overviewQuery.isError ? (
        <div className="mt-6">
          <Alert variant="danger">{getHumanErrorMessage(overviewQuery.error)}</Alert>
        </div>
      ) : !overview ? (
        <SheetLoading>Chargement de la pension...</SheetLoading>
      ) : (
        <>
          <Tuition child={child} summary={overview.tuition_summary} />
          <SheetSection title="Résultats">
            {lastPublished ? (
              <p className="text-sm">
                Les notes de la Séquence {lastPublished.number} sont publiées.{' '}
                <Link
                  to={`/parent/results?child=${encodeURIComponent(child.student_id)}`}
                  className={LINK_CLASS}
                >
                  Voir le relevé de notes
                </Link>
              </p>
            ) : (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune séquence n’est encore publiée.
              </p>
            )}
          </SheetSection>
        </>
      )}
    </>
  )
}
