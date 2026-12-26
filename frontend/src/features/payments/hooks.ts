import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as paymentsApi from '../../api/resources/payments'
import type { CancelPaymentInput, RecordPaymentInput } from '../../api/types/payments'
import { useAuth } from '../../auth'

export function usePaymentSummaryQuery(
  params: paymentsApi.PaymentSummaryParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.payments.summary(effectiveSchoolId, { ...params }),
    queryFn: () => paymentsApi.getPaymentSummary(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function usePaymentsQuery(params: paymentsApi.ListPaymentsParams = {}, enabled = true) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.payments.list(effectiveSchoolId, { ...params }),
    queryFn: () => paymentsApi.listPayments(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useStudentTuitionsQuery(
  params: paymentsApi.ListStudentTuitionsParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.payments.students(effectiveSchoolId, { ...params }),
    queryFn: () => paymentsApi.listStudentTuitions(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useStudentTuitionStatusQuery(
  studentId: string | undefined,
  academicYearId?: string,
  enabled = true,
  /** École de l'enfant, pour un parent qui en a plusieurs. */
  childSchoolId?: string,
) {
  const { effectiveSchoolId: ownSchoolId } = useAuth()
  const effectiveSchoolId = childSchoolId ?? ownSchoolId
  return useQuery({
    queryKey: queryKeys.payments.studentStatus(effectiveSchoolId, studentId ?? '', academicYearId),
    queryFn: () => paymentsApi.getStudentTuitionStatus(studentId!, academicYearId, childSchoolId),
    enabled: Boolean(effectiveSchoolId && studentId) && enabled,
  })
}

export function usePaymentDetailQuery(
  paymentId: string | undefined,
  enabled = true,
  childSchoolId?: string,
) {
  const { effectiveSchoolId: ownSchoolId } = useAuth()
  const effectiveSchoolId = childSchoolId ?? ownSchoolId
  return useQuery({
    queryKey: queryKeys.payments.detail(effectiveSchoolId, paymentId ?? ''),
    queryFn: () => paymentsApi.getPaymentDetail(paymentId!, childSchoolId),
    enabled: Boolean(effectiveSchoolId && paymentId) && enabled,
  })
}

export function usePaymentMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()

  const invalidateFinance = () => {
    const scope = effectiveSchoolId ?? 'no-school'
    void queryClient.invalidateQueries({ queryKey: ['school', scope, 'payments'] })
    void queryClient.invalidateQueries({ queryKey: ['school', scope, 'fees'] })
  }

  const recordPayment = useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: RecordPaymentInput
      idempotencyKey: string
    }) => paymentsApi.recordPayment(payload, idempotencyKey),
    onSuccess: invalidateFinance,
  })

  const cancelPayment = useMutation({
    mutationFn: ({
      paymentId,
      payload,
    }: {
      paymentId: string
      payload: CancelPaymentInput
    }) => paymentsApi.cancelPayment(paymentId, payload),
    onSuccess: invalidateFinance,
  })

  return { recordPayment, cancelPayment }
}
