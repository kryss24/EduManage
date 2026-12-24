import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, Badge, Button, Card, CardContent, EmptyState } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useStudentReportCardDownload } from '../documents/useDocumentDownloads'
import { useParentChildResultsQuery, useParentChildrenQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'

export function ParentResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedSequenceId, setSelectedSequenceId] = useState('')

  const childrenQuery = useParentChildrenQuery()
  const childrenList = childrenQuery.data?.results ?? []
  const paramChild = searchParams.get('child') ?? ''
  const activeChildId =
    (paramChild && childrenList.some((c) => c.student_id === paramChild) && paramChild) ||
    childrenList[0]?.student_id ||
    ''

  const resultsQuery = useParentChildResultsQuery(
    activeChildId || undefined,
    selectedSequenceId || undefined,
  )
  const results = resultsQuery.data
  const reportCardDownload = useStudentReportCardDownload()

  const handleSelectChild = (studentId: string) => {
    setSelectedSequenceId('')
    reportCardDownload.clearError()
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('child', studentId)
      return next
    })
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-text)]">Résultats scolaires</h1>
        <p className="text-xs text-[var(--color-text-muted)]">
          Notes publiées par matière, appréciations et téléchargement du bulletin.
        </p>
      </div>

      {childrenQuery.isError && (
        <Alert variant="danger">{getHumanErrorMessage(childrenQuery.error)}</Alert>
      )}

      {childrenList.length > 0 && (
        <ParentChildSelector
          childrenList={childrenList}
          selectedStudentId={activeChildId}
          onSelect={handleSelectChild}
        />
      )}

      {resultsQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(resultsQuery.error)}</Alert>
      ) : resultsQuery.isLoading || !results ? (
        childrenList.length > 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des résultats...
          </p>
        ) : (
          <EmptyState
            title="Aucun enfant rattaché"
            description="Aucun élève n’est rattaché à votre compte parent."
          />
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--color-text)] truncate">
                {results.child.first_name} {results.child.last_name}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                {results.child.classroom_name} · {results.child.academic_year_label}
              </p>
            </div>
            <div>
              <label htmlFor="parent-results-seq" className="sr-only">
                Séquence des résultats
              </label>
              <select
                id="parent-results-seq"
                value={results.selected_sequence?.id ?? ''}
                onChange={(e) => {
                  setSelectedSequenceId(e.target.value)
                  reportCardDownload.clearError()
                }}
                className="min-h-10 border border-[var(--color-border)] rounded-lg px-2.5 py-1.5 text-xs bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {results.sequences.map((seq) => (
                  <option key={seq.id} value={seq.id}>
                    Séquence {seq.number} (Trim. {seq.trimester})
                    {seq.is_published ? ' — publiée' : ' — non publiée'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {reportCardDownload.error && (
            <Alert variant="warning" onClose={reportCardDownload.clearError}>
              {reportCardDownload.error}
            </Alert>
          )}

          {!results.is_published ? (
            <EmptyState
              title="Résultats non publiés"
              description={`Les notes de la Séquence ${results.selected_sequence?.number ?? ''} ne sont pas encore publiées par l’établissement.`}
            />
          ) : (
            <>
              <Card>
                <CardContent className="p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Moyenne générale · Séq. {results.selected_sequence?.number}
                      </p>
                      <p className="text-xl font-bold text-[var(--color-primary)]">
                        {results.overall_average !== null
                          ? `${formatGradeNumber(results.overall_average)} / 20`
                          : '—'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[var(--color-text-muted)]">Rang</p>
                      <p className="text-base font-bold text-[var(--color-text)]">
                        {results.rank !== null ? `#${results.rank} / ${results.class_size}` : '—'}
                      </p>
                    </div>
                  </div>

                  {results.appreciation && (
                    <div>
                      <Badge variant="success">{results.appreciation}</Badge>
                    </div>
                  )}

                  {results.can_download_report_card && results.selected_sequence && (
                    <Button
                      type="button"
                      className="w-full"
                      isLoading={reportCardDownload.isDownloading}
                      onClick={() =>
                        void reportCardDownload.download(
                          results.child.student_id,
                          results.selected_sequence!.id,
                        )
                      }
                    >
                      Télécharger le bulletin (PDF)
                    </Button>
                  )}
                </CardContent>
              </Card>

              <div className="space-y-3">
                {results.subjects.map((subj) => (
                  <Card key={subj.subject_id}>
                    <CardContent className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="text-sm font-bold text-[var(--color-text)] truncate">
                            {subj.subject_name}
                          </h2>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Coef. {subj.coefficient} · {subj.teacher_name}
                          </p>
                        </div>
                        <span className="shrink-0 text-base font-bold text-[var(--color-text)]">
                          {subj.value !== null ? `${formatGradeNumber(subj.value)} / 20` : '—'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)] text-xs">
                        <span className="text-[var(--color-text-muted)]">
                          Moyenne classe :{' '}
                          <strong className="text-[var(--color-text)]">
                            {subj.class_average !== null
                              ? `${formatGradeNumber(subj.class_average)} / 20`
                              : '—'}
                          </strong>
                        </span>
                        {subj.appreciation && (
                          <Badge variant={(subj.value ?? 0) >= 10 ? 'success' : 'warning'}>
                            {subj.appreciation}
                          </Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
