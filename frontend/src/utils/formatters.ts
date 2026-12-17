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

const FR_UNITS = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
]

const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante']

function underHundredToFrench(n: number, allowPluralVingt: boolean): string {
  if (n < 20) return FR_UNITS[n]!
  if (n < 70) {
    const ten = Math.floor(n / 10)
    const unit = n % 10
    if (unit === 0) return FR_TENS[ten]!
    if (unit === 1) return `${FR_TENS[ten]}-et-un`
    return `${FR_TENS[ten]}-${FR_UNITS[unit]}`
  }
  if (n < 80) {
    const rem = n - 60
    if (rem === 11) return 'soixante-et-onze'
    return `soixante-${FR_UNITS[rem]}`
  }
  const rem = n - 80
  if (rem === 0) return allowPluralVingt ? 'quatre-vingts' : 'quatre-vingt'
  return `quatre-vingt-${FR_UNITS[rem]}`
}

function underThousandToFrench(n: number, allowPluralAtEnd: boolean): string {
  if (n < 100) return underHundredToFrench(n, allowPluralAtEnd)
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const prefix = hundreds === 1 ? 'cent' : `${FR_UNITS[hundreds]} cent`
  if (rest === 0) {
    return hundreds > 1 && allowPluralAtEnd ? `${prefix}s` : prefix
  }
  return `${prefix} ${underHundredToFrench(rest, allowPluralAtEnd)}`
}

function integerToFrenchWords(value: number): string {
  const n = Math.round(Math.abs(value))
  if (n === 0) return 'zéro'

  const parts: string[] = []
  const billions = Math.floor(n / 1_000_000_000)
  const millions = Math.floor((n % 1_000_000_000) / 1_000_000)
  const thousands = Math.floor((n % 1_000_000) / 1_000)
  const remainder = n % 1_000

  if (billions > 0) {
    parts.push(`${integerToFrenchWords(billions)} milliard${billions > 1 ? 's' : ''}`)
  }
  if (millions > 0) {
    parts.push(`${integerToFrenchWords(millions)} million${millions > 1 ? 's' : ''}`)
  }
  if (thousands > 0) {
    parts.push(thousands === 1 ? 'mille' : `${underThousandToFrench(thousands, false)} mille`)
  }
  if (remainder > 0) {
    parts.push(underThousandToFrench(remainder, true))
  }

  return parts.join(' ')
}

/** Formate un montant entier en toutes lettres (ex. "Cinquante mille francs CFA"). */
export function formatFcfaInWords(amount: number): string {
  const words = integerToFrenchWords(amount)
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1)
  const absAmount = Math.round(Math.abs(amount))
  return `${capitalized} ${absAmount <= 1 ? 'franc CFA' : 'francs CFA'}`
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
