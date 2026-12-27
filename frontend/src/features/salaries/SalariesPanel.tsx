import { useState } from 'react'
import type { SalaryPaymentDto, SalaryPaymentStatus, TeacherSalarySummaryDto } from '../../api/types/salaries'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, SummaryStrip } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { usePaySalaryMutation, useSalaryPaymentsQuery, useTeacherSalariesQuery } from './hooks'
import { TeacherSalaryHistoryModal } from './TeacherSalaryHistoryModal'
import { useSalaryPayment } from './useSalaryPayment'
import { SalariesFilters } from './SalariesFilters'
import { SalariesTeachersCard } from './SalariesTeachersCard'
import { SalariesHistoryCard } from './SalariesHistoryCard'
import { PaySalaryModal } from './PaySalaryModal'
import { CancelSalaryModal } from './CancelSalaryModal'

export function SalariesPanel() {
  const { permissions } = useAuth()
  const canPaySalary = hasFeatureAccess(permissions, 'teacher_salaries', 'E')
  const canCancelSalary = hasFeatureAccess(permissions, 'teacher_salaries', 'A')

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [statusFilter, setStatusFilter] = useState<'' | SalaryPaymentStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyTarget, setHistoryTarget] = useState<TeacherSalarySummaryDto | null>(null)
  const [cancelTarget, setCancelTarget] = useState<SalaryPaymentDto | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const teachersQuery = useTeacherSalariesQuery({
    month,
    status: statusFilter || undefined,
    search: search.trim() || undefined,
    page,
    page_size: 12,
  })
  const historyQuery = useSalaryPaymentsQuery({
    month,
    page: historyPage,
    page_size: 10,
  })
  const payMutation = usePaySalaryMutation()

  const data = teachersQuery.data
  const teachers = data?.results ?? []
  const historyRows = historyQuery.data?.results ?? []
  const payment = useSalaryPayment({ month, payMutation, setFeedback })

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <SummaryStrip
        framed
        items={[
          {
            label: 'Masse salariale configurée',
            value: data ? formatMoney(data.total_monthly_payroll) : '—',
            note: `Mois ciblé : ${month}`,
          },
          {
            label: 'Salaires versés ce mois',
            value: data ? formatMoney(data.paid_total_for_month) : '—',
            note: data ? `${data.paid_count} enseignant(s) payé(s)` : '—',
          },
          {
            label: 'En attente de versement',
            value: data ? data.unpaid_count : '—',
            note: `Enseignants non encore réglés pour ${month}`,
          },
        ]}
      />

      <SalariesFilters
        month={month}
        setMonth={setMonth}
        setPage={setPage}
        setHistoryPage={setHistoryPage}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        search={search}
        setSearch={setSearch}
      />

      <SalariesTeachersCard
        data={data}
        teachersQuery={teachersQuery}
        teachers={teachers}
        month={month}
        setHistoryTarget={setHistoryTarget}
        canPaySalary={canPaySalary}
        payment={payment}
        page={page}
        setPage={setPage}
      />

      <SalariesHistoryCard
        historyQuery={historyQuery}
        historyRows={historyRows}
        historyPage={historyPage}
        setHistoryPage={setHistoryPage}
        onCancel={canCancelSalary ? setCancelTarget : undefined}
      />

      {cancelTarget && (
        <CancelSalaryModal
          payment={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onDone={(message) => {
            setCancelTarget(null)
            setFeedback(message)
          }}
        />
      )}

      {historyTarget && (
        <TeacherSalaryHistoryModal teacher={historyTarget} onClose={() => setHistoryTarget(null)} />
      )}

      <PaySalaryModal payment={payment} payMutation={payMutation} />
    </div>
  )
}
