import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PlanPupilDto } from '../../api/types/yearPlans'
import { Alert, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { ReasonField } from '../payroll/ReasonField'
import { RowAction } from '../settings/RowAction'
import type { Choice } from './PupilsReview'

interface Props {
  pupil: PlanPupilDto
  choice: Choice
  passAverage: number
  needsReason: boolean
  error: Error | null
  isSaving: boolean
  onKeep: (reason: string) => void
  onReset: () => void
  onClose: () => void
}

/** Ce qui manque pour garder la décision : la classe, ou le motif d'une admission. */
export function PupilPanel({
  pupil,
  choice,
  passAverage,
  needsReason,
  error,
  isSaving,
  onKeep,
  onReset,
  onClose,
}: Props) {
  const [reason, setReason] = useState(pupil.reason)
  const [missing, setMissing] = useState('')
  const needsClass = choice.outcome === 'ADMITTED' || choice.outcome === 'REPEATS'
  const isBelow = pupil.average !== null && pupil.average < passAverage

  const keep = () => {
    if (needsReason && !reason.trim()) setMissing('Écrivez pourquoi cet élève est admis.')
    else onKeep(needsReason ? reason.trim() : '')
  }

  return (
    <aside
      aria-label={`Décision pour ${pupil.last_name} ${pupil.first_name}`}
      className="space-y-4 rounded-lg border border-[var(--color-border)] p-5"
    >
      <div>
        <h2 className="text-base font-semibold">
          {pupil.last_name} {pupil.first_name}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          {pupil.average === null
            ? `Notes publiées pour ${pupil.sequences_count} séquences sur 6.`
            : `${formatGradeNumber(pupil.average)} de moyenne, ${
                isBelow ? 'sous les' : 'pour'
              } ${formatGradeNumber(passAverage)} demandés.`}
        </p>
        {pupil.debt > 0 && (
          <p className="text-sm text-[var(--color-text-muted)]">
            Doit encore {formatMoney(pupil.debt)}.
          </p>
        )}
      </div>

      {pupil.is_enrolled ? (
        <p className="text-sm">
          Déjà réinscrit. Pour changer sa classe, ouvrez sa fiche dans « Élèves ».
        </p>
      ) : (
        <>
          {needsReason && (
            <ReasonField
              label="Motif de l’admission *"
              hint="Il n’est pas montré au parent."
              value={reason}
              error={missing}
              onChange={(text) => {
                setReason(text)
                setMissing('')
              }}
            />
          )}
          {needsClass && !choice.target && (
            <p className="text-sm">Choisissez sa classe dans le tableau.</p>
          )}
          {error && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
          <Button
            className="w-full"
            isLoading={isSaving}
            disabled={needsClass && !choice.target}
            onClick={keep}
          >
            Garder cette décision
          </Button>
          <div className="flex flex-wrap gap-x-5">
            {pupil.is_custom && (
              <RowAction onClick={onReset}>Revenir à la décision proposée</RowAction>
            )}
            <RowAction onClick={onClose}>Fermer</RowAction>
          </div>
        </>
      )}
    </aside>
  )
}
