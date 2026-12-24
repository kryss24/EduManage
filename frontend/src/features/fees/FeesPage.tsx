import { useMemo, useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { FeeClassroomOverviewDto, FeeInstallmentInput } from '../../api/types/fees'
import { hasFeatureAccess, useAuth } from '../../auth'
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
  runBatchImport,
  StatusText,
} from '../../components/ui'
import { formatDateFr, formatMoney } from '../../utils/formatters'
import { FEES_IMPORT_TEMPLATE, parseFeeConfigExcelRow } from './excelTemplate'
import { useFeeMutations, useFeesOverviewQuery } from './hooks'

interface EditableInstallment {
  key: string
  label: string
  amount: string
  due_date: string
}

interface FeeDraftState {
  totalAmountRaw: string
  installments: EditableInstallment[]
}

function createDefaultInstallments(defaultYearLabel: string): EditableInstallment[] {
  const startYear = Number(/^\d{4}/.exec(defaultYearLabel)?.[0] ?? '2025')
  const nextYear = startYear + 1
  return [
    { key: 'i-1', label: 'Inscription', amount: '50000', due_date: `${startYear}-09-15` },
    { key: 'i-2', label: 'Tranche 1', amount: '50000', due_date: `${startYear}-11-15` },
    { key: 'i-3', label: 'Tranche 2', amount: '50000', due_date: `${nextYear}-02-15` },
  ]
}

function buildInitialDraft(
  classroom: FeeClassroomOverviewDto | undefined,
  yearLabel: string,
): FeeDraftState {
  if (classroom?.config) {
    return {
      totalAmountRaw: String(classroom.config.total_amount),
      installments: classroom.config.installments.map((inst, idx) => ({
        key: inst.id || `inst-${idx}`,
        label: inst.label,
        amount: String(inst.amount),
        due_date: inst.due_date,
      })),
    }
  }
  return {
    totalAmountRaw: '150000',
    installments: createDefaultInstallments(yearLabel),
  }
}

