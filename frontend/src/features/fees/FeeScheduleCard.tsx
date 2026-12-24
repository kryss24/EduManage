import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui'
import { formatDateFr, formatMoney } from '../../utils/formatters'
import type { FeeEditor } from './useFeeEditor'

interface FeeScheduleCardProps {
  editor: FeeEditor
}

export function FeeScheduleCard({ editor }: FeeScheduleCardProps) {
  return (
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
              {editor.installments.map((inst, idx) => {
                const amt = editor.installmentAmounts[idx]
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
                  {formatMoney(editor.installmentsSum)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
