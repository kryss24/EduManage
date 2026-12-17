import type { SchoolPlan } from '../api/types/schoolsUsers'
import type { GuardianRelationship, StudentGender } from '../api/types/students'
import type { LanguageSection } from '../api/types/teachersSubjects'

/** Formate un montant entier en FCFA sans décimales (ex. "145 000 FCFA"). */
export function formatMoney(amount: number, currency = 'FCFA'): string {
  const rounded = Math.round(amount)
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  }).format(rounded)
  return `${formatted} ${currency}`
}

export function formatDateFr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  if (!match) return isoDate
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function formatDateTimeFr(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—'
  const parsed = new Date(isoDateTime)
  if (Number.isNaN(parsed.getTime())) {
    return formatDateFr(isoDateTime)
  }
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed)
}

export const GENDER_LABELS: Record<StudentGender, string> = {
  M: 'Masculin',
  F: 'Féminin',
}

export const RELATIONSHIP_LABELS: Record<GuardianRelationship, string> = {
  FATHER: 'Père',
  MOTHER: 'Mère',
  TUTOR: 'Tuteur',
  OTHER: 'Autre',
  '': 'Non précisé',
}

export const PLAN_LABELS: Record<SchoolPlan, string> = {
  STARTER: 'Starter',
  STANDARD: 'Standard',
  PREMIUM: 'Premium',
}

export const SECTION_LABELS: Record<LanguageSection, string> = {
  FR: 'Français',
  EN: 'Anglais',
}
