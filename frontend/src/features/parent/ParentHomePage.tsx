import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentChildDto } from '../../api/types/parent'
import { Alert, EmptyState } from '../../components/ui'
import { useParentChildOverviewQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'
import { ParentSheet, SheetLoading, SheetSection, SheetTitle } from './ParentSheet'
import { useActiveChild } from './useActiveChild'
import { Tuition } from './ParentMoney'
import { SchoolLabel } from './SchoolLabel'
import { SchoolNotes } from './SchoolNotes'
import { SchoolNotices } from './SchoolNotices'
import { SchoolRequests } from './SchoolRequests'
import { useParentSchools } from './schools'
import { LINK_CLASS } from './linkClass'

/** L'essentiel du moment. Les notes, la moyenne et le rang sont dans « Résultats ». */
export function ParentHomePage() {
  const { query, childrenList, activeChild, selectChild } = useActiveChild()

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
        <SchoolRequests />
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
      <SchoolRequests />
      <SchoolNotices child={activeChild} />
      <ChildHome key={activeChild.student_id} child={activeChild} />
    </ParentSheet>
  )
}

function ChildHome({ child }: { child: ParentChildDto }) {
  const overviewQuery = useParentChildOverviewQuery(child.student_id)
  const overview = overviewQuery.data
  const { hasSeveral } = useParentSchools()
  const published = (overview?.sequences ?? []).filter((s) => s.is_published)
  const lastPublished = published[published.length - 1]

  return (
    <>
      {hasSeveral && (
        <div className="mb-2">
          <SchoolLabel schoolId={child.school} name={child.school_name} />
        </div>
      )}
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

      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        <Link
          to={`/parent/timetable?child=${encodeURIComponent(child.student_id)}`}
          className={LINK_CLASS}
        >
          Voir l’emploi du temps
        </Link>
        <Link
          to={`/parent/attendance?child=${encodeURIComponent(child.student_id)}`}
          className={LINK_CLASS}
        >
          Voir les absences
        </Link>
      </p>

      <SchoolNotes child={child} />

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
