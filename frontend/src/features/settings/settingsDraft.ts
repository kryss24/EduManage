import type {
  SchoolSettingsDto,
  SchoolSettingsInput,
  SchoolSettingsValues,
} from '../../api/types/schoolSettings'
import { formatGradeNumber } from '../../utils/gradeCalculations'

type NumericKey =
  | 'default_class_capacity'
  | 'pass_threshold'
  | 'overdue_grace_days'
  | 'late_after_minutes'
  | 'check_in_opens_before'
  | 'check_in_late_after'
  | 'repeated_absence_hours'
  | 'uncounted_after_minutes'

/** Copie en cours de modification : les nombres restent du texte jusqu'à l'enregistrement. */
export type SettingsDraft = Omit<SchoolSettingsValues, NumericKey | 'appreciation_bands'> &
  Record<NumericKey, string> & { appreciation_bands: { min: string; label: string }[] }

export type SettingsKey = keyof SettingsDraft

export type RulesTab =
  | 'school'
  | 'grades'
  | 'payments'
  | 'parents'
  | 'attendance'
  | 'check-in'
  | 'checks'
  | 'hours'

/** Onglet où se trouve chaque réglage, pour y conduire en cas d'erreur. */
export const TAB_OF_SETTING: Record<SettingsKey, RulesTab> = {
  address: 'school',
  phone: 'school',
  email: 'school',
  head_name: 'school',
  head_title: 'school',
  default_class_capacity: 'school',
  pass_threshold: 'grades',
  grade_step: 'grades',
  appreciation_bands: 'grades',
  accepted_payment_methods: 'payments',
  overdue_grace_days: 'payments',
  receipt_footer: 'payments',
  parents_see_rank: 'parents',
  parents_see_class_average: 'parents',
  parents_can_write: 'parents',
  roll_call_mode: 'attendance',
  afternoon_starts_at: 'attendance',
  late_after_minutes: 'attendance',
  check_in_enabled: 'check-in',
  check_in_mode: 'check-in',
  check_in_opens_before: 'check-in',
  check_in_late_after: 'check-in',
  absence_alerts: 'checks',
  check_missing_check_in: 'checks',
  check_missing_roll_call: 'checks',
  check_wrong_room: 'checks',
  check_left_during_day: 'checks',
  check_phone_clock: 'checks',
  check_repeated_absences: 'checks',
  repeated_absence_hours: 'checks',
  uncounted_after_minutes: 'hours',
  suggest_deductions: 'hours',
}

const toNumber = (text: string) =>
  text.trim() === '' ? Number.NaN : Number(text.trim().replace(',', '.'))

export function toDraft(settings: SchoolSettingsDto): SettingsDraft {
  return {
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    head_name: settings.head_name,
    head_title: settings.head_title,
    default_class_capacity: settings.default_class_capacity?.toString() ?? '',
    pass_threshold: formatGradeNumber(settings.pass_threshold),
    grade_step: settings.grade_step,
    appreciation_bands: settings.appreciation_bands.map(({ min, label }) => ({
      min: formatGradeNumber(min),
      label,
    })),
    accepted_payment_methods: settings.accepted_payment_methods,
    overdue_grace_days: settings.overdue_grace_days.toString(),
    receipt_footer: settings.receipt_footer,
    parents_see_rank: settings.parents_see_rank,
    parents_see_class_average: settings.parents_see_class_average,
    parents_can_write: settings.parents_can_write,
    roll_call_mode: settings.roll_call_mode,
    afternoon_starts_at: settings.afternoon_starts_at,
    late_after_minutes: settings.late_after_minutes.toString(),
    check_in_enabled: settings.check_in_enabled,
    check_in_mode: settings.check_in_mode,
    check_in_opens_before: settings.check_in_opens_before.toString(),
    check_in_late_after: settings.check_in_late_after.toString(),
    absence_alerts: settings.absence_alerts,
    check_missing_check_in: settings.check_missing_check_in,
    check_missing_roll_call: settings.check_missing_roll_call,
    check_wrong_room: settings.check_wrong_room,
    check_left_during_day: settings.check_left_during_day,
    check_phone_clock: settings.check_phone_clock,
    check_repeated_absences: settings.check_repeated_absences,
    repeated_absence_hours: settings.repeated_absence_hours.toString(),
    uncounted_after_minutes: settings.uncounted_after_minutes.toString(),
    suggest_deductions: settings.suggest_deductions,
  }
}

