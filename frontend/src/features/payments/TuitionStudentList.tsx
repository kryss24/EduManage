import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PaymentStudentsResponseDto, StudentTuitionSummaryDto } from '../../api/types/payments'
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Alert,
  EmptyState,
  PaginationBar,
} from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { StudentTuitionStatusBadge } from './PaymentStatusBadges'

interface TuitionStudentListProps {
  studentsData: PaymentStudentsResponseDto | undefined
  listQuery: UseQueryResult<PaymentStudentsResponseDto, Error>
  students: StudentTuitionSummaryDto[]
  activeStudentId: string
  setSelectedStudentId: Dispatch<SetStateAction<string>>
  page: number
  setPage: Dispatch<SetStateAction<number>>
}

export function TuitionStudentList({
  studentsData,
  listQuery,
  students,
  activeStudentId,
  setSelectedStudentId,
  page,
  setPage,
}: TuitionStudentListProps) {
  return (
    <Card className="lg:col-span-4">
      <CardHeader>
        <CardTitle>Élèves ({studentsData?.count ?? 0})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {listQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(listQuery.error)}</Alert>
        ) : listQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des élèves...
          </p>
        ) : students.length === 0 ? (
          <EmptyState
            title="Aucun élève trouvé"
            description="Ajustez vos filtres ou la recherche par nom/matricule."
          />
        ) : (
          <>
            <ul className="divide-y divide-[var(--color-border)]">
              {students.map((st) => {
                const isSelected = st.student === activeStudentId
                return (
                  <li key={st.student} className="py-2 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setSelectedStudentId(st.student)}
                      className={`w-full text-left rounded-lg px-3 py-2.5 border transition-colors ${
                        isSelected
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/40'
                          : 'border-transparent hover:bg-[var(--color-surface-muted)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[var(--color-text)]">
                          {st.last_name} {st.first_name}
                        </span>
                        <StudentTuitionStatusBadge status={st.overall_status} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-1 text-xs text-[var(--color-text-muted)]">
                        <span>
                          {st.matricule} · {st.classroom_name}
                        </span>
                        <span>
                          Reste :{' '}
                          <strong className="text-[var(--color-text)]">
                            {st.has_fee_config ? formatMoney(st.total_remaining) : '—'}
                          </strong>
                        </span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
            <PaginationBar
              page={page}
              totalCount={studentsData?.count ?? 0}
              pageSize={10}
              hasNext={Boolean(studentsData?.next)}
              hasPrevious={Boolean(studentsData?.previous)}
              onPageChange={setPage}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
