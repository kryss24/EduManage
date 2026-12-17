import type { AcademicYearInput, LevelInput } from '../../api/generated/schema'
import type { CreateSchoolUserInput, ManageableUserRole } from '../../api/types/schoolsUsers'
import type { ParsedImportRow } from '../../components/ui'
import {
  normalizeChoiceCell,
  normalizeIsoDateInput,
  type ExcelTemplateSpec,
} from '../../utils/excel'

const ROLE_MAPPING: Record<string, ManageableUserRole> = {
  school_admin: 'SCHOOL_ADMIN',
  administrateur: 'SCHOOL_ADMIN',
  admin: 'SCHOOL_ADMIN',
  teacher: 'TEACHER',
  enseignant: 'TEACHER',
  cashier: 'CASHIER',
  caissier: 'CASHIER',
  comptable: 'CASHIER',
  parent: 'PARENT',
}

export function buildUsersExcelTemplate(isSuperAdmin: boolean): ExcelTemplateSpec {
  const allowedRolesText = isSuperAdmin
    ? 'SCHOOL_ADMIN, TEACHER, CASHIER ou PARENT (libellés FR acceptés)'
    : 'TEACHER, CASHIER ou PARENT (libellés FR acceptés)'

  return {
    fileName: 'modele-import-utilisateurs.xlsx',
    sheetName: 'Utilisateurs',
    columns: [
      {
        key: 'email',
        label: 'Adresse e-mail',
        required: true,
        aliases: ['e_mail', 'email', 'mail'],
        description: 'Adresse e-mail unique servant à envoyer le lien d’invitation.',
        example: 'prof.mbarga@ecole.cm',
        width: 28,
      },
      {
        key: 'first_name',
        label: 'Prénom',
        required: true,
        aliases: ['prenom'],
        description: 'Prénom de l’utilisateur.',
        example: 'Clarisse',
        width: 18,
      },
      {
        key: 'last_name',
        label: 'Nom',
        required: true,
        aliases: ['nom'],
        description: 'Nom de famille de l’utilisateur.',
        example: 'Mbarga',
        width: 18,
      },
      {
        key: 'role',
        label: 'Rôle',
        required: true,
        description: allowedRolesText,
        example: 'TEACHER',
        width: 20,
      },
      {
        key: 'phone',
        label: 'Téléphone',
        aliases: ['telephone', 'tel'],
        description: 'Numéro optionnel au format +237 6XXXXXXXX.',
        example: '+237 677001122',
        width: 20,
      },
    ],
    sampleRows: [
      {
        email: 'clarisse.mbarga@ecole.cm',
        first_name: 'Clarisse',
        last_name: 'Mbarga',
        role: 'TEACHER',
        phone: '+237 677001122',
      },
      {
        email: 'caisse.ndongo@ecole.cm',
        first_name: 'Marcel',
        last_name: 'Ndongo',
        role: 'CASHIER',
        phone: '+237 699112233',
      },
    ],
  }
}

export function parseUserImportRow(
  values: Record<string, string>,
  rowNumber: number,
  isSuperAdmin: boolean,
): ParsedImportRow<CreateSchoolUserInput> {
  const email = (values.email ?? '').trim()
  const firstName = (values.first_name ?? '').trim()
  const lastName = (values.last_name ?? '').trim()
  const phone = (values.phone ?? '').trim()
  const role = normalizeChoiceCell(values.role ?? '', ROLE_MAPPING)
  const summary = `${firstName} ${lastName}`.trim() || email || `Ligne ${rowNumber}`

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { rowNumber, summary, error: 'Adresse e-mail invalide ou manquante.' }
  }
  if (!firstName || !lastName) {
    return { rowNumber, summary, error: 'Le prénom et le nom sont obligatoires.' }
  }
  if (!role) {
    return {
      rowNumber,
      summary,
      error: `Rôle non reconnu (« ${values.role ?? ''} »).`,
    }
  }
  if (!isSuperAdmin && role === 'SCHOOL_ADMIN') {
    return {
      rowNumber,
      summary,
      error: 'Seul le SUPER_ADMIN peut créer un compte Administrateur d’école.',
    }
  }

  return {
    rowNumber,
    summary: `${firstName} ${lastName} (${email})`,
    payload: {
      email,
      first_name: firstName,
      last_name: lastName,
      phone: phone || undefined,
      role,
    },
  }
}

