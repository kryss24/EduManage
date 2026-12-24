import { useMemo, useState, useRef, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type {
  PaymentMethod,
  PaymentTransactionDto,
  PaymentInstallmentStatusDto,
} from '../../api/types/payments'
import { formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import { usePaymentMutations } from './hooks'
import { createIdempotencyKey } from '../../utils/idempotencyKey'

interface RecordPaymentParams {
  installments: PaymentInstallmentStatusDto[]
  initialInstallmentId: string | undefined
  onClose: () => void
  studentId: string
}

/** Saisie et envoi d’un encaissement. */
export function useRecordPayment({
  installments,
  initialInstallmentId,
  onClose,
  studentId,
}: RecordPaymentParams) {
  const { recordPayment } = usePaymentMutations()

  const payableInstallments = useMemo(
    () => installments.filter((i) => i.remaining_amount > 0),
    [installments],
  )

  const [selectedInstallmentId, setSelectedInstallmentId] = useState('')
  const [amountRaw, setAmountRaw] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null)
  const { data: settings } = useSchoolSettingsQuery()
  const acceptedMethods =
    settings?.accepted_payment_methods ?? (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[])
  const effectiveMethod = paymentMethod ?? acceptedMethods[0]!
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [createdPayment, setCreatedPayment] = useState<PaymentTransactionDto | null>(null)

  const submitLockRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)
  /** Une saisie modifiée est un nouvel enregistrement : elle doit porter une nouvelle clé. */
  const forgetKey = () => {
    idempotencyKeyRef.current = null
  }

  const effectiveInstallmentId =
    (selectedInstallmentId &&
      payableInstallments.some((i) => i.id === selectedInstallmentId) &&
      selectedInstallmentId) ||
    (initialInstallmentId &&
      payableInstallments.some((i) => i.id === initialInstallmentId) &&
      initialInstallmentId) ||
    payableInstallments[0]?.id ||
    ''

  const activeInstallment = payableInstallments.find((i) => i.id === effectiveInstallmentId)
  const maxRemaining = activeInstallment?.remaining_amount ?? 0

  const parsedAmount = /^\d+$/.test(amountRaw.trim()) ? Number(amountRaw.trim()) : NaN
  const isAmountValid =
    Number.isInteger(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxRemaining

  const resetAndClose = () => {
    setSelectedInstallmentId('')
    setAmountRaw('')
    setPaymentMethod(null)
    setNote('')
    setFormError(null)
    setFieldErrors({})
    setCreatedPayment(null)
    idempotencyKeyRef.current = null
    submitLockRef.current = false
    onClose()
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || recordPayment.isPending) return
    setFormError(null)
    setFieldErrors({})

    if (!activeInstallment) {
      setFormError('Aucune tranche à payer disponible.')
      return
    }
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setFieldErrors({ amount: 'Saisissez un montant entier strictement positif en FCFA.' })
      return
    }
    if (parsedAmount > maxRemaining) {
      setFieldErrors({
        amount: `Le montant dépasse le reste à payer sur cette tranche (${formatMoney(maxRemaining)}).`,
      })
      return
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey('pay')
    }

    submitLockRef.current = true
    try {
      const payment = await recordPayment.mutateAsync({
        payload: {
          student: studentId,
          installment: activeInstallment.id,
          amount: parsedAmount,
          payment_method: effectiveMethod,
          note: note.trim() || undefined,
        },
        idempotencyKey: idempotencyKeyRef.current,
      })
      setCreatedPayment(payment)
      idempotencyKeyRef.current = null
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    } finally {
      submitLockRef.current = false
    }
  }

  return {
    resetAndClose,
    createdPayment,
    handleSubmit,
    formError,
    effectiveInstallmentId,
    setSelectedInstallmentId,
    forgetKey,
    payableInstallments,
    activeInstallment,
    maxRemaining,
    amountRaw,
    setAmountRaw,
    setFieldErrors,
    fieldErrors,
    parsedAmount,
    effectiveMethod,
    setPaymentMethod,
    acceptedMethods,
    note,
    setNote,
    recordPayment,
    isAmountValid,
  }
}

export type RecordPayment = ReturnType<typeof useRecordPayment>