export function changedKeys(initial: SettingsDraft, draft: SettingsDraft): SettingsKey[] {
  return (Object.keys(initial) as SettingsKey[]).filter(
    (key) => JSON.stringify(initial[key]) !== JSON.stringify(draft[key]),
  )
}

export function validateDraft(draft: SettingsDraft): Partial<Record<SettingsKey, string>> {
  const errors: Partial<Record<SettingsKey, string>> = {}
  const isGrade = (value: number) => value >= 0 && value <= 20

  if (!isGrade(toNumber(draft.pass_threshold))) {
    errors.pass_threshold = 'Indiquez une note entre 0 et 20.'
  }
  const days = toNumber(draft.overdue_grace_days)
  if (!Number.isInteger(days) || days < 0 || days > 60) {
    errors.overdue_grace_days = 'Indiquez un nombre de jours entre 0 et 60.'
  }
  const delays = [
    ['late_after_minutes', 1],
    ['check_in_opens_before', 0],
    ['check_in_late_after', 1],
  ] as const
  for (const [key, min] of delays) {
    const minutes = toNumber(draft[key])
    if (!Number.isInteger(minutes) || minutes < min || minutes > 60) {
      errors[key] = `Indiquez un nombre de minutes entre ${min} et 60.`
    }
  }
  const hours = toNumber(draft.repeated_absence_hours)
  if (!Number.isInteger(hours) || hours < 1 || hours > 200) {
    errors.repeated_absence_hours = 'Indiquez un nombre d’heures entre 1 et 200.'
  }
  const uncounted = toNumber(draft.uncounted_after_minutes)
  if (!Number.isInteger(uncounted) || uncounted < 1 || uncounted > 240) {
    errors.uncounted_after_minutes = 'Indiquez un nombre de minutes entre 1 et 240.'
  }
  if (!draft.afternoon_starts_at) {
    errors.afternoon_starts_at = 'Indiquez l’heure où commence l’après-midi.'
  }
  const capacity = draft.default_class_capacity
  if (capacity.trim() && !(Number.isInteger(toNumber(capacity)) && toNumber(capacity) > 0)) {
    errors.default_class_capacity = 'Indiquez un nombre entier supérieur à 0.'
  }
  if (draft.accepted_payment_methods.length === 0) {
    errors.accepted_payment_methods = 'Gardez au moins un mode de paiement.'
  }

  const minimums = draft.appreciation_bands.map((band) => toNumber(band.min))
  if (!minimums.every(isGrade)) {
    errors.appreciation_bands = 'Chaque ligne commence à une note entre 0 et 20.'
  } else if (draft.appreciation_bands.some((band) => !band.label.trim())) {
    errors.appreciation_bands = 'Chaque ligne doit avoir une appréciation.'
  } else if (new Set(minimums).size !== minimums.length) {
    errors.appreciation_bands = 'Deux lignes commencent à la même note.'
  } else if (!minimums.includes(0)) {
    errors.appreciation_bands = 'Une ligne doit commencer à 0, pour couvrir toutes les notes.'
  }
  return errors
}

export function toPayload(draft: SettingsDraft, keys: SettingsKey[]): SchoolSettingsInput {
  const values: SchoolSettingsValues = {
    ...draft,
    address: draft.address.trim(),
    phone: draft.phone.trim(),
    email: draft.email.trim(),
    head_name: draft.head_name.trim(),
    head_title: draft.head_title.trim(),
    receipt_footer: draft.receipt_footer.trim(),
    default_class_capacity: draft.default_class_capacity.trim()
      ? toNumber(draft.default_class_capacity)
      : null,
    pass_threshold: toNumber(draft.pass_threshold),
    overdue_grace_days: toNumber(draft.overdue_grace_days),
    late_after_minutes: toNumber(draft.late_after_minutes),
    check_in_opens_before: toNumber(draft.check_in_opens_before),
    check_in_late_after: toNumber(draft.check_in_late_after),
    repeated_absence_hours: toNumber(draft.repeated_absence_hours),
    uncounted_after_minutes: toNumber(draft.uncounted_after_minutes),
    appreciation_bands: draft.appreciation_bands.map((band) => ({
      min: toNumber(band.min),
      label: band.label.trim(),
    })),
  }
  return Object.fromEntries(keys.map((key) => [key, values[key]]))
}
