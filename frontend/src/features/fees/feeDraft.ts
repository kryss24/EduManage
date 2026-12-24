import type { FeeClassroomOverviewDto } from '../../api/types/fees'

export interface EditableInstallment {
  key: string
  label: string
  amount: string
  due_date: string
}

export interface FeeDraftState {
  totalAmountRaw: string
  installments: EditableInstallment[]
}

function createDefaultInstallments(defaultYearLabel: string): EditableInstallment[] {
  const startYear = Number(/^\d{4}/.exec(defaultYearLabel)?.[0] ?? '2025')
  const nextYear = startYear + 1
  return [
    { key: 'i-1', label: 'Inscription', amount: '50000', due_date: `${startYear}-09-15` },
    { key: 'i-2', label: 'Tranche 1', amount: '50000', due_date: `${startYear}-11-15` },
    { key: 'i-3', label: 'Tranche 2', amount: '50000', due_date: `${nextYear}-02-15` },
  ]
}

export function buildInitialDraft(
  classroom: FeeClassroomOverviewDto | undefined,
  yearLabel: string,
): FeeDraftState {
  if (classroom?.config) {
    return {
      totalAmountRaw: String(classroom.config.total_amount),
      installments: classroom.config.installments.map((inst, idx) => ({
        key: inst.id || `inst-${idx}`,
        label: inst.label,
        amount: String(inst.amount),
        due_date: inst.due_date,
      })),
    }
  }
  return {
    totalAmountRaw: '150000',
    installments: createDefaultInstallments(yearLabel),
  }
}
