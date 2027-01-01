import type { HourDto } from '../../api/types/payroll'

/** Cours passé d'un vacataire ; `salary` : versement qui l'a réglé, il ne change plus. */
export type MockHourRecord = Omit<HourDto, 'is_paid' | 'cause_label' | 'correction'> & {
  school: string
  teacher: string
  classroom: string
  salary: string | null
  correction: { minutes: number; rate: number; reason: string; salary: string | null } | null
}

export interface MockDeductionRecord {
  teacher: string
  month: string
  amount: number
  reason: string
}

export interface MockPayroll {
  hours: MockHourRecord[]
  deductions: MockDeductionRecord[]
}
