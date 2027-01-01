import type { SchoolSettingsValues } from '../api/types/schoolSettings'
import { DEFAULT_APPRECIATION_BANDS } from '../utils/gradeCalculations'
import { mockDb } from './db'

const DEFAULTS: SchoolSettingsValues = {
  address: '',
  phone: '',
  email: '',
  head_name: '',
  head_title: 'Directeur',
  default_class_capacity: null,
  pass_threshold: 10,
  grade_step: 0.25,
  appreciation_bands: DEFAULT_APPRECIATION_BANDS,
  accepted_payment_methods: ['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CHECK'],
  overdue_grace_days: 0,
  receipt_footer: '',
  parents_see_rank: true,
  parents_see_class_average: true,
  parents_can_write: true,
  roll_call_mode: 'HALF_DAY',
  afternoon_starts_at: '12:00',
  late_after_minutes: 10,
  check_in_enabled: false,
  check_in_mode: 'HALF_DAY',
  check_in_opens_before: 10,
  check_in_late_after: 15,
  absence_alerts: true,
  check_missing_check_in: true,
  check_missing_roll_call: true,
  check_wrong_room: true,
  check_left_during_day: true,
  check_phone_clock: true,
  check_repeated_absences: true,
  repeated_absence_hours: 10,
  uncounted_after_minutes: 60,
  suggest_deductions: false,
}

export function getMockSchoolSettings(schoolId: string) {
  return {
    ...DEFAULTS,
    updated_at: '2025-08-15T09:00:00Z',
    ...mockDb.schoolSettings.get(schoolId),
  }
}

/** Barème d'une classe pour une séquence : celui du jour de la publication si elle a eu lieu. */
export function bandsFor(schoolId: string, classroom: string, sequence: string) {
  const workflow = mockDb.gradeWorkflows.find(
    (w) => w.school === schoolId && w.classroom === classroom && w.sequence === sequence,
  )
  if (workflow?.status !== 'PUBLISHED') return getMockSchoolSettings(schoolId).appreciation_bands
  // Publications de départ : faites avec le barème d'origine
  return workflow.published_bands ?? DEFAULTS.appreciation_bands
}
