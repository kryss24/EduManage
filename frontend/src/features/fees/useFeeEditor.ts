import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type FormEvent, type Dispatch, type SetStateAction } from 'react'
import { extractListErrors, getHumanErrorMessage } from '../../api/errors'
import type {
  FeeInstallmentInput,
  FeeClassroomOverviewDto,
  FeeYearSummaryDto,
  FeeConfigDto,
  FeeConfigUpsertInput,
} from '../../api/types/fees'
import { buildInitialDraft, type FeeDraftState } from './feeDraft'

interface FeeEditorParams {
  selectedClassroom: FeeClassroomOverviewDto | undefined
  currentYear: FeeYearSummaryDto | undefined
  editable: boolean
  setFeedback: Dispatch<SetStateAction<string | null>>
  upsertConfig: UseMutationResult<
    FeeConfigDto,
    Error,
    { classroomId: string; payload: FeeConfigUpsertInput },
    unknown
  >
}

/** Brouillon du barème d’une classe : montants, tranches et enregistrement. */
export function useFeeEditor({
  selectedClassroom,
  currentYear,
  editable,
  setFeedback,
  upsertConfig,
}: FeeEditorParams) {
  const [draftsByClassroom, setDraftsByClassroom] = useState<Record<string, FeeDraftState>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const activeDraftKey = selectedClassroom?.classroom ?? ''
  const activeDraft =
    (activeDraftKey ? draftsByClassroom[activeDraftKey] : undefined) ??
    buildInitialDraft(selectedClassroom, currentYear?.label ?? '2025-2026')

  const totalAmountRaw = activeDraft.totalAmountRaw
  const installments = activeDraft.installments

  const updateActiveDraft = (updater: (prev: FeeDraftState) => FeeDraftState) => {
    if (!activeDraftKey) return
    setDraftsByClassroom((prev) => ({
      ...prev,
      [activeDraftKey]: updater(
        prev[activeDraftKey] ??
          buildInitialDraft(selectedClassroom, currentYear?.label ?? '2025-2026'),
      ),
    }))
  }

  const parsedTotal = /^\d+$/.test(totalAmountRaw.trim()) ? Number(totalAmountRaw.trim()) : NaN
  const isTotalValid = Number.isInteger(parsedTotal) && parsedTotal > 0

  const installmentAmounts = installments.map((inst) => {
    const raw = inst.amount.trim()
    const num = /^\d+$/.test(raw) ? Number(raw) : NaN
    return Number.isInteger(num) && num > 0 ? num : null
  })
  const installmentsSum = installmentAmounts.reduce<number>((acc, val) => acc + (val ?? 0), 0)
  const allInstallmentsValid =
    installments.length > 0 &&
    installments.every(
      (inst, idx) =>
        inst.label.trim().length > 0 &&
        installmentAmounts[idx] !== null &&
        /^\d{4}-\d{2}-\d{2}$/.test(inst.due_date),
    )

  const diff = isTotalValid ? parsedTotal - installmentsSum : 0
  const isBalanced = isTotalValid && allInstallmentsValid && diff === 0

  const handleAddInstallment = () => {
    updateActiveDraft((prev) => ({
      ...prev,
      installments: [
        ...prev.installments,
        {
          key: `new-${Date.now()}-${prev.installments.length}`,
          label: `Tranche ${prev.installments.length}`,
          amount: diff > 0 ? String(diff) : '0',
          due_date: prev.installments[prev.installments.length - 1]?.due_date ?? '2026-03-15',
        },
      ],
    }))
  }

  const handleRemoveInstallment = (key: string) => {
    updateActiveDraft((prev) => ({
      ...prev,
      installments:
        prev.installments.length <= 1
          ? prev.installments
          : prev.installments.filter((item) => item.key !== key),
    }))
  }

  const handleDistributeEvenly = () => {
    if (!isTotalValid || installments.length === 0) return
    const count = installments.length
    const base = Math.floor(parsedTotal / count)
    let remainder = parsedTotal - base * count
    updateActiveDraft((prev) => ({
      ...prev,
      installments: prev.installments.map((item) => {
        const extra = remainder > 0 ? 1 : 0
        if (remainder > 0) remainder -= 1
        return { ...item, amount: String(base + extra) }
      }),
    }))
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedClassroom || !editable || !isBalanced) return
    setFormError(null)
    setFeedback(null)

    const payloadInstallments: FeeInstallmentInput[] = installments.map((inst) => ({
      label: inst.label.trim(),
      amount: Number(inst.amount.trim()),
      due_date: inst.due_date,
    }))

    try {
      await upsertConfig.mutateAsync({
        classroomId: selectedClassroom.classroom,
        payload: {
          total_amount: parsedTotal,
          installments: payloadInstallments,
        },
      })
      setDraftsByClassroom((prev) => {
        const next = { ...prev }
        delete next[selectedClassroom.classroom]
        return next
      })
      setFeedback(
        `La configuration de pension pour ${selectedClassroom.classroom_name} a été enregistrée.`,
      )
    } catch (err) {
      setFormError(extractListErrors(err, 'installments').join('\n') || getHumanErrorMessage(err))
    }
  }

  return {
    setDraftsByClassroom,
    setFormError,
    handleSave,
    formError,
    totalAmountRaw,
    updateActiveDraft,
    isTotalValid,
    handleDistributeEvenly,
    installments,
    handleAddInstallment,
    handleRemoveInstallment,
    diff,
    allInstallmentsValid,
    installmentsSum,
    parsedTotal,
    isBalanced,
    installmentAmounts,
  }
}

export type FeeEditor = ReturnType<typeof useFeeEditor>
