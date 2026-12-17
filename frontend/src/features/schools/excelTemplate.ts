import type { SchoolInput, SchoolPlan } from '../../api/types/schoolsUsers'
import type { ParsedImportRow } from '../../components/ui'
import {
  normalizeChoiceCell,
  parseBooleanCell,
  type ExcelTemplateSpec,
} from '../../utils/excel'

const PLAN_MAPPING: Record<string, SchoolPlan> = {
  starter: 'STARTER',
  standard: 'STANDARD',
  premium: 'PREMIUM',
}

export const SCHOOLS_EXCEL_TEMPLATE: ExcelTemplateSpec = {
  fileName: 'modele-import-ecoles.xlsx',
  sheetName: 'Écoles',
  columns: [
    {
      key: 'name',
      label: 'Nom',
      required: true,
      aliases: ['nom_ecole', 'ecole', 'etablissement'],
      description: 'Nom complet de l’établissement (unique).',
      example: 'École Primaire Les Mimosas',
      width: 28,
    },
    {
      key: 'city',
      label: 'Ville',
      required: true,
      description: 'Ville d’implantation de l’école.',
      example: 'Yaoundé',
      width: 18,
    },
    {
      key: 'plan',
      label: 'Forfait',
      required: true,
      aliases: ['offre'],
      description: 'Valeurs acceptées : STARTER, STANDARD, PREMIUM.',
      example: 'STANDARD',
      width: 16,
    },
    {
      key: 'currency',
      label: 'Devise',
      aliases: ['monnaie'],
      description: 'Code devise ISO sur 3 lettres (défaut : XAF).',
      example: 'XAF',
      width: 12,
    },
    {
      key: 'timezone',
      label: 'Fuseau horaire',
      description: 'Identifiant IANA (défaut : Africa/Douala).',
      example: 'Africa/Douala',
      width: 22,
    },
    {
      key: 'is_active',
      label: 'Active',
      aliases: ['statut'],
      description: 'Oui ou Non (défaut : Oui).',
      example: 'Oui',
      width: 12,
    },
  ],
  sampleRows: [
    {
      name: 'École Primaire Les Mimosas',
      city: 'Yaoundé',
      plan: 'STANDARD',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: 'Oui',
    },
    {
      name: 'Groupe Scolaire Avenir',
      city: 'Douala',
      plan: 'PREMIUM',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: 'Oui',
    },
  ],
}

export function parseSchoolImportRow(
  values: Record<string, string>,
  rowNumber: number,
): ParsedImportRow<SchoolInput> {
  const name = (values.name ?? '').trim()
  const city = (values.city ?? '').trim()
  const plan = normalizeChoiceCell(values.plan || 'STANDARD', PLAN_MAPPING)
  const currency = (values.currency || 'XAF').trim().toUpperCase()
  const timezone = (values.timezone || 'Africa/Douala').trim()
  const summary = name ? `${name}${city ? ` (${city})` : ''}` : `Ligne ${rowNumber}`

  if (!name) {
    return { rowNumber, summary, error: 'Le nom de l’école est obligatoire.' }
  }
  if (!city) {
    return { rowNumber, summary, error: 'La ville est obligatoire.' }
  }
  if (!plan) {
    return {
      rowNumber,
      summary,
      error: `Forfait invalide (« ${values.plan} ») : utilisez STARTER, STANDARD ou PREMIUM.`,
    }
  }

  return {
    rowNumber,
    summary,
    payload: {
      name,
      city,
      plan,
      currency,
      timezone,
      is_active: parseBooleanCell(values.is_active ?? '', true),
    },
  }
}
