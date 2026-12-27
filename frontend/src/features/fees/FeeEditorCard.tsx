import type { UseMutationResult } from '@tanstack/react-query'
import type {
  FeeClassroomOverviewDto,
  FeeYearSummaryDto,
  FeeConfigDto,
  FeeConfigUpsertInput,
} from '../../api/types/fees'
import { Card, CardHeader, CardTitle, Button, CardContent, Alert, Input } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { InstallmentRow } from './InstallmentRow'
import type { FeeCopy } from './useFeeCopy'
import type { FeeEditor } from './useFeeEditor'

interface FeeEditorCardProps {
  selectedClassroom: FeeClassroomOverviewDto
  currentYear: FeeYearSummaryDto | undefined
  editable: boolean
  copy: FeeCopy
  editor: FeeEditor
  upsertConfig: UseMutationResult<
    FeeConfigDto,
    Error,
    { classroomId: string; payload: FeeConfigUpsertInput },
    unknown
  >
}

export function FeeEditorCard({
  selectedClassroom,
  currentYear,
  editable,
  copy,
  editor,
  upsertConfig,
}: FeeEditorCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Pension — {selectedClassroom.classroom_name}</CardTitle>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Année {currentYear?.label ?? ''} · Niveau {selectedClassroom.level_name}
          </p>
        </div>
        {editable && selectedClassroom.is_configured && copy.otherClassrooms.length > 0 && (
          <Button type="button" size="sm" variant="secondary" onClick={copy.handleOpenCopy}>
            Copier vers d’autres classes
          </Button>
        )}
      </CardHeader>

      <CardContent>
        <form onSubmit={editor.handleSave} className="space-y-5">
          {editor.formError && (
            <Alert variant="danger">
              <span className="whitespace-pre-line">{editor.formError}</span>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <Input
              label="Montant total annuel (FCFA)"
              type="number"
              min={0}
              step={1}
              value={editor.totalAmountRaw}
              disabled={!editable}
              onChange={(e) =>
                editor.updateActiveDraft((prev) => ({
                  ...prev,
                  totalAmountRaw: e.target.value,
                }))
              }
              helperText="Entier en FCFA sans décimale."
              error={
                !editor.isTotalValid ? 'Saisissez un entier supérieur à 0, en FCFA.' : undefined
              }
            />

            {editable && (
              <div className="flex flex-wrap gap-2 pb-1">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={editor.handleDistributeEvenly}
                  disabled={!editor.isTotalValid || editor.installments.length === 0}
                >
                  Répartir équitablement
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={editor.handleAddInstallment}
                >
                  + Ajouter une tranche
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-[var(--color-text)]">Tranches de paiement</p>
            {editor.installments.map((inst, idx) => (
              <InstallmentRow
                key={inst.key}
                inst={inst}
                idx={idx}
                editable={editable}
                editor={editor}
              />
            ))}
          </div>

          {/* Contrôle temps réel de la somme */}
          <div
            role="status"
            className={`p-3 rounded-lg border text-sm flex flex-wrap items-center justify-between gap-2 ${
              editor.diff === 0 && editor.isTotalValid && editor.allInstallmentsValid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div>
              <span className="font-semibold">Somme des tranches :</span>{' '}
              {formatMoney(editor.installmentsSum)}{' '}
              <span className="text-xs">
                / Total attendu : {editor.isTotalValid ? formatMoney(editor.parsedTotal) : '—'}
              </span>
            </div>
            <div className="font-medium">
              {!editor.isTotalValid || !editor.allInstallmentsValid
                ? 'Vérifiez les champs de tranches.'
                : editor.diff === 0
                  ? 'Somme conforme au total'
                  : editor.diff > 0
                    ? `Reste à répartir : ${formatMoney(editor.diff)}`
                    : `Dépassement de ${formatMoney(Math.abs(editor.diff))}`}
            </div>
          </div>

          {editable && (
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={!editor.isBalanced}
                isLoading={upsertConfig.isPending}
              >
                Enregistrer la configuration
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
