import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherSalariesResponseDto, TeacherSalarySummaryDto } from '../../api/types/salaries'
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Alert,
  EmptyState,
  StatusText,
  Button,
  PaginationBar,
} from '../../components/ui'
import { SECTION_LABELS, formatMoney } from '../../utils/formatters'
import type { SalaryPayment } from './useSalaryPayment'

interface SalariesTeachersCardProps {
  data: TeacherSalariesResponseDto | undefined
  teachersQuery: UseQueryResult<TeacherSalariesResponseDto, Error>
  teachers: TeacherSalarySummaryDto[]
  month: string
  setHistoryTarget: Dispatch<SetStateAction<TeacherSalarySummaryDto | null>>
  canPaySalary: boolean
  payment: SalaryPayment
  page: number
  setPage: Dispatch<SetStateAction<number>>
}

/** Salaire fixe, ou taux d'un vacataire. */
function baseSalary({ contract_type, hourly_rate, monthly_salary }: TeacherSalarySummaryDto) {
  if (contract_type === 'HOURLY' && hourly_rate !== null) return `${formatMoney(hourly_rate)} l’heure`
  return monthly_salary === null ? 'Non défini' : formatMoney(monthly_salary)
}

export function SalariesTeachersCard({
  data,
  teachersQuery,
  teachers,
  month,
  setHistoryTarget,
  canPaySalary,
  payment,
  page,
  setPage,
}: SalariesTeachersCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>État des salaires ({data?.count ?? 0})</CardTitle>
      </CardHeader>
      <CardContent>
        {teachersQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(teachersQuery.error)}</Alert>
        ) : teachersQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des salaires enseignants...
          </p>
        ) : teachers.length === 0 ? (
          <EmptyState
            title="Aucun enseignant trouvé"
            description="Aucun enseignant ne correspond aux filtres sélectionnés."
          />
        ) : (
          <>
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
                      Enseignant
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Section
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Salaire mensuel
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Statut ({month})
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Référence
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-ruling)]">
                  {teachers.map((t) => (
                    <tr key={t.teacher}>
                      <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--color-text)]">
                        <div>
                          {t.first_name} {t.last_name}
                        </div>
                        <div className="text-xs font-normal text-[var(--color-text-muted)]">
                          {t.email}
                        </div>
                      </th>
                      <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                        {SECTION_LABELS[t.language_section]}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold">
                        {baseSalary(t)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusText tone={t.month_status === 'PAID' ? 'success' : 'warning'}>
                          {t.month_status === 'PAID' ? 'Payé' : 'Non payé'}
                        </StatusText>
                      </td>
                      <td className="py-2.5 pr-3 text-xs font-mono text-[var(--color-text-muted)]">
                        {t.latest_payment?.reference ?? '—'}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          aria-label={`Historique de ${t.first_name} ${t.last_name}`}
                          className="mr-3 py-1 text-sm font-medium text-[var(--color-action)] hover:underline"
                          onClick={() => setHistoryTarget(t)}
                        >
                          Historique
                        </button>
                        {canPaySalary && t.month_status === 'UNPAID' && (
                          <Button type="button" size="sm" onClick={() => payment.openPayModal(t)}>
                            Payer le salaire
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={page}
              totalCount={data?.count ?? 0}
              pageSize={12}
              hasNext={Boolean(data?.next)}
              hasPrevious={Boolean(data?.previous)}
              onPageChange={setPage}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
