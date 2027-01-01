import { http, HttpResponse } from 'msw'
import type { SchoolSettingsInput, SchoolSettingsValues } from '../../api/types/schoolSettings'
import { applySimulation, authenticateBearer, mockDb } from '../db'
import { isValidEmail, isValidPhone, requireFeatureAccess, resolveScopedSchool } from '../helpers'
import { getMockSchoolSettings } from '../schoolSettings'

const TEXT_LIMITS = {
  address: 200,
  phone: 20,
  email: 254,
  head_name: 100,
  head_title: 50,
  receipt_footer: 200,
} as const
const BOOLEANS = [
  'parents_see_rank',
  'parents_see_class_average',
  'parents_can_write',
  'check_in_enabled',
  'absence_alerts',
  'check_missing_check_in',
  'check_missing_roll_call',
  'check_wrong_room',
  'check_left_during_day',
  'check_phone_clock',
  'check_repeated_absences',
  'suggest_deductions',
] as const
const MINUTES = { late_after_minutes: 1, check_in_opens_before: 0, check_in_late_after: 1 } as const
const METHODS = ['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CHECK']

const isIntegerBetween = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
const isGrade = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 20
const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

function validate(input: SchoolSettingsInput): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  for (const [key, limit] of Object.entries(TEXT_LIMITS)) {
    const value = input[key as keyof typeof TEXT_LIMITS]
    if (value !== undefined && (typeof value !== 'string' || value.length > limit)) {
      errors[key] = [`${limit} caractères au maximum.`]
    }
  }
  if (input.phone && !isValidPhone(input.phone)) errors.phone = ['Numéro de téléphone invalide.']
  if (input.email && !isValidEmail(input.email)) errors.email = ['Adresse e-mail invalide.']
  for (const key of BOOLEANS) {
    if (input[key] !== undefined && typeof input[key] !== 'boolean') errors[key] = ['Invalide.']
  }
  const capacity = input.default_class_capacity
  if (capacity !== undefined && capacity !== null && !isIntegerBetween(capacity, 1, 32767)) {
    errors.default_class_capacity = ['Indiquez un nombre entier supérieur à 0.']
  }
  if (input.pass_threshold !== undefined && !isGrade(input.pass_threshold)) {
    errors.pass_threshold = ['La note de passage doit être comprise entre 0 et 20.']
  }
  if (input.grade_step !== undefined && ![0.25, 0.5, 1].includes(input.grade_step)) {
    errors.grade_step = ['Précision invalide.']
  }
  if (
    input.overdue_grace_days !== undefined &&
    !isIntegerBetween(input.overdue_grace_days, 0, 60)
  ) {
    errors.overdue_grace_days = ['Indiquez un nombre de jours entre 0 et 60.']
  }
  if (
    input.roll_call_mode !== undefined &&
    !['HALF_DAY', 'LESSON'].includes(input.roll_call_mode)
  ) {
    errors.roll_call_mode = ['Choix invalide.']
  }
  if (input.afternoon_starts_at !== undefined && !isTime(input.afternoon_starts_at)) {
    errors.afternoon_starts_at = ['Heure invalide.']
  }
  if (input.check_in_mode !== undefined && !['HALF_DAY', 'LESSON'].includes(input.check_in_mode)) {
    errors.check_in_mode = ['Choix invalide.']
  }
  for (const [key, min] of Object.entries(MINUTES)) {
    const value = input[key as keyof typeof MINUTES]
    if (value !== undefined && !isIntegerBetween(value, min, 60)) {
      errors[key] = [`Indiquez un nombre de minutes entre ${min} et 60.`]
    }
  }
  const hours = input.repeated_absence_hours
  if (hours !== undefined && !isIntegerBetween(hours, 1, 200)) {
    errors.repeated_absence_hours = ['Indiquez un nombre d’heures entre 1 et 200.']
  }
  const uncounted = input.uncounted_after_minutes
  if (uncounted !== undefined && !isIntegerBetween(uncounted, 1, 240)) {
    errors.uncounted_after_minutes = ['Indiquez un nombre de minutes entre 1 et 240.']
  }
  const methods = input.accepted_payment_methods
  if (methods !== undefined && (!methods.length || methods.some((m) => !METHODS.includes(m)))) {
    errors.accepted_payment_methods = ['Gardez au moins un mode de paiement.']
  }
  const bands = input.appreciation_bands
  if (bands !== undefined) {
    const isValid =
      bands.every((band) => isGrade(band.min) && band.label.trim() && band.label.length <= 40) &&
      new Set(bands.map((band) => band.min)).size === bands.length &&
      bands.some((band) => band.min === 0)
    if (!isValid) errors.appreciation_bands = ['Barème d’appréciations invalide.']
  }
  return errors
}

function serialize(schoolId: string) {
  const { name, city, currency, timezone } = mockDb.schools.find((s) => s.id === schoolId)!
  return {
    ...getMockSchoolSettings(schoolId),
    name,
    city,
    currency,
    timezone,
    // Toutes les offres d'aujourd'hui ont l'espace parent
    parent_accounts_allowed: true,
  }
}

export const schoolSettingsHandlers = [
  // Lecture ouverte à tous les comptes de l'école : ces règles s'affichent dans chaque espace
  http.get('/api/school-settings/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const user = authenticateBearer(request)
    if (!user) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }
    const scoped = resolveScopedSchool(request, user)
    return 'error' in scoped ? scoped.error : HttpResponse.json(serialize(scoped.schoolId))
  }),

  http.patch('/api/school-settings/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const input = (await request.json()) as SchoolSettingsInput
    const errors = validate(input)
    if (Object.keys(errors).length > 0) return HttpResponse.json(errors, { status: 400 })

    const current = getMockSchoolSettings(auth.schoolId)
    // Les champs inconnus ou en lecture seule sont ignorés
    const accepted = Object.fromEntries(
      Object.entries(input).filter(([key]) => key in current && key !== 'updated_at'),
    ) as Partial<SchoolSettingsValues>
    if (accepted.appreciation_bands) {
      accepted.appreciation_bands = accepted.appreciation_bands
        .slice()
        .sort((a, b) => b.min - a.min)
    }
    mockDb.schoolSettings.set(auth.schoolId, {
      ...current,
      ...accepted,
      updated_at: new Date().toISOString(),
    })
    return HttpResponse.json(serialize(auth.schoolId))
  }),
]
