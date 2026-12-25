import type { UseMutationResult } from '@tanstack/react-query'
import { useState, useRef, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { PaymentMethod } from '../../api/types/payments'
import type {
  TeacherSalarySummaryDto,
  SalaryPaymentDto,
  PaySalaryInput,
} from '../../api/types/salaries'
import { formatMoney } from '../../utils/formatters'
import { createIdempotencyKey } from '../../utils/idempotencyKey'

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
  const [payAmountRaw, setPayAmountRaw] = useState('')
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
    setPayAmountRaw(teacher.monthly_salary ? String(teacher.monthly_salary) : '')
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

  const parsedAmount = /^\d+$/.test(payAmountRaw.trim()) ? Number(payAmountRaw.trim()) : NaN
  const isAmountValid = Number.isInteger(parsedAmount) && parsedAmount > 0

  const handlePaySubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!payTarget || lockRef.current || payMutation.isPending) return
    setPayError(null)
    setPayFieldErrors({})

    if (!isAmountValid) {
      setPayFieldErrors({ amount: 'Saisissez un montant entier positif en FCFA.' })
      return
    }
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey('sal')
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
    setPayAmountRaw,
    payMethod,
    setPayMethod,
    payNote,
    setPayNote,
    isAmountValid,
  }
}

export type SalaryPayment = ReturnType<typeof useSalaryPayment>
