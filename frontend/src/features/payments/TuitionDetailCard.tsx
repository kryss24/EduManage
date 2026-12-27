import type { Dispatch, SetStateAction } from 'react'
import type { StudentTuitionDetailDto } from '../../api/types/payments'
import {
  Card,
  CardHeader,
  CardTitle,
  Button,
  CardContent,
  Alert,
  SummaryStrip,
} from '../../components/ui'
import { formatMoney, formatDateFr } from '../../utils/formatters'
import { OwnChildBalance, OwnChildNotice } from './OwnChildNotice'
import { StudentTuitionStatusBadge, InstallmentStatusBadge } from './PaymentStatusBadges'

interface TuitionDetailCardProps {
  detail: StudentTuitionDetailDto
  canRecordForStudent: boolean
  setRecordModalState: Dispatch<SetStateAction<{ open: boolean; installmentId?: string }>>
  canWritePayment: boolean
}

export function TuitionDetailCard({
  detail,
  canRecordForStudent,
  setRecordModalState,
  canWritePayment,
}: TuitionDetailCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>
              Fiche pension — {detail.first_name} {detail.last_name}
            </CardTitle>
            <StudentTuitionStatusBadge status={detail.overall_status} />
          </div>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            {detail.matricule} · {detail.classroom_name} · Année {detail.academic_year_label} · Date
            référence ({detail.school_timezone}) : {detail.reference_date}
          </p>
        </div>
        {canRecordForStudent && (
          <Button type="button" onClick={() => setRecordModalState({ open: true })}>
            Enregistrer un paiement
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {detail.reserved_to_direction && <OwnChildNotice detail={detail} />}
        {detail.is_year_archived && (
          <Alert variant="warning">
            Année scolaire archivée : les encaissements et annulations sont bloqués.
          </Alert>
        )}

        {!detail.has_fee_config ? (
          <Alert variant="info">
            La pension de la classe {detail.classroom_name} n’est pas encore configurée pour l’année{' '}
            {detail.academic_year_label}.
          </Alert>
        ) : (
          <>
            {detail.reserved_to_direction ? (
              <OwnChildBalance detail={detail} />
            ) : (
              <SummaryStrip
                framed
                items={[
                  { label: 'Total dû', value: formatMoney(detail.total_due) },
                  { label: 'Total payé', value: formatMoney(detail.total_paid) },
                  {
                    label: 'Reste à payer',
                    value: (
                      <span className="text-[var(--color-danger)]">
                        {formatMoney(detail.total_remaining)}
                      </span>
                    ),
                  },
                ]}
              />
            )}

            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="group"
              aria-label="Tableau défilant"
            >
              <table className="w-full text-sm text-left">
                <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                  <tr>
                    <th scope="col" className="py-2 pr-3">
                      Tranche
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Échéance
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Dû
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Payé
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Reste
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Statut
                    </th>
                    {canWritePayment && (
                      <th scope="col" className="py-2 text-right">
                        Action
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-ruling)]">
                  {detail.installments.map((inst) => (
                    <tr key={inst.id}>
                      <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--color-text)]">
                        {inst.label}
                      </th>
                      <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                        {formatDateFr(inst.due_date)}
                      </td>
                      <td className="py-2.5 pr-3 text-right">{formatMoney(inst.amount)}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-700 font-medium">
                        {formatMoney(inst.paid_amount)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold">
                        {formatMoney(inst.remaining_amount)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <InstallmentStatusBadge status={inst.status} />
                      </td>
                      {canWritePayment && (
                        <td className="py-2.5 text-right">
                          {!detail.is_year_archived && inst.remaining_amount > 0 && (
                            <button
                              type="button"
                              className="text-action text-[var(--color-primary)]"
                              onClick={() =>
                                setRecordModalState({
                                  open: true,
                                  installmentId: inst.id,
                                })
                              }
                            >
                              Encaisser
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
