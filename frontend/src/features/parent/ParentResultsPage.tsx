import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SequenceEvolutionPointDto } from '../../api/types/grades'
import type { ParentChildDto, ParentChildResultsDto } from '../../api/types/parent'
import { Alert, EmptyState } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { EvolutionSketch } from './EvolutionSketch'
import { useParentChildOverviewQuery, useParentChildResultsQuery } from './hooks'
import { HonorRollBox, OtherHonorRolls } from './ParentHonorRoll'
import { ParentChildSelector } from './ParentChildSelector'
import { ParentSheet, SheetLoading, SheetSection, SheetTitle } from './ParentSheet'
import { AnnualResult, PastTuition, YearChoice } from './SchoolYears'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'
import { useActiveChild } from './useActiveChild'

function formatRank(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`
}

/** Consultation seule : le bulletin PDF est réservé à l'école, un parent ne le télécharge pas. */
export function ParentResultsPage() {
  const { query, childrenList, activeChild, selectChild } = useActiveChild()
  const { hasSeveral } = useParentSchools()

  return (
    <ParentSheet
      margin
      tabs={
        activeChild && (
          <ParentChildSelector
            childrenList={childrenList}
            selectedStudentId={activeChild.student_id}
            onSelect={selectChild}
          />
        )
      }
    >
      {activeChild && hasSeveral && (
        <div className="mb-2">
          <SchoolLabel schoolId={activeChild.school} name={activeChild.school_name} />
        </div>
      )}
      <SheetTitle
        note={
          activeChild &&
          `${activeChild.first_name} ${activeChild.last_name} · ${activeChild.classroom_name} · ${activeChild.academic_year_label}`
        }
      >
        Relevé de notes
      </SheetTitle>
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <SheetLoading>Chargement des résultats...</SheetLoading>
      ) : !activeChild ? (
        <EmptyState
          title="Aucun enfant rattaché"
          description="Aucun élève n’est rattaché à votre compte parent."
        />
      ) : (
        <ChildResults key={activeChild.student_id} child={activeChild} />
      )}
    </ParentSheet>
  )
}

function ChildResults({ child }: { child: ParentChildDto }) {
  const [choice, setChoice] = useState<{ sequence?: string; year?: string }>({})
  const resultsQuery = useParentChildResultsQuery(child.student_id, choice)
  const overviewQuery = useParentChildOverviewQuery(child.student_id)
  const results = resultsQuery.data
  // L'évolution ne couvre que l'année en cours
  const isPast = results && results.child.academic_year !== child.academic_year
  const evolution = isPast ? [] : (overviewQuery.data?.evolution ?? [])

  if (resultsQuery.isError) {
    return <Alert variant="danger">{getHumanErrorMessage(resultsQuery.error)}</Alert>
  }
  if (!results) return <SheetLoading>Chargement des résultats...</SheetLoading>

  const sequence = results.selected_sequence
  const years = (
    <YearChoice results={results} child={child} onChange={(year) => setChoice({ year })} />
  )
  if (results.sequences.length === 0) {
    return (
      <>
        {years}
        <EmptyState
          title="Aucun résultat publié pour l’instant"
          description="Les notes apparaîtront ici dès que l’école les aura publiées."
        />
        <PastTuition results={results} child={child} />
      </>
    )
  }

  return (
    <>
      {years}
      <AnnualResult results={results} />
      <div className="mt-3">
        <label htmlFor="parent-results-seq" className="sr-only">
          Séquence des résultats
        </label>
        <select
          id="parent-results-seq"
          value={sequence?.id ?? ''}
          onChange={(e) => setChoice({ ...choice, sequence: e.target.value })}
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
        >
          {results.sequences.map((seq) => (
            <option key={seq.id} value={seq.id}>
              Séquence {seq.number}, trimestre {seq.trimester}
              {seq.is_published ? '' : ' (non publiée)'}
            </option>
          ))}
        </select>
      </div>

      {!results.is_published ? (
        <div className="mt-5">
          <EmptyState
            title="Résultats non publiés"
            description={
              sequence
                ? `Les notes de la Séquence ${sequence.number} ne sont pas encore publiées par l’école.`
                : 'L’école n’a pas encore ouvert de séquence.'
            }
          />
        </div>
      ) : (
        <PublishedResults results={results} evolution={evolution} />
      )}
      <PastTuition results={results} child={child} />
    </>
  )
}

function PublishedResults({
  results,
  evolution,
}: {
  results: ParentChildResultsDto
  evolution: SequenceEvolutionPointDto[]
}) {
  return (
    <>
      <HonorRollBox results={results} />
      <div className="mt-5 flex items-center gap-5">
        <div>
          <p className="sr-only">Moyenne générale</p>
          <p className="red-ink-circle px-5 py-3 text-2xl font-bold whitespace-nowrap tabular-nums text-[var(--color-red-ink)]">
            {results.overall_average !== null ? formatGradeNumber(results.overall_average) : '—'}
            <span className="text-base font-medium"> / 20</span>
          </p>
        </div>
        <div>
          {results.rank !== null && (
            <p className="text-sm">
              <strong>{formatRank(results.rank)}</strong> sur {results.class_size} élève
              {results.class_size > 1 ? 's' : ''}
            </p>
          )}
          {results.appreciation && (
            <p className="font-cursive text-lg text-[var(--color-primary)]">
              {results.appreciation}
            </p>
          )}
        </div>
      </div>

      {evolution.length > 0 && (
        <SheetSection title="Évolution de la moyenne">
          <EvolutionSketch points={evolution} selectedId={results.selected_sequence?.id} />
        </SheetSection>
      )}

      <SheetSection title="Notes par matière">
        <ul className="divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
          {results.subjects.map((subject) => (
            <li key={subject.subject_id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold">{subject.subject_name}</h3>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Coef. {subject.coefficient}
                  {subject.teacher_name && ` · ${subject.teacher_name}`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-lg font-bold tabular-nums">
                  {subject.value !== null ? formatGradeNumber(subject.value) : '—'}
                  <span className="text-xs font-normal text-[var(--color-text-muted)]"> / 20</span>
                </p>
                {subject.class_average !== null && (
                  <p className="text-xs text-[var(--color-text-muted)]">
                    classe : {formatGradeNumber(subject.class_average)}
                  </p>
                )}
                {subject.appreciation && (
                  <p className="font-cursive text-sm leading-relaxed text-[var(--color-primary)]">
                    {subject.appreciation}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </SheetSection>
      <OtherHonorRolls results={results} />
    </>
  )
}
