import { formatDateFr } from '../../utils/formatters'
import { useState, type FormEvent } from 'react'
import {
  extractFieldErrors,
  extractSequenceError,
  getHumanErrorMessage,
} from '../../api/errors'
import type { AcademicYearDto, SequenceDto, SequencePeriodInput } from '../../api/generated/schema'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ExcelImportModal,
  Input,
  Modal,
  runBatchImport,
} from '../../components/ui'
import { useYearMutations, useYearSequencesQuery, useYearsQuery } from '../academics/hooks'
import { parseAcademicYearImportRow, YEARS_EXCEL_TEMPLATE } from './excelTemplates'

const EMPTY_PERIODS: SequencePeriodInput[] = Array.from({ length: 6 }, () => ({
  start_date: '',
  end_date: '',
}))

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

  const [yearModalOpen, setYearModalOpen] = useState(false)
  const [editingYear, setEditingYear] = useState<AcademicYearDto | null>(null)
  const [label, setLabel] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [yearError, setYearError] = useState<string | null>(null)
  const [yearFieldErrors, setYearFieldErrors] = useState<Record<string, string>>({})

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

  const [wizardYear, setWizardYear] = useState<AcademicYearDto | null>(null)
  const [periods, setPeriods] = useState<SequencePeriodInput[]>(EMPTY_PERIODS)
  const [wizardError, setWizardError] = useState<string | null>(null)
  const [sequenceRowError, setSequenceRowError] = useState<{
    number: number
    message: string
  } | null>(null)

  const years = yearsQuery.data?.results ?? []
  const sequences = sequencesQuery.data?.results ?? []

  const openCreateYear = () => {
    setEditingYear(null)
    setLabel('')
    setStartDate('')
    setEndDate('')
    setYearError(null)
    setYearFieldErrors({})
    setYearModalOpen(true)
  }

  const openEditYear = (year: AcademicYearDto) => {
    setEditingYear(year)
    setLabel(year.label)
    setStartDate(year.start_date)
    setEndDate(year.end_date)
    setYearError(null)
    setYearFieldErrors({})
    setYearModalOpen(true)
  }

  const handleYearSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setYearError(null)
    setYearFieldErrors({})
    try {
      if (editingYear) {
        await updateYear.mutateAsync({
          id: editingYear.id,
          payload: { label: label.trim(), start_date: startDate, end_date: endDate },
        })
      } else {
        await createYear.mutateAsync({
          label: label.trim(),
          start_date: startDate,
          end_date: endDate,
        })
      }
      setYearModalOpen(false)
    } catch (err) {
      setYearFieldErrors(extractFieldErrors(err))
      setYearError(getHumanErrorMessage(err))
    }
  }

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

  const openWizard = (year: AcademicYearDto) => {
    setWizardYear(year)
    setPeriods(EMPTY_PERIODS.map((p) => ({ ...p })))
    setWizardError(null)
    setSequenceRowError(null)
  }

  const handleWizardSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!wizardYear) return
    setWizardError(null)
    setSequenceRowError(null)
    try {
      await generateSequences.mutateAsync({ yearId: wizardYear.id, periods })
      setSelectedYearForSeqs(wizardYear)
      setWizardYear(null)
    } catch (err) {
      const seqErr = extractSequenceError(err)
      if (seqErr?.sequenceNumber) {
        setSequenceRowError({
          number: seqErr.sequenceNumber,
          message: seqErr.message,
        })
      } else {
        setWizardError(getHumanErrorMessage(err))
      }
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Années scolaires</CardTitle>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Une année archivée est strictement en lecture seule.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}>
              Importer (Excel)
            </Button>
            <Button size="sm" onClick={openCreateYear}>
              Nouvelle année scolaire
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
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
            <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-lg">
              {years.map((year) => {
                const readOnly = year.is_archived
                return (
                  <div
                    key={year.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--color-text)]">
                          {year.label}
                        </span>
                        {year.is_active && <Badge variant="success">Active</Badge>}
                        {year.is_archived && <Badge variant="neutral">Archivée</Badge>}
                      </div>
                      <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                        Du {formatDateFr(year.start_date)} au {formatDateFr(year.end_date)}
                      </p>
                      {readOnly && (
                        <p className="text-xs text-[var(--color-text-muted)] mt-1">
                          Lecture seule : une année archivée ne peut plus être modifiée ni activée.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setSelectedYearForSeqs(
                            selectedYearForSeqs?.id === year.id ? null : year,
                          )
                        }
                      >
                        {selectedYearForSeqs?.id === year.id
                          ? 'Masquer séquences'
                          : 'Séquences'}
                      </Button>

                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={readOnly}
                        title={readOnly ? 'Année archivée en lecture seule' : undefined}
                        onClick={() => openWizard(year)}
                      >
                        Générer les 6 séquences
                      </Button>

                      {!year.is_active && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={readOnly || activateYear.isPending}
                          title={readOnly ? 'Année archivée en lecture seule' : undefined}
                          onClick={() => void handleActivate(year)}
                        >
                          Activer
                        </Button>
                      )}

                      {!year.is_archived && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={year.is_active}
                          title={
                            year.is_active
                              ? "Activez d'abord une autre année avant d'archiver celle-ci"
                              : undefined
                          }
                          onClick={() => {
                            setActionError(null)
                            setConfirmAction({ type: 'archive-year', year })
                          }}
                        >
                          Archiver
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={readOnly}
                        title={readOnly ? 'Année archivée en lecture seule' : undefined}
                        onClick={() => openEditYear(year)}
                      >
                        Modifier
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[var(--color-danger)] hover:text-[var(--color-danger)]"
                        disabled={readOnly}
                        title={readOnly ? 'Année archivée en lecture seule' : undefined}
                        onClick={() => {
                          setActionError(null)
                          setConfirmAction({ type: 'delete-year', year })
                        }}
                      >
                        Supprimer
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {selectedYearForSeqs && (
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Séquences — {selectedYearForSeqs.label}</CardTitle>
            {selectedYearForSeqs.is_archived && <Badge variant="neutral">Lecture seule</Badge>}
          </CardHeader>
          <CardContent>
            {sequencesQuery.isLoading ? (
              <p className="text-sm text-[var(--color-text-muted)]">Chargement des séquences...</p>
            ) : sequences.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[var(--color-text-muted)]">
                  Aucune séquence configurée pour cette année.
                </p>
                {!selectedYearForSeqs.is_archived && (
                  <Button size="sm" onClick={() => openWizard(selectedYearForSeqs)}>
                    Générer les 6 séquences
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th className="py-2 pr-4">Séquence</th>
                      <th className="py-2 pr-4">Trimestre</th>
                      <th className="py-2 pr-4">Début</th>
                      <th className="py-2 pr-4">Fin</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {sequences.map((seq) => (
                      <tr key={seq.id}>
                        <td className="py-2.5 pr-4 font-medium">Séquence {seq.number}</td>
                        <td className="py-2.5 pr-4">
                          <Badge variant="info">Trimestre {seq.trimester}</Badge>
                        </td>
                        <td className="py-2.5 pr-4">{formatDateFr(seq.start_date)}</td>
                        <td className="py-2.5 pr-4">{formatDateFr(seq.end_date)}</td>
                        <td className="py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-[var(--color-danger)] hover:text-[var(--color-danger)]"
                            disabled={selectedYearForSeqs.is_archived}
                            onClick={() => {
                              setActionError(null)
                              setConfirmAction({ type: 'delete-sequence', seq })
                            }}
                          >
                            Supprimer
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        isOpen={yearModalOpen}
        onClose={() => setYearModalOpen(false)}
        title={editingYear ? `Modifier l'année ${editingYear.label}` : 'Nouvelle année scolaire'}
      >
        <form id="year-form" onSubmit={handleYearSubmit} className="space-y-4">
          {yearError && <Alert variant="danger">{yearError}</Alert>}
          <Input
            label="Libellé"
            placeholder="Ex. 2026-2027"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            error={yearFieldErrors.label}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Date de début"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              error={yearFieldErrors.start_date}
              required
            />
            <Input
              label="Date de fin"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              error={yearFieldErrors.end_date}
              required
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <Button variant="secondary" onClick={() => setYearModalOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={createYear.isPending || updateYear.isPending}
            >
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(wizardYear)}
        onClose={() => setWizardYear(null)}
        title={`Générer les 6 séquences — ${wizardYear?.label ?? ''}`}
      >
        <form id="generate-sequences-form" onSubmit={handleWizardSubmit} className="space-y-3">
          {wizardError && <Alert variant="danger">{wizardError}</Alert>}
          <p className="text-xs text-[var(--color-text-muted)]">
            Saisissez les 6 plages chronologiques comprises entre {formatDateFr(wizardYear?.start_date)} et{' '}
            {formatDateFr(wizardYear?.end_date)}.
          </p>
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {periods.map((period, index) => {
              const seqNumber = index + 1
              const rowErr =
                sequenceRowError?.number === seqNumber ? sequenceRowError.message : undefined
              return (
                <div
                  key={seqNumber}
                  className={`p-2.5 rounded-lg border ${
                    rowErr ? 'border-[var(--color-danger)] bg-red-50/40' : 'border-[var(--color-border)]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[var(--color-text)] mb-1.5">
                    Séquence {seqNumber} (Trimestre {Math.floor((seqNumber + 1) / 2)})
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label={`Début S${seqNumber}`}
                      type="date"
                      value={period.start_date}
                      onChange={(e) => {
                        const next = [...periods]
                        next[index] = { ...period, start_date: e.target.value }
                        setPeriods(next)
                      }}
                      required
                    />
                    <Input
                      label={`Fin S${seqNumber}`}
                      type="date"
                      value={period.end_date}
                      onChange={(e) => {
                        const next = [...periods]
                        next[index] = { ...period, end_date: e.target.value }
                        setPeriods(next)
                      }}
                      required
                    />
                  </div>
                  {rowErr && (
                    <p role="alert" className="mt-1.5 text-xs text-[var(--color-danger)]">
                      {rowErr}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <Button variant="secondary" onClick={() => setWizardYear(null)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={generateSequences.isPending}>
              Générer
            </Button>
          </div>
        </form>
      </Modal>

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

      <Modal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={
          confirmAction?.type === 'archive-year'
            ? "Archiver l'année scolaire"
            : confirmAction?.type === 'delete-sequence'
              ? 'Supprimer la séquence'
              : "Supprimer l'année scolaire"
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAction(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              isLoading={
                deleteYear.isPending || archiveYear.isPending || deleteSequence.isPending
              }
              onClick={() => void handleConfirmAction()}
            >
              Confirmer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {actionError && <Alert variant="danger">{actionError}</Alert>}
          <p className="text-sm text-[var(--color-text)]">
            {confirmAction?.type === 'archive-year' &&
              `Archiver l'année ${confirmAction.year.label} la placera définitivement en lecture seule.`}
            {confirmAction?.type === 'delete-year' &&
              `Confirmez-vous la suppression de l'année ${confirmAction.year.label} ?`}
            {confirmAction?.type === 'delete-sequence' &&
              `Confirmez-vous la suppression de la séquence ${confirmAction.seq.number} ?`}
          </p>
        </div>
      </Modal>
    </div>
  )
}