export function FeesPage() {
  const { permissions } = useAuth()
  const canWrite = hasFeatureAccess(permissions, 'tuition_payments', 'A')

  const [selectedYearId, setSelectedYearId] = useState<string>('')
  const overviewQuery = useFeesOverviewQuery(selectedYearId || undefined)

  const overview = overviewQuery.data
  const availableYears = useMemo(() => overview?.available_years ?? [], [overview?.available_years])
  const classrooms = useMemo(() => overview?.classrooms ?? [], [overview?.classrooms])
  const currentYear = availableYears.find((y) => y.id === overview?.academic_year)
  const isArchived = Boolean(currentYear?.is_archived)
  const editable = canWrite && !isArchived

  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('')
  const selectedClassroom: FeeClassroomOverviewDto | undefined =
    classrooms.find((c) => c.classroom === selectedClassroomId) ?? classrooms[0]

  const [draftsByClassroom, setDraftsByClassroom] = useState<Record<string, FeeDraftState>>({})
  const [feedback, setFeedback] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [copyOpen, setCopyOpen] = useState(false)
  const [copyTargets, setCopyTargets] = useState<string[]>([])
  const [copyOverwrite, setCopyOverwrite] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const [importOpen, setImportOpen] = useState(false)

  const { upsertConfig, createConfig, copyConfigs } = useFeeMutations()

  const activeDraftKey = selectedClassroom?.classroom ?? ''
  const activeDraft =
    (activeDraftKey ? draftsByClassroom[activeDraftKey] : undefined) ??
    buildInitialDraft(selectedClassroom, currentYear?.label ?? '2025-2026')

  const totalAmountRaw = activeDraft.totalAmountRaw
  const installments = activeDraft.installments

  const updateActiveDraft = (updater: (prev: FeeDraftState) => FeeDraftState) => {
    if (!activeDraftKey) return
    setDraftsByClassroom((prev) => ({
      ...prev,
      [activeDraftKey]: updater(
        prev[activeDraftKey] ?? buildInitialDraft(selectedClassroom, currentYear?.label ?? '2025-2026'),
      ),
    }))
  }

  const parsedTotal = /^\d+$/.test(totalAmountRaw.trim()) ? Number(totalAmountRaw.trim()) : NaN
  const isTotalValid = Number.isInteger(parsedTotal) && parsedTotal >= 0

  const installmentAmounts = installments.map((inst) => {
    const raw = inst.amount.trim()
    const num = /^\d+$/.test(raw) ? Number(raw) : NaN
    return Number.isInteger(num) && (parsedTotal === 0 ? num >= 0 : num > 0) ? num : null
  })
  const installmentsSum = installmentAmounts.reduce<number>(
    (acc, val) => acc + (val ?? 0),
    0,
  )
  const allInstallmentsValid =
    installments.length > 0 &&
    installments.every(
      (inst, idx) =>
        inst.label.trim().length > 0 &&
        installmentAmounts[idx] !== null &&
        /^\d{4}-\d{2}-\d{2}$/.test(inst.due_date),
    )

  const diff = isTotalValid ? parsedTotal - installmentsSum : 0
  const isBalanced = isTotalValid && allInstallmentsValid && diff === 0

  const handleAddInstallment = () => {
    updateActiveDraft((prev) => ({
      ...prev,
      installments: [
        ...prev.installments,
        {
          key: `new-${Date.now()}-${prev.installments.length}`,
          label: `Tranche ${prev.installments.length}`,
          amount: diff > 0 ? String(diff) : '0',
          due_date: prev.installments[prev.installments.length - 1]?.due_date ?? '2026-03-15',
        },
      ],
    }))
  }

  const handleRemoveInstallment = (key: string) => {
    updateActiveDraft((prev) => ({
      ...prev,
      installments:
        prev.installments.length <= 1
          ? prev.installments
          : prev.installments.filter((item) => item.key !== key),
    }))
  }

  const handleDistributeEvenly = () => {
    if (!isTotalValid || installments.length === 0) return
    const count = installments.length
    const base = Math.floor(parsedTotal / count)
    let remainder = parsedTotal - base * count
    updateActiveDraft((prev) => ({
      ...prev,
      installments: prev.installments.map((item) => {
        const extra = remainder > 0 ? 1 : 0
        if (remainder > 0) remainder -= 1
        return { ...item, amount: String(base + extra) }
      }),
    }))
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedClassroom || !editable || !isBalanced) return
    setFormError(null)
    setFeedback(null)

    const payloadInstallments: FeeInstallmentInput[] = installments.map((inst) => ({
      label: inst.label.trim(),
      amount: Number(inst.amount.trim()),
      due_date: inst.due_date,
    }))

    try {
      await upsertConfig.mutateAsync({
        classroomId: selectedClassroom.classroom,
        payload: {
          total_amount: parsedTotal,
          installments: payloadInstallments,
        },
      })
      setDraftsByClassroom((prev) => {
        const next = { ...prev }
        delete next[selectedClassroom.classroom]
        return next
      })
      setFeedback(
        `La configuration de pension pour ${selectedClassroom.classroom_name} a été enregistrée.`,
      )
    } catch (err) {
      setFormError(getHumanErrorMessage(err))
    }
  }

  const otherClassrooms = classrooms.filter(
    (c) => selectedClassroom && c.classroom !== selectedClassroom.classroom,
  )

  const handleOpenCopy = () => {
    setCopyTargets([])
    setCopyOverwrite(false)
    setCopyError(null)
    setCopyOpen(true)
  }

  const handleCopySubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedClassroom || copyTargets.length === 0) return
    setCopyError(null)
    try {
      const res = await copyConfigs.mutateAsync({
        source_classroom: selectedClassroom.classroom,
        target_classrooms: copyTargets,
        overwrite: copyOverwrite,
      })
      setCopyOpen(false)
      setFeedback(
        `Configuration copiée vers ${res.copied_count} classe${res.copied_count > 1 ? 's' : ''}.`,
      )
    } catch (err) {
      setCopyError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--color-brand-navy)]">
            Configuration des pensions
          </h2>
          <p className="text-sm text-[var(--color-text-muted)]">
            Définissez les montants annuels et les tranches de paiement en FCFA pour chaque classe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableYears.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="fees-year-select"
                className="text-sm font-medium text-[var(--color-text)]"
              >
                Année
              </label>
              <select
                id="fees-year-select"
                value={selectedYearId || overview?.academic_year || ''}
                onChange={(e) => {
                  setSelectedYearId(e.target.value)
                  setSelectedClassroomId('')
                  setDraftsByClassroom({})
                  setFormError(null)
                }}
                className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {availableYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.label}
                    {y.is_active ? ' (active)' : y.is_archived ? ' (archivée)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {editable && (
            <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
              Importer (Excel)
            </Button>
          )}
        </div>
      </div>

      {!canWrite && (
        <Alert variant="info">
          Mode consultation uniquement : seul un administrateur peut modifier ou copier les
          configurations de pension.
        </Alert>
      )}

      {isArchived && (
        <Alert variant="warning">
          Cette année scolaire est archivée : les configurations de pension sont en lecture seule.
        </Alert>
      )}

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      {overviewQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(overviewQuery.error)}</Alert>
      ) : overviewQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des configurations de pension...
        </p>
      ) : classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe trouvée"
          description="Créez d'abord les classes de l'année scolaire avant de configurer leurs pensions."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Liste des classes */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle>Classes ({classrooms.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-2">
              <ul className="divide-y divide-[var(--color-border)]" role="list">
                {classrooms.map((cls) => {
                  const isSelected = selectedClassroom?.classroom === cls.classroom
                  return (
                    <li key={cls.classroom}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClassroomId(cls.classroom)
                          setFormError(null)
                        }}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full text-left px-3 py-3 rounded-lg transition-colors flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-[var(--color-primary-light)] border border-[var(--color-primary)]'
                            : 'hover:bg-[var(--color-bg)]'
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-sm text-[var(--color-text)]">
                            {cls.classroom_name}
                          </p>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            {cls.students_count} élève{cls.students_count > 1 ? 's' : ''}
                            {cls.config
                              ? ` · ${cls.config.installments.length} tranche${cls.config.installments.length > 1 ? 's' : ''}`
                              : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <StatusText tone={cls.is_configured ? 'success' : 'warning'}>
                            {cls.is_configured ? 'Configurée' : 'À configurer'}
                          </StatusText>
                          {cls.config && (
                            <p className="text-xs font-semibold text-[var(--color-text)] mt-1">
                              {formatMoney(cls.config.total_amount)}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
          </Card>

          {/* Éditeur & Aperçu */}
          {selectedClassroom && (
            <div className="lg:col-span-8 space-y-4">
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Pension — {selectedClassroom.classroom_name}</CardTitle>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                      Année {currentYear?.label ?? ''} · Niveau {selectedClassroom.level_name}
                    </p>
                  </div>
                  {editable && selectedClassroom.is_configured && otherClassrooms.length > 0 && (
                    <Button type="button" size="sm" variant="secondary" onClick={handleOpenCopy}>
                      Copier vers d’autres classes
                    </Button>
                  )}
                </CardHeader>

                <CardContent>
                  <form onSubmit={handleSave} className="space-y-5">
                    {formError && <Alert variant="danger">{formError}</Alert>}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <Input
                        label="Montant total annuel (FCFA)"
                        type="number"
                        min={0}
                        step={1}
                        value={totalAmountRaw}
                        disabled={!editable}
                        onChange={(e) =>
                          updateActiveDraft((prev) => ({
                            ...prev,
                            totalAmountRaw: e.target.value,
                          }))
                        }
                        helperText="Entier en FCFA sans décimale."
                        error={
                          !isTotalValid ? 'Saisissez un entier positif ou nul en FCFA.' : undefined
                        }
                      />

                      {editable && (
                        <div className="flex flex-wrap gap-2 pb-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={handleDistributeEvenly}
                            disabled={!isTotalValid || installments.length === 0}
                          >
                            Répartir équitablement
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={handleAddInstallment}
                          >
                            + Ajouter une tranche
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <p className="text-sm font-medium text-[var(--color-text)]">
                        Tranches de paiement
                      </p>
                      {installments.map((inst, idx) => (
                        <div
                          key={inst.key}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] items-end"
                        >
                          <div className="sm:col-span-4">
                            <Input
                              label={`Libellé tranche ${idx + 1}`}
                              value={inst.label}
                              disabled={!editable}
                              onChange={(e) =>
                                updateActiveDraft((prev) => ({
                                  ...prev,
                                  installments: prev.installments.map((row) =>
                                    row.key === inst.key ? { ...row, label: e.target.value } : row,
                                  ),
                                }))
                              }
                              required
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              label={`Montant ${idx + 1} (FCFA)`}
                              type="number"
                              min={0}
                              step={1}
                              value={inst.amount}
                              disabled={!editable}
                              onChange={(e) =>
                                updateActiveDraft((prev) => ({
                                  ...prev,
                                  installments: prev.installments.map((row) =>
                                    row.key === inst.key ? { ...row, amount: e.target.value } : row,
                                  ),
                                }))
                              }
                              required
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              label={`Échéance ${idx + 1}`}
                              type="date"
                              value={inst.due_date}
                              disabled={!editable}
                              onChange={(e) =>
                                updateActiveDraft((prev) => ({
                                  ...prev,
                                  installments: prev.installments.map((row) =>
                                    row.key === inst.key ? { ...row, due_date: e.target.value } : row,
                                  ),
                                }))
                              }
                              required
                            />
                          </div>
                          <div className="sm:col-span-2 flex justify-end">
                            {editable && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={installments.length <= 1}
                                onClick={() => handleRemoveInstallment(inst.key)}
                                aria-label={`Supprimer ${inst.label || `tranche ${idx + 1}`}`}
                              >
                                Retirer
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Contrôle temps réel de la somme */}
                    <div
                      role="status"
                      className={`p-3 rounded-lg border text-sm flex flex-wrap items-center justify-between gap-2 ${
                        diff === 0 && isTotalValid && allInstallmentsValid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div>
                        <span className="font-semibold">Somme des tranches :</span>{' '}
                        {formatMoney(installmentsSum)}{' '}
                        <span className="text-xs">
                          / Total attendu : {isTotalValid ? formatMoney(parsedTotal) : '—'}
                        </span>
                      </div>
                      <div className="font-medium">
                        {!isTotalValid || !allInstallmentsValid
                          ? 'Vérifiez les champs de tranches.'
                          : diff === 0
                            ? 'Somme conforme au total'
                            : diff > 0
                              ? `Reste à répartir : ${formatMoney(diff)}`
                              : `Dépassement de ${formatMoney(Math.abs(diff))}`}
                      </div>
                    </div>

                    {editable && (
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          disabled={!isBalanced}
                          isLoading={upsertConfig.isPending}
                        >
                          Enregistrer la configuration
                        </Button>
                      </div>
                    )}
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Aperçu de l’échéancier</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                    <table className="w-full text-sm text-left">
                      <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                        <tr>
                          <th scope="col" className="py-2 pr-3">
                            Ordre
                          </th>
                          <th scope="col" className="py-2 pr-3">
                            Libellé
                          </th>
                          <th scope="col" className="py-2 pr-3">
                            Échéance
                          </th>
                          <th scope="col" className="py-2 text-right">
                            Montant
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-ruling)]">
                        {installments.map((inst, idx) => {
                          const amt = installmentAmounts[idx]
                          return (
                            <tr key={inst.key}>
                              <td className="py-2 pr-3 text-[var(--color-text-muted)]">{idx + 1}</td>
                              <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                                {inst.label.trim() || `Tranche ${idx + 1}`}
                              </th>
                              <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                                {formatDateFr(inst.due_date)}
                              </td>
                              <td className="py-2 text-right font-semibold text-[var(--color-text)]">
                                {amt !== null && amt !== undefined ? formatMoney(amt) : '—'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                      <tfoot className="border-t border-[var(--color-border)] font-bold">
                        <tr>
                          <td colSpan={3} className="py-2 pr-3 text-right text-[var(--color-text)]">
                            Total annuel
                          </td>
                          <td className="py-2 text-right text-[var(--color-text)]">
                            {formatMoney(installmentsSum)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Modale copie vers d'autres classes */}
      <Modal
        isOpen={copyOpen}
        onClose={() => setCopyOpen(false)}
        title={`Copier la pension de ${selectedClassroom?.classroom_name ?? ''}`}
      >
        <form onSubmit={handleCopySubmit} className="space-y-4">
          {copyError && <Alert variant="danger">{copyError}</Alert>}

          <p className="text-sm text-[var(--color-text-muted)]">
            Sélectionnez les classes qui recevront la même structure ({formatMoney(parsedTotal)},{' '}
            {installments.length} tranches).
          </p>

          <div className="space-y-2 max-h-60 overflow-y-auto border border-[var(--color-border)] rounded-lg p-3">
            {otherClassrooms.map((cls) => {
              const checked = copyTargets.includes(cls.classroom)
              const checkboxId = `copy-target-${cls.classroom}`
              return (
                <div
                  key={cls.classroom}
                  className="flex items-center justify-between gap-2 text-sm py-1"
                >
                  <label htmlFor={checkboxId} className="flex items-center gap-2 cursor-pointer">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setCopyTargets((prev) =>
                          e.target.checked
                            ? [...prev, cls.classroom]
                            : prev.filter((id) => id !== cls.classroom),
                        )
                      }}
                    />
                    <span className="font-medium text-[var(--color-text)]">
                      {cls.classroom_name}
                    </span>
                  </label>
                  <Badge variant={cls.is_configured ? 'warning' : 'neutral'}>
                    {cls.is_configured ? 'Déjà configurée' : 'Non configurée'}
                  </Badge>
                </div>
              )
            })}
          </div>

          <label className="flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={copyOverwrite}
              onChange={(e) => setCopyOverwrite(e.target.checked)}
            />
            Remplacer les configurations existantes sur les classes cochées
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCopyOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={copyTargets.length === 0}
              isLoading={copyConfigs.isPending}
            >
              Copier la configuration
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modale d'import Excel en masse */}
      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des configurations de pension (Excel / CSV)"
        description="Téléchargez le modèle, renseignez les montants entiers en FCFA et jusqu'à 4 tranches par classe."
        template={FEES_IMPORT_TEMPLATE}
        parseRow={(values, rowNumber) => parseFeeConfigExcelRow(values, rowNumber, classrooms)}
        importRows={(rows) => runBatchImport(rows, (payload) => createConfig.mutateAsync(payload))}
        onCompleted={(count) => {
          if (count > 0) {
            setFeedback(
              `${count} configuration${count > 1 ? 's' : ''} de pension importée${count > 1 ? 's' : ''}.`,
            )
          }
        }}
      />
    </div>
  )
}
