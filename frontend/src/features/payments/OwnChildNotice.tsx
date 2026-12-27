import { getHumanErrorMessage } from '../../api/errors'
import type { StudentTuitionDetailDto } from '../../api/types/payments'
import { ProgressLine } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { useOpenSpaceMutation } from '../spaces/hooks'

/** La caisse consulte le dossier de son propre enfant, sans encaisser ni annuler. */
export function OwnChildNotice({ detail }: { detail: StudentTuitionDetailDto }) {
  const open = useOpenSpaceMutation()
  return (
    <section
      aria-label="La direction encaisse pour votre enfant"
      className="rounded-xl border border-[#a9b8cf] bg-[var(--color-surface)] p-5"
    >
      <h3 className="font-semibold">La direction encaisse pour votre enfant</h3>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">
        {detail.first_name} est votre enfant. Un paiement pour son dossier s’enregistre ou s’annule
        auprès de la direction, jamais par vous.
      </p>
      <button
        type="button"
        disabled={open.isPending}
        onClick={() =>
          open.mutate({ space: 'PARENT', school: null, to: `/parent?child=${detail.student}` })
        }
        className="text-action mt-2 min-h-11 text-sm text-[var(--color-brand-navy)]"
      >
        Voir son dossier dans l’espace parent
      </button>
      {open.isError && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {getHumanErrorMessage(open.error)}
        </p>
      )}
    </section>
  )
}

export function OwnChildBalance({ detail }: { detail: StudentTuitionDetailDto }) {
  const { total_due, total_paid, total_remaining } = detail
  return (
    <div>
      <p className="text-lg font-semibold">
        {total_remaining > 0 ? `Il reste ${formatMoney(total_remaining)} à payer` : 'Tout est payé'}
      </p>
      <ProgressLine value={(total_paid / (total_due || 1)) * 100} className="my-2" />
      <p className="text-sm text-[var(--color-text-muted)]">
        {formatMoney(total_paid)} payés sur {formatMoney(total_due)}
      </p>
    </div>
  )
}
