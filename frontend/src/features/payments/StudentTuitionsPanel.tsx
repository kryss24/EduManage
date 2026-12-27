import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PaymentTransactionDto, StudentTuitionStatus } from '../../api/types/payments'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Card, CardContent, EmptyState } from '../../components/ui'
import { useStudentTuitionsQuery, useStudentTuitionStatusQuery } from './hooks'
import { CancelPaymentModal, RecordPaymentModal } from './PaymentActionModals'
import { ReceiptModal } from './ReceiptModal'
import { TuitionFilters } from './TuitionFilters'
import { TuitionStudentList } from './TuitionStudentList'
import { TuitionDetailCard } from './TuitionDetailCard'
import { TuitionPaymentsCard } from './TuitionPaymentsCard'

export function StudentTuitionsPanel({ initialStudentId = '' }: { initialStudentId?: string }) {
  const { permissions } = useAuth()
  const canWrite = hasFeatureAccess(permissions, 'tuition_payments', 'E')
  const canAdminPayments = hasFeatureAccess(permissions, 'tuition_payments', 'A')

  const [yearId, setYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | StudentTuitionStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId)

  const [recordModalState, setRecordModalState] = useState<{
    open: boolean
    installmentId?: string
  }>({ open: false })
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<PaymentTransactionDto | null>(null)

  const listQuery = useStudentTuitionsQuery({
    page,
    page_size: 10,
    academic_year: yearId || undefined,
    classroom: classroomId || undefined,
    status: statusFilter || undefined,
    search: search.trim() || undefined,
  })

  const studentsData = listQuery.data
  const effectiveYearId = yearId || studentsData?.academic_year || ''
  const students = studentsData?.results ?? []
  const activeStudentId = selectedStudentId || students[0]?.student || ''

  const detailQuery = useStudentTuitionStatusQuery(
    activeStudentId || undefined,
    effectiveYearId || undefined,
    Boolean(activeStudentId),
  )
  const detail = detailQuery.data
  const canWritePayment = canWrite && !detail?.reserved_to_direction

  const canRecordForStudent = Boolean(
    canWritePayment &&
    detail &&
    detail.has_fee_config &&
    !detail.is_year_archived &&
    detail.total_remaining > 0,
  )

  return (
    <div className="space-y-6">
      <TuitionFilters
        effectiveYearId={effectiveYearId}
        setYearId={setYearId}
        setClassroomId={setClassroomId}
        setPage={setPage}
        studentsData={studentsData}
        classroomId={classroomId}
        setSelectedStudentId={setSelectedStudentId}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        search={search}
        setSearch={setSearch}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <TuitionStudentList
          studentsData={studentsData}
          listQuery={listQuery}
          students={students}
          activeStudentId={activeStudentId}
          setSelectedStudentId={setSelectedStudentId}
          page={page}
          setPage={setPage}
        />

        <div className="lg:col-span-8 space-y-4">
          {detailQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(detailQuery.error)}</Alert>
          ) : detailQuery.isLoading ? (
            <Card>
              <CardContent className="p-6">
                <p className="text-sm text-[var(--color-text-muted)]" role="status">
                  Chargement de la fiche pension...
                </p>
              </CardContent>
            </Card>
          ) : !detail ? (
            <EmptyState
              title="Sélectionnez un élève"
              description="Choisissez un élève dans la liste pour consulter ses tranches et encaisser un paiement."
            />
          ) : (
            <>
              <TuitionDetailCard
                detail={detail}
                canRecordForStudent={canRecordForStudent}
                setRecordModalState={setRecordModalState}
                canWritePayment={canWritePayment}
              />

              <TuitionPaymentsCard
                detail={detail}
                setReceiptPaymentId={setReceiptPaymentId}
                canAdminPayments={canAdminPayments}
                setCancelTarget={setCancelTarget}
              />
            </>
          )}
        </div>
      </div>

      {detail && (
        <RecordPaymentModal
          isOpen={recordModalState.open}
          studentId={detail.student}
          studentName={`${detail.first_name} ${detail.last_name}`}
          installments={detail.installments}
          initialInstallmentId={recordModalState.installmentId}
          onClose={() => setRecordModalState({ open: false })}
          onOpenReceipt={(paymentId) => setReceiptPaymentId(paymentId)}
        />
      )}

      <ReceiptModal paymentId={receiptPaymentId} onClose={() => setReceiptPaymentId(null)} />
      <CancelPaymentModal payment={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  )
}
