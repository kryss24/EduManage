import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth'
import { Alert, Button, EmptyState } from '../../components/ui'
import { toGradeInputText } from '../../utils/gradeCalculations'
import { useAcademicContext } from '../academics/academicContextStore'
import { gridKey as offlineGridKey } from '../offline/db'
import { toGridDto, withPendingEdits } from '../offline/gridView'
import { useIsOnline, useOfflineGrids } from '../offline/useOfflineGrids'
import { buildDraftMapFromGridRows, updateDraftEntry, type GridDraftEntry } from './entryAdapter'
import { useGradeGridQuery, useSaveGradeGridMutation } from './hooks'
import { OfflineGridNotice } from './OfflineGridNotice'
import { useGradeEntrySummary } from './useGradeEntrySummary'
import { useSaveGradeGrid } from './useSaveGradeGrid'
import { GradeEntryHeader } from './GradeEntryHeader'
import { GradeEntryFigures } from './GradeEntryFigures'
import { GradeEntryTable } from './GradeEntryTable'
import { UnsavedGradesModal } from './UnsavedGradesModal'
import { GradeImportModal } from './GradeImportModal'
import { refreshPreparedRows } from '../offline/sync'
import { useGradeInputs } from './useGradeInputs'
import { useLeaveGrid } from './useLeaveGrid'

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

  const drafts = useMemo(() => {
    const base = buildDraftMapFromGridRows(rows)
    const overrides = draftOverridesByGrid[gridKey] ?? {}
    return { ...base, ...overrides }
  }, [rows, draftOverridesByGrid, gridKey])
  const { dirtyCount, hasUnsavedChanges, visibleRows, liveStats } = useGradeEntrySummary({
    drafts,
    search,
    rows,
    grid,
  })

  useEffect(() => {
    if (serverGrid && isPrepared) void refreshPreparedRows(localKey, serverGrid)
  }, [serverGrid, isPrepared, localKey])

  const { forgetKey, handleSave } = useSaveGradeGrid({
    grid,
    saveMutation,
    rows,
    drafts,
    setSaveError,
    localKey,
    setDraftOverridesByGrid,
    gridKey,
    setFeedback,
    user,
    localGrid,
    isOnline,
  })
  const leave = useLeaveGrid({
    forgetKey,
    setSearchParams,
    effectiveSequenceId,
    hasUnsavedChanges,
    navigate,
  })

  const handleGradeChange = (
    studentId: string,
    nextRawText: string,
    serverValue: number | null,
  ) => {
    forgetKey()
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

  const { registerInput, handleInputKeyDown } = useGradeInputs(visibleRows)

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
      <GradeEntryHeader
        requestBack={leave.requestBack}
        grid={grid}
        serverGrid={serverGrid}
        localGrid={localGrid}
        isOnline={isOnline}
        setImportOpen={setImportOpen}
        saveMutation={saveMutation}
        handleSave={handleSave}
      />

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
          <GradeEntryFigures
            liveStats={liveStats}
            grid={grid}
            effectiveSequenceId={effectiveSequenceId}
            requestSequenceChange={leave.requestSequenceChange}
            sequences={sequences}
            currentSequence={currentSequence}
          />

          <GradeEntryTable
            grid={grid}
            search={search}
            setSearch={setSearch}
            visibleRows={visibleRows}
            drafts={drafts}
            registerInput={registerInput}
            handleGradeChange={handleGradeChange}
            handleInputKeyDown={handleInputKeyDown}
            saveMutation={saveMutation}
          />
        </form>
      )}

      {/* Confirmation modifications non enregistrées */}
      <UnsavedGradesModal
        pendingAction={leave.pendingAction}
        setPendingAction={leave.setPendingAction}
        dirtyCount={dirtyCount}
        navigate={navigate}
        executeSequenceChange={leave.executeSequenceChange}
      />

      {/* Modale import Excel des notes */}
      {grid && (
        <GradeImportModal
          importOpen={importOpen}
          setImportOpen={setImportOpen}
          grid={grid}
          rows={rows}
          saveMutation={saveMutation}
          setFeedback={setFeedback}
        />
      )}
    </div>
  )
}