export const YEARS_EXCEL_TEMPLATE: ExcelTemplateSpec = {
  fileName: 'modele-import-annees-scolaires.xlsx',
  sheetName: 'Années scolaires',
  columns: [
    {
      key: 'label',
      label: 'Libellé',
      required: true,
      aliases: ['annee', 'nom'],
      description: 'Libellé de l’année scolaire (ex. 2026-2027).',
      example: '2026-2027',
      width: 20,
    },
    {
      key: 'start_date',
      label: 'Date de début',
      required: true,
      aliases: ['debut'],
      description: 'Date au format AAAA-MM-JJ ou JJ/MM/AAAA.',
      example: '2026-09-07',
      width: 18,
    },
    {
      key: 'end_date',
      label: 'Date de fin',
      required: true,
      aliases: ['fin'],
      description: 'Date de fin postérieure à la date de début.',
      example: '2027-06-30',
      width: 18,
    },
  ],
  sampleRows: [
    {
      label: '2026-2027',
      start_date: '2026-09-07',
      end_date: '2027-06-30',
    },
  ],
}

export function parseAcademicYearImportRow(
  values: Record<string, string>,
  rowNumber: number,
): ParsedImportRow<AcademicYearInput> {
  const label = (values.label ?? '').trim()
  const startDate = normalizeIsoDateInput(values.start_date ?? '')
  const endDate = normalizeIsoDateInput(values.end_date ?? '')
  const summary = label || `Ligne ${rowNumber}`

  if (!label) {
    return { rowNumber, summary, error: 'Le libellé est obligatoire.' }
  }
  if (!startDate || !endDate) {
    return {
      rowNumber,
      summary,
      error: 'Dates invalides : utilisez le format AAAA-MM-JJ ou JJ/MM/AAAA.',
    }
  }
  if (endDate <= startDate) {
    return {
      rowNumber,
      summary,
      error: 'La date de fin doit être postérieure à la date de début.',
    }
  }

  return {
    rowNumber,
    summary: `${label} (${startDate} → ${endDate})`,
    payload: {
      label,
      start_date: startDate,
      end_date: endDate,
    },
  }
}

export const LEVELS_EXCEL_TEMPLATE: ExcelTemplateSpec = {
  fileName: 'modele-import-niveaux.xlsx',
  sheetName: 'Niveaux',
  columns: [
    {
      key: 'name',
      label: 'Nom',
      required: true,
      aliases: ['niveau'],
      description: 'Nom court du niveau scolaire (ex. CP1, CE2, CM2).',
      example: 'CP1',
      width: 20,
    },
    {
      key: 'order',
      label: 'Ordre',
      description: 'Entier positif indiquant la progression (optionnel).',
      example: '1',
      width: 14,
    },
  ],
  sampleRows: [
    { name: 'SIL', order: '1' },
    { name: 'CP', order: '2' },
  ],
}

export function parseLevelImportRow(
  values: Record<string, string>,
  rowNumber: number,
): ParsedImportRow<LevelInput> {
  const name = (values.name ?? '').trim()
  const rawOrder = (values.order ?? '').trim()
  const summary = name || `Ligne ${rowNumber}`

  if (!name) {
    return { rowNumber, summary, error: 'Le nom du niveau est obligatoire.' }
  }

  let order: number | undefined
  if (rawOrder !== '') {
    const parsed = Number(rawOrder)
    if (!Number.isInteger(parsed) || parsed < 1) {
      return {
        rowNumber,
        summary,
        error: `Ordre invalide (« ${rawOrder} ») : entier >= 1 attendu.`,
      }
    }
    order = parsed
  }

  return {
    rowNumber,
    summary: order ? `${name} (ordre ${order})` : name,
    payload: { name, order },
  }
}
