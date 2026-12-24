import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ExcelImportModal,
  Input,
  Modal,
} from '../../components/ui'
import {
  classifyEntryStatus,
  computeProvisionalSubjectAverage,
  formatGradeNumber,
  GRADE_STEP,
  toGradeInputText,
} from '../../utils/gradeCalculations'
import { formatDateTimeFr } from '../../utils/formatters'
import { useAcademicContext } from '../academics/academicContextStore'
import { countPending, gridKey as offlineGridKey, type OfflineGrid } from '../offline/db'
import { toGridDto, withPendingEdits } from '../offline/gridView'
import { PrepareOfflineButton } from '../offline/PrepareOfflineButton'
import { addEdits, refreshPreparedRows, syncPending } from '../offline/sync'
import { useIsOnline, useOfflineGrids } from '../offline/useOfflineGrids'
import {
  buildDraftMapFromGridRows,
  updateDraftEntry,
  type GridDraftEntry,
} from './entryAdapter'
import { GRADES_IMPORT_TEMPLATE, parseGradeExcelRow } from './excelTemplate'
import { GradeStatusBadge } from './GradeStatusBadge'
import { useGradeGridQuery, useSaveGradeGridMutation } from './hooks'

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `grade-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function OfflineGridNotice({ grid }: { grid: OfflineGrid }) {
  const pending = countPending(grid)
  return (
    <p className="text-sm">
      {pending > 0
        ? `${pending} note${pending > 1 ? 's' : ''} de cette grille ${pending > 1 ? 'attendent' : 'attend'} sur cet appareil. `
        : `Grille prête hors connexion jusqu’à ${formatDateTimeFr(new Date(grid.expires_at).toISOString())}. `}
      <Link to="/grades/offline" className="text-action text-[var(--color-action)]">
        Voir mes grilles hors connexion
      </Link>
    </p>
  )
}

export function GradeEntryPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { sequences, currentSequence } = useAcademicContext()

  const subjectId = searchParams.get('subject') ?? ''
  const urlSequenceId = searchParams.get('sequence') ?? ''
  const effectiveSequenceId = urlSequenceId || currentSequence?.id || sequences[0]?.id || ''
  const gridKey = `${subjectId}:${effectiveSequenceId}`

  const gridQuery = useGradeGridQuery(subjectId || undefined, effectiveSequenceId || undefined)
  const saveMutation = useSaveGradeGridMutation()

  const [draftOverridesByGrid, setDraftOverridesByGrid] = useState<
    Record<string, Record<string, GridDraftEntry>>
  >({})
  const [search, setSearch] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState<
    null | { type: 'back' } | { type: 'sequence'; sequenceId: string }
  >(null)

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const submitLockRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)

  const { user } = useAuth()
  const isOnline = useIsOnline()
  const localKey = offlineGridKey(user?.id ?? '', subjectId, effectiveSequenceId)
  const localGrid = useOfflineGrids().find((g) => g.key === localKey)
  const serverGrid = gridQuery.data
  const isPrepared = Boolean(localGrid)

  const grid = useMemo(
    () => serverGrid ?? (localGrid ? toGridDto(localGrid) : undefined),
    [serverGrid, localGrid],
  )
  const rows = useMemo(() => withPendingEdits(grid?.rows ?? [], localGrid), [grid?.rows, localGrid])

  useEffect(() => {
    if (serverGrid && isPrepared) void refreshPreparedRows(localKey, serverGrid)
  }, [serverGrid, isPrepared, localKey])

  const drafts = useMemo(() => {
    const base = buildDraftMapFromGridRows(rows)
    const overrides = draftOverridesByGrid[gridKey] ?? {}
    return { ...base, ...overrides }
  }, [rows, draftOverridesByGrid, gridKey])

  const dirtyCount = useMemo(
    () => Object.values(drafts).filter((d) => d.dirty).length,
    [drafts],
  )
  const hasUnsavedChanges = dirtyCount > 0

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        `${r.last_name} ${r.first_name}`.toLowerCase().includes(q) ||
        `${r.first_name} ${r.last_name}`.toLowerCase().includes(q) ||
        r.matricule.toLowerCase().includes(q),
    )
  }, [rows, search])

  const liveStats = useMemo(() => {
    const allValues = rows.map((row) => {
      const d = drafts[row.student]
      return d ? (d.clientError ? null : d.value) : row.value
    })
    const gradedCount = allValues.filter((v) => v !== null).length
    const totalCount = rows.length
    const clientAverage = computeProvisionalSubjectAverage(allValues)
    const effectiveAverage = hasUnsavedChanges
      ? clientAverage
      : (grid?.class_average ?? clientAverage)
    return {
      gradedCount,
      totalCount,
      entryStatus: classifyEntryStatus(gradedCount, totalCount),
      provisionalAverage: effectiveAverage,
    }
  }, [rows, drafts, hasUnsavedChanges, grid?.class_average])

  const executeSequenceChange = (nextSequenceId: string) => {
    idempotencyKeyRef.current = null
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('sequence', nextSequenceId)
      return next
    })
  }

  const requestSequenceChange = (nextSequenceId: string) => {
    if (nextSequenceId === effectiveSequenceId) return
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'sequence', sequenceId: nextSequenceId })
      return
    }
    executeSequenceChange(nextSequenceId)
  }

  const requestBack = () => {
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'back' })
      return
    }
    navigate('/grades')
  }

  const handleGradeChange = (studentId: string, nextRawText: string, serverValue: number | null) => {
    idempotencyKeyRef.current = null
    setDraftOverridesByGrid((prev) => {
      const gridOverrides = prev[gridKey] ?? {}
      const current = gridOverrides[studentId] ?? {
        studentId,
        value: serverValue,
        rawText: toGradeInputText(serverValue),
        dirty: false,
      }
      return {
        ...prev,
        [gridKey]: {
          ...gridOverrides,
          [studentId]: updateDraftEntry(current, nextRawText, serverValue, grid?.grade_step),
        },
      }
    })
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>, visibleIdx: number) => {
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault()
      const nextRow = visibleRows[visibleIdx + 1]
      if (nextRow) {
        inputRefs.current[nextRow.student]?.focus()
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      const prevRow = visibleRows[visibleIdx - 1]
      if (prevRow) {
        inputRefs.current[prevRow.student]?.focus()
      }
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!grid || !grid.can_edit) return
    if (submitLockRef.current || saveMutation.isPending) return

    const dirtyValidEntries = rows
      .map((r) => ({ row: r, draft: drafts[r.student] }))
      .filter((item) => item.draft && item.draft.dirty && !item.draft.clientError)

    const clientErrorCount = Object.values(drafts).filter((d) => Boolean(d.clientError)).length

    if (dirtyValidEntries.length === 0) {
      if (clientErrorCount > 0) {
        setSaveError('Corrigez les notes invalides surlignées avant d’enregistrer.')
      }
      return
    }

    const saveOnDevice = async () => {
      await addEdits(
        localKey,
        dirtyValidEntries.map((item) => ({ student: item.row.student, value: item.draft!.value })),
      )
      setDraftOverridesByGrid((prev) => {
        const nextGrid = { ...(prev[gridKey] ?? {}) }
        dirtyValidEntries.forEach((item) => delete nextGrid[item.row.student])
        return { ...prev, [gridKey]: nextGrid }
      })
      idempotencyKeyRef.current = null
      const count = dirtyValidEntries.length
      setFeedback(
        `${count} note${count > 1 ? 's gardées' : ' gardée'} sur cet appareil. ${
          count > 1 ? 'Elles partiront' : 'Elle partira'
        } au retour du réseau.`,
      )
      if (user && navigator.onLine) void syncPending(user.id, { force: true })
    }

    submitLockRef.current = true
    setSaveError(null)
    setFeedback(null)
    // Des notes attendent déjà : on passe par la même file pour garder l'ordre
    if (localGrid && (!isOnline || countPending(localGrid) > 0)) {
      try {
        await saveOnDevice()
      } catch (err) {
        setSaveError(getHumanErrorMessage(err))
      } finally {
        submitLockRef.current = false
      }
      return
    }
    const key = idempotencyKeyRef.current ?? generateIdempotencyKey()
    idempotencyKeyRef.current = key

    try {
      const response = await saveMutation.mutateAsync({
        payload: {
          subject: grid.subject.id,
          sequence: grid.sequence.id,
          grades: dirtyValidEntries.map((item) => ({
            student: item.row.student,
            value: item.draft!.value,
          })),
        },
        idempotencyKey: key,
      })

      const resultByStudent = new Map(response.results.map((r) => [r.student, r]))
      setDraftOverridesByGrid((prev) => {
        const nextGrid = { ...(prev[gridKey] ?? {}) }
        for (const item of dirtyValidEntries) {
          const outcome = resultByStudent.get(item.row.student)
          const cur = nextGrid[item.row.student]
          if (!cur || !outcome) continue
          if (outcome.status === 'saved') {
            delete nextGrid[item.row.student]
          } else {
            nextGrid[item.row.student] = {
              ...cur,
              dirty: true,
              serverError: outcome.error ?? 'Erreur lors de l’enregistrement.',
            }
          }
        }
        return { ...prev, [gridKey]: nextGrid }
      })

      if (response.error_count === 0 && clientErrorCount === 0) {
        idempotencyKeyRef.current = null
        setFeedback(
          `${response.saved_count} note${response.saved_count > 1 ? 's' : ''} enregistrée${response.saved_count > 1 ? 's' : ''} avec succès.`,
        )
      } else {
        setSaveError(
          `${response.saved_count} note(s) enregistrée(s), mais ${
            response.error_count + clientErrorCount
          } ligne(s) reste(nt) en erreur et modifiable(s).`,
        )
      }
    } catch (err) {
      if (localGrid && !(err instanceof ApiError)) await saveOnDevice()
      else setSaveError(getHumanErrorMessage(err))
    } finally {
      submitLockRef.current = false
    }
  }

  if (!subjectId) {
    return (
      <div className="space-y-4">
        <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/grades')}>
          ← Retour aux notes
        </Button>
        <EmptyState
          title="Aucune matière sélectionnée"
          description="Choisissez une matière depuis l'onglet Notes ou depuis l'une de vos classes."
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={requestBack}
            className="text-sm font-medium text-[var(--color-primary)] hover:underline"
          >
            ← Retour aux notes
          </button>
          <h1 className="mt-2 text-2xl font-bold text-[var(--color-text)]">
            {grid ? `Saisie des notes — ${grid.subject.name}` : 'Grille de saisie des notes'}
          </h1>
          {grid && (
            <p className="text-sm text-[var(--color-text-muted)]">
              Classe {grid.subject.classroom_name} · Coefficient {grid.subject.coefficient} ·{' '}
              {grid.subject.teacher_name
                ? `${grid.subject.teacher_name} (${grid.subject.teacher_section})`
                : 'version gardée sur cet appareil'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {serverGrid?.can_edit && !localGrid && isOnline && (
            <PrepareOfflineButton grid={serverGrid} />
          )}
          {grid?.can_edit && isOnline && (
            <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
              Importer (Excel)
            </Button>
          )}
          <Button
            type="button"
            disabled={!grid?.can_edit || saveMutation.isPending}
            isLoading={saveMutation.isPending}
            onClick={(e) => void handleSave(e)}
          >
            Enregistrer
          </Button>
        </div>
      </div>

      {grid && !grid.can_edit && (
        <Alert variant="warning">
          {grid.lock_reason ?? 'Grille en lecture seule : vous ne pouvez pas modifier ces notes.'}
        </Alert>
      )}

      {localGrid && <OfflineGridNotice grid={localGrid} />}

      {hasUnsavedChanges && (
        <Alert variant="info">
          Vous avez {dirtyCount} modification{dirtyCount > 1 ? 's' : ''} non enregistrée
          {dirtyCount > 1 ? 's' : ''}. Pensez à enregistrer avant de quitter cette page.
        </Alert>
      )}

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}
      {saveError && (
        <Alert variant="danger" onClose={() => setSaveError(null)}>
          {saveError}
        </Alert>
      )}

      {gridQuery.isError && !grid ? (
        <Alert variant="danger">{getHumanErrorMessage(gridQuery.error)}</Alert>
      ) : !grid && !isOnline ? (
        <Alert variant="warning">
          Cette grille n’a pas été préparée sur cet appareil : elle s’ouvrira au retour du réseau.
        </Alert>
      ) : !grid ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement de la grille de notes...
        </p>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[var(--color-text-muted)]">Avancement</p>
                  <p className="text-lg font-bold text-[var(--color-text)] mt-0.5">
                    {liveStats.gradedCount} / {liveStats.totalCount} notes saisies
                  </p>
                </div>
                <GradeStatusBadge status={liveStats.entryStatus} />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--color-text-muted)]">Moyenne de la matière</p>
                  <Badge variant="warning">Provisoire · à valider</Badge>
                </div>
                <p className="text-lg font-bold text-[var(--color-text)] mt-0.5">
                  {liveStats.provisionalAverage !== null
                    ? `${formatGradeNumber(liveStats.provisionalAverage)} / 20`
                    : 'Aucune note'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <label
                  htmlFor="grid-sequence-select"
                  className="block text-xs font-medium text-[var(--color-text-muted)] mb-1"
                >
                  Séquence
                  {grid.sequence.academic_year_label && ` (${grid.sequence.academic_year_label})`}
                </label>
                <select
                  id="grid-sequence-select"
                  value={effectiveSequenceId}
                  onChange={(e) => requestSequenceChange(e.target.value)}
                  className="w-full border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  {!sequences.some((seq) => seq.id === grid.sequence.id) && (
                    <option value={grid.sequence.id}>Séquence {grid.sequence.number}</option>
                  )}
                  {sequences.map((seq) => (
                    <option key={seq.id} value={seq.id}>
                      Séquence {seq.number} (Trim. {seq.trimester})
                      {currentSequence?.id === seq.id ? ' — en cours' : ''}
                    </option>
                  ))}
                </select>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Liste des élèves</CardTitle>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Navigation clavier rapide : Tab, Entrée ou flèches ↑ / ↓ (notes de 0 à 20, pas de{' '}
                  {formatGradeNumber(grid.grade_step ?? GRADE_STEP)}).
                </p>
              </div>
              <div className="w-full sm:w-72">
                <Input
                  label="Rechercher un élève"
                  placeholder="Nom ou matricule..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </CardHeader>
            <CardContent>
              {visibleRows.length === 0 ? (
                <EmptyState
                  title="Aucun élève trouvé"
                  description="Aucun élève inscrit ne correspond à votre recherche."
                />
              ) : (
                <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                      <tr>
                        <th scope="col" className="py-2 pr-3">
                          Élève
                        </th>
                        <th scope="col" className="py-2 pr-3">
                          Note (/ 20)
                        </th>
                        <th scope="col" className="py-2 pr-3 text-center">
                          Coef.
                        </th>
                        <th scope="col" className="py-2 text-right">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {visibleRows.map((row, visibleIdx) => {
                        const draft = drafts[row.student]
                        const rawText = draft ? draft.rawText : toGradeInputText(row.value)
                        const rowError = draft?.clientError ?? draft?.serverError
                        const errorId = `grade-err-${row.student}`

                        return (
                          <tr
                            key={row.student}
                            className={rowError ? 'bg-red-50/60' : undefined}
                          >
                            <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--color-text)]">
                              <div>
                                {row.last_name} {row.first_name}
                              </div>
                              <div className="text-xs font-normal text-[var(--color-text-muted)]">
                                {row.matricule}
                              </div>
                            </th>
                            <td className="py-2.5 pr-3 align-top">
                              <input
                                ref={(el) => {
                                  inputRefs.current[row.student] = el
                                }}
                                type="text"
                                inputMode="decimal"
                                aria-label={`Note de ${row.last_name} ${row.first_name}`}
                                aria-invalid={rowError ? 'true' : undefined}
                                aria-describedby={rowError ? errorId : undefined}
                                value={rawText}
                                disabled={!grid.can_edit}
                                placeholder="Ex. 14,5"
                                onChange={(e) =>
                                  handleGradeChange(row.student, e.target.value, row.value)
                                }
                                onKeyDown={(e) => handleInputKeyDown(e, visibleIdx)}
                                className={`w-32 border rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)] ${
                                  rowError
                                    ? 'border-[var(--color-danger)] focus:outline-none focus:ring-2 focus:ring-[var(--color-danger)]'
                                    : 'border-[var(--color-border)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                                }`}
                              />
                              {rowError && (
                                <p
                                  id={errorId}
                                  role="alert"
                                  className="text-xs text-[var(--color-danger)] mt-1"
                                >
                                  {rowError}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 text-center">
                              <Badge variant="info">{grid.subject.coefficient}</Badge>
                            </td>
                            <td className="py-2.5 text-right">
                              {grid.can_edit && rawText !== '' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  tabIndex={-1}
                                  onClick={() => handleGradeChange(row.student, '', row.value)}
                                  aria-label={`Effacer la note de ${row.last_name} ${row.first_name}`}
                                >
                                  Effacer
                                </Button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="pt-4 flex justify-end border-t border-[var(--color-border)] mt-4">
                <Button
                  type="submit"
                  disabled={!grid.can_edit || saveMutation.isPending}
                  isLoading={saveMutation.isPending}
                >
                  Enregistrer
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* Confirmation modifications non enregistrées */}
      <Modal
        isOpen={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title="Modifications non enregistrées"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-text)]">
            Vous avez {dirtyCount} modification{dirtyCount > 1 ? 's' : ''} non enregistrée
            {dirtyCount > 1 ? 's' : ''}. Souhaitez-vous vraiment quitter sans enregistrer ?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPendingAction(null)}>
              Rester sur la grille
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                const action = pendingAction
                setPendingAction(null)
                if (action?.type === 'back') {
                  navigate('/grades')
                } else if (action?.type === 'sequence') {
                  executeSequenceChange(action.sequenceId)
                }
              }}
            >
              Quitter sans enregistrer
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modale import Excel des notes */}
      {grid && (
        <ExcelImportModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          title={`Importer des notes — ${grid.subject.name}`}
          description={`Téléchargez le modèle, saisissez les matricules et notes sur 20 (pas de ${formatGradeNumber(grid.grade_step ?? GRADE_STEP)}).`}
          template={GRADES_IMPORT_TEMPLATE}
          parseRow={(values, rowNumber) => parseGradeExcelRow(values, rowNumber, rows, grid.grade_step)}
          importRows={async (validRows) => {
            const response = await saveMutation.mutateAsync({
              payload: {
                subject: grid.subject.id,
                sequence: grid.sequence.id,
                grades: validRows.map((r) => r.payload),
              },
              idempotencyKey: generateIdempotencyKey(),
            })
            const outcomeMap = new Map(response.results.map((r) => [r.student, r]))
            return validRows.map((row) => {
              const out = outcomeMap.get(row.payload.student)
              if (out?.status === 'saved') {
                return { rowNumber: row.rowNumber, summary: row.summary, status: 'created' as const }
              }
              return {
                rowNumber: row.rowNumber,
                summary: row.summary,
                status: 'error' as const,
                message: out?.error ?? 'Erreur lors de l’import de la note.',
              }
            })
          }}
          onCompleted={(count) => {
            if (count > 0) {
              setFeedback(`${count} note${count > 1 ? 's' : ''} importée${count > 1 ? 's' : ''}.`)
            }
          }}
        />
      )}
    </div>
  )
}
