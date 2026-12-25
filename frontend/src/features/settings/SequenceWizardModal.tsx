import type { UseMutationResult } from '@tanstack/react-query'
import type { SequenceDto, SequencePeriodInput } from '../../api/generated/schema'
import { Modal, Alert, Input, Button } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import type { SequenceWizard } from './useSequenceWizard'

interface SequenceWizardModalProps {
  wizard: SequenceWizard
  sequenceRowError: { number: number; message: string } | null
  generateSequences: UseMutationResult<
    SequenceDto[],
    Error,
    { yearId: string; periods: SequencePeriodInput[] },
    unknown
  >
}

export function SequenceWizardModal({
  wizard,
  sequenceRowError,
  generateSequences,
}: SequenceWizardModalProps) {
  return (
    <Modal
      isOpen={Boolean(wizard.wizardYear)}
      onClose={() => wizard.setWizardYear(null)}
      title={`Générer les 6 séquences — ${wizard.wizardYear?.label ?? ''}`}
    >
      <form id="generate-sequences-form" onSubmit={wizard.handleWizardSubmit} className="space-y-3">
        {wizard.wizardError && <Alert variant="danger">{wizard.wizardError}</Alert>}
        <p className="text-xs text-[var(--color-text-muted)]">
          Saisissez les 6 plages chronologiques comprises entre{' '}
          {formatDateFr(wizard.wizardYear?.start_date)} et{' '}
          {formatDateFr(wizard.wizardYear?.end_date)}.
        </p>
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {wizard.periods.map((period, index) => {
            const seqNumber = index + 1
            const rowErr =
              sequenceRowError?.number === seqNumber ? sequenceRowError.message : undefined
            return (
              <div
                key={seqNumber}
                className={`p-2.5 rounded-lg border ${
                  rowErr
                    ? 'border-[var(--color-danger)] bg-red-50/40'
                    : 'border-[var(--color-border)]'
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
                      const next = [...wizard.periods]
                      next[index] = { ...period, start_date: e.target.value }
                      wizard.setPeriods(next)
                    }}
                    required
                  />
                  <Input
                    label={`Fin S${seqNumber}`}
                    type="date"
                    value={period.end_date}
                    onChange={(e) => {
                      const next = [...wizard.periods]
                      next[index] = { ...period, end_date: e.target.value }
                      wizard.setPeriods(next)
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
          <Button variant="secondary" onClick={() => wizard.setWizardYear(null)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={generateSequences.isPending}>
            Générer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
