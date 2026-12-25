import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { AcademicYearDto, SequenceDto } from '../../api/generated/schema'
import { Alert, Button, ExcelImportModal, runBatchImport, StatusText } from '../../components/ui'
import { useYearMutations, useYearSequencesQuery, useYearsQuery } from '../academics/hooks'
import { parseAcademicYearImportRow, YEARS_EXCEL_TEMPLATE } from './excelTemplates'
import { useYearForm } from './useYearForm'
import { useSequenceWizard } from './useSequenceWizard'
import { YearsList } from './YearsList'
import { SequencesTable } from './SequencesTable'
import { YearFormModal } from './YearFormModal'
import { SequenceWizardModal } from './SequenceWizardModal'
import { ConfirmYearActionModal } from './ConfirmYearActionModal'

export function AcademicYearsSection() {
  const yearsQuery = useYearsQuery({ page_size: 50, ordering: '-start_date' })
  const {
    createYear,
    updateYear,
    deleteYear,
    activateYear,
    archiveYear,
    generateSequences,
    deleteSequence,
  } = useYearMutations()

  const [selectedYearForSeqs, setSelectedYearForSeqs] = useState<AcademicYearDto | null>(null)
  const sequencesQuery = useYearSequencesQuery(selectedYearForSeqs?.id ?? null)

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'delete-year'; year: AcademicYearDto }
    | { type: 'archive-year'; year: AcademicYearDto }
    | { type: 'delete-sequence'; seq: SequenceDto }
    | null
  >(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [bannerError, setBannerError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [sequenceRowError, setSequenceRowError] = useState<{
    number: number
    message: string
  } | null>(null)

  const years = yearsQuery.data?.results ?? []
  const sequences = sequencesQuery.data?.results ?? []
  const yearForm = useYearForm({ updateYear, createYear })

  const handleActivate = async (year: AcademicYearDto) => {
    setBannerError(null)
    try {
      await activateYear.mutateAsync(year.id)
    } catch (err) {
      setBannerError(getHumanErrorMessage(err))
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmAction) return
    setActionError(null)
    try {
      if (confirmAction.type === 'delete-year') {
        await deleteYear.mutateAsync(confirmAction.year.id)
        if (selectedYearForSeqs?.id === confirmAction.year.id) {
          setSelectedYearForSeqs(null)
        }
      } else if (confirmAction.type === 'archive-year') {
        await archiveYear.mutateAsync(confirmAction.year.id)
      } else if (confirmAction.type === 'delete-sequence') {
        await deleteSequence.mutateAsync(confirmAction.seq.id)
      }
      setConfirmAction(null)
    } catch (err) {
      setActionError(getHumanErrorMessage(err))
    }
  }
  const wizard = useSequenceWizard({
    setSequenceRowError,
    generateSequences,
    setSelectedYearForSeqs,
  })

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
              Années scolaires
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Pour archiver une année, activez d’abord la suivante. Une année archivée ne peut plus
              être modifiée.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}>
              Importer (Excel)
            </Button>
            <Button size="sm" onClick={yearForm.openCreateYear}>
              Nouvelle année scolaire
            </Button>
          </div>
        </div>
        <div className="space-y-3">
          {feedback && (
            <Alert variant="success" onClose={() => setFeedback(null)}>
              {feedback}
            </Alert>
          )}
          {bannerError && <Alert variant="danger">{bannerError}</Alert>}
          {yearsQuery.isError && (
            <Alert variant="danger">{getHumanErrorMessage(yearsQuery.error)}</Alert>
          )}
          {yearsQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]">Chargement...</p>
          ) : years.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Aucune année scolaire enregistrée.
            </p>
          ) : (
            <YearsList
              years={years}
              setSelectedYearForSeqs={setSelectedYearForSeqs}
              selectedYearForSeqs={selectedYearForSeqs}
              wizard={wizard}
              activateYear={activateYear}
              handleActivate={handleActivate}
              setActionError={setActionError}
              setConfirmAction={setConfirmAction}
              yearForm={yearForm}
            />
          )}
        </div>
      </div>

      {selectedYearForSeqs && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between">
            <h2 className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
              Séquences — {selectedYearForSeqs.label}
            </h2>
            {selectedYearForSeqs.is_archived && (
              <StatusText tone="neutral">Lecture seule</StatusText>
            )}
          </div>
          <SequencesTable
            sequencesQuery={sequencesQuery}
            sequences={sequences}
            selectedYearForSeqs={selectedYearForSeqs}
            wizard={wizard}
            setActionError={setActionError}
            setConfirmAction={setConfirmAction}
          />
        </div>
      )}

      <YearFormModal yearForm={yearForm} createYear={createYear} updateYear={updateYear} />

      <SequenceWizardModal
        wizard={wizard}
        sequenceRowError={sequenceRowError}
        generateSequences={generateSequences}
      />

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des années scolaires (Excel)"
        description="Importez plusieurs années scolaires depuis le modèle Excel."
        template={YEARS_EXCEL_TEMPLATE}
        parseRow={parseAcademicYearImportRow}
        importRows={(rows) => runBatchImport(rows, (payload) => createYear.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(
            `${count} année${count > 1 ? 's scolaires importées' : ' scolaire importée'} avec succès.`,
          )
        }
      />

      <ConfirmYearActionModal
        confirmAction={confirmAction}
        setConfirmAction={setConfirmAction}
        deleteYear={deleteYear}
        archiveYear={archiveYear}
        deleteSequence={deleteSequence}
        handleConfirmAction={handleConfirmAction}
        actionError={actionError}
      />
    </div>
  )
}
