import type { UseMutationResult } from '@tanstack/react-query'
import { useState, useRef, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { ApiError } from '../../api/client'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { PaymentMethod } from '../../api/types/payments'
import type {
  TeacherSalarySummaryDto,
  SalaryPaymentDto,
  PaySalaryInput,
} from '../../api/types/salaries'
import { formatMoney } from '../../utils/formatters'
import { usePayslipQuery } from '../payroll/hooks'
import { createIdempotencyKey } from '../../utils/idempotencyKey'

/** La direction a décidé entre-temps : le calcul est relu et le versement est nouveau. */
const HOURS_CHANGED = new Set(['amount_changed', 'hours_pending', 'nothing_to_pay'])

interface SalaryPaymentParams {
  month: string
  payMutation: UseMutationResult<
    SalaryPaymentDto,
    Error,
    { payload: PaySalaryInput; idempotencyKey: string },
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
}

/** Saisie et envoi du versement d’un salaire. */
export function useSalaryPayment({ month, payMutation, setFeedback }: SalaryPaymentParams) {
  const [payTarget, setPayTarget] = useState<TeacherSalarySummaryDto | null>(null)
  const [payMonth, setPayMonth] = useState('')
  /** Vide tant que personne ne l'a changé : le montant proposé vient du serveur. */
  const [typedAmount, setTypedAmount] = useState<string | null>(null)
  const [payMethod, setPayMethod] = useState<PaymentMethod>('BANK_TRANSFER')
  const [payNote, setPayNote] = useState('')
  const [payError, setPayError] = useState<string | null>(null)
  const [payFieldErrors, setPayFieldErrors] = useState<Record<string, string>>({})

  const lockRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)
  /** Une saisie modifiée est un nouvel enregistrement : elle doit porter une nouvelle clé. */
  const forgetKey = () => {
    idempotencyKeyRef.current = null
  }

  const openPayModal = (teacher: TeacherSalarySummaryDto) => {
    setPayTarget(teacher)
    setPayMonth(month)
    setTypedAmount(null)
    setPayMethod('BANK_TRANSFER')
    setPayNote(`Salaire ${month}`)
    setPayError(null)
    setPayFieldErrors({})
    idempotencyKeyRef.current = null
    lockRef.current = false
  }

  const closePayModal = () => {
    setPayTarget(null)
    setPayError(null)
    setPayFieldErrors({})
    idempotencyKeyRef.current = null
    lockRef.current = false
  }

  const payslip = usePayslipQuery(
    payTarget?.teacher ?? '',
    payMonth,
    Boolean(payTarget) && /^\d{4}-\d{2}$/.test(payMonth),
  )
  const slip = payslip.data
  const proposed = slip ? slip.total : (payTarget?.monthly_salary ?? null)
  const payAmountRaw = (slip?.is_hourly ? null : typedAmount) ?? proposed?.toString() ?? ''

  const parsedAmount = /^\d+$/.test(payAmountRaw.trim()) ? Number(payAmountRaw.trim()) : NaN
  const isAmountValid = Number.isInteger(parsedAmount) && parsedAmount > 0
  const canPay = isAmountValid && !payslip.isLoading && !slip?.pending_minutes

  const handlePaySubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!payTarget || lockRef.current || payMutation.isPending) return
    setPayError(null)
    setPayFieldErrors({})

    if (!canPay) {
      setPayFieldErrors({ amount: 'Saisissez un montant entier positif en FCFA.' })
      return
    }
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey()
    }

    lockRef.current = true
    try {
      const created = await payMutation.mutateAsync({
        payload: {
          teacher: payTarget.teacher,
          month: payMonth || month,
          amount: parsedAmount,
          payment_method: payMethod,
          note: payNote.trim() || undefined,
        },
        idempotencyKey: idempotencyKeyRef.current,
      })
      setFeedback(
        `Salaire payé pour ${created.teacher_name} (${created.month}) — Référence ${created.reference} (${formatMoney(created.amount)}).`,
      )
      closePayModal()
    } catch (err) {
      setPayFieldErrors(extractFieldErrors(err))
      setPayError(getHumanErrorMessage(err))
      if (err instanceof ApiError && HOURS_CHANGED.has(err.code ?? '')) {
        forgetKey()
        void payslip.refetch()
      }
    } finally {
      lockRef.current = false
    }
  }

  return {
    openPayModal,
    payTarget,
    closePayModal,
    handlePaySubmit,
    payError,
    payMonth,
    setPayMonth,
    forgetKey,
    payFieldErrors,
    payAmountRaw,
    setPayAmountRaw: setTypedAmount,
    payslip,
    payMethod,
    setPayMethod,
    payNote,
    setPayNote,
    canPay,
  }
}

export type SalaryPayment = ReturnType<typeof useSalaryPayment>
