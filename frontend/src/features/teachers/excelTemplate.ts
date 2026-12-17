import type { ClassroomDto } from '../../api/generated/schema'
import type { LanguageSection, TeacherCreateInput } from '../../api/types/teachersSubjects'
import type { ParsedImportRow } from '../../components/ui'
import {
  findOptionByNameOrId,
  normalizeChoiceCell,
  parseBooleanCell,
  type ExcelTemplateSpec,
} from '../../utils/excel'

const SECTION_MAPPING: Record<string, LanguageSection> = {
  fr: 'FR',
  francais: 'FR',
  en: 'EN',
  anglais: 'EN',
}

export function buildTeachersExcelTemplate(
  classrooms: ClassroomDto[],
  canSetSalary: boolean,
): ExcelTemplateSpec {
  const sampleClass = classrooms[0]?.name ?? 'CP1'
  const columns = [
    {
      key: 'first_name',
      label: 'Prénom',
      required: true,
      aliases: ['prenom'],
      description: 'Prénom de l’enseignant.',
      example: 'Hélène',
      width: 18,
    },
    {
      key: 'last_name',
      label: 'Nom',
      required: true,
      aliases: ['nom'],
      description: 'Nom de famille de l’enseignant.',
      example: 'Nkomo',
      width: 18,
    },
    {
      key: 'email',
      label: 'Adresse e-mail',
      required: true,
      aliases: ['e_mail', 'email', 'mail'],
      description: 'Adresse e-mail unique de l’enseignant.',
      example: 'helene.nkomo@ecole.cm',
      width: 28,
    },
    {
      key: 'phone',
      label: 'Téléphone',
      aliases: ['telephone', 'tel'],
      description: 'Numéro optionnel (+237 6XXXXXXXX).',
      example: '+237 677889900',
      width: 20,
    },
    {
      key: 'language_section',
      label: 'Section linguistique',
      required: true,
      aliases: ['section'],
      description: 'FR (Français) ou EN (Anglais).',
      example: 'FR',
      width: 20,
    },
    {
      key: 'classrooms',
      label: 'Classes affectées',
      aliases: ['classes', 'classe'],
      description: 'Noms de classes séparés par des virgules (optionnel).',
      example: sampleClass,
      width: 24,
    },
    ...(canSetSalary
      ? [
          {
            key: 'monthly_salary',
            label: 'Salaire mensuel (FCFA)',
            aliases: ['salaire', 'salaire_mensuel'],
            description: 'Entier positif en FCFA sans décimales (optionnel).',
            example: '150000',
            width: 22,
          },
        ]
      : []),
    {
      key: 'is_active',
      label: 'Actif',
      aliases: ['statut'],
      description: 'Oui ou Non (défaut : Oui).',
      example: 'Oui',
      width: 12,
    },
  ]

  return {
    fileName: 'modele-import-enseignants.xlsx',
    sheetName: 'Enseignants',
    columns,
    sampleRows: [
      {
        first_name: 'Hélène',
        last_name: 'Nkomo',
        email: 'helene.nkomo@ecole.cm',
        phone: '+237 677889900',
        language_section: 'FR',
        classrooms: sampleClass,
        ...(canSetSalary ? { monthly_salary: '150000' } : {}),
        is_active: 'Oui',
      },
    ],
  }
}

export function parseTeacherImportRow(
  values: Record<string, string>,
  rowNumber: number,
  classrooms: ClassroomDto[],
  canSetSalary: boolean,
): ParsedImportRow<TeacherCreateInput> {
  const firstName = (values.first_name ?? '').trim()
  const lastName = (values.last_name ?? '').trim()
  const email = (values.email ?? '').trim()
  const phone = (values.phone ?? '').trim()
  const section = normalizeChoiceCell(values.language_section ?? '', SECTION_MAPPING)
  const summary = `${firstName} ${lastName}`.trim() || email || `Ligne ${rowNumber}`

  if (!firstName || !lastName) {
    return { rowNumber, summary, error: 'Le prénom et le nom sont obligatoires.' }
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { rowNumber, summary, error: 'Adresse e-mail invalide ou manquante.' }
  }
  if (!section) {
    return { rowNumber, summary, error: 'Section linguistique invalide : utilisez FR ou EN.' }
  }

  let monthlySalary: number | null | undefined
  if (canSetSalary) {
    const rawSalary = (values.monthly_salary ?? '').trim()
    if (rawSalary !== '') {
      const parsed = Number(rawSalary)
      if (!Number.isInteger(parsed) || parsed < 0) {
        return {
          rowNumber,
          summary,
          error: `Salaire mensuel invalide (« ${rawSalary} ») : entier >= 0 attendu.`,
        }
      }
      monthlySalary = parsed
    }
  }

  const classroomIds: string[] = []
  const rawClassrooms = (values.classrooms ?? '').trim()
  if (rawClassrooms !== '') {
    const tokens = rawClassrooms
      .split(/[,/|]+/)
      .map((item) => item.trim())
      .filter(Boolean)
    for (const token of tokens) {
      const matched = findOptionByNameOrId(classrooms, token, (c) => c.name)
      if (!matched) {
        return {
          rowNumber,
          summary,
          error: `Classe introuvable (« ${token} »).`,
        }
      }
      if (!classroomIds.includes(matched.id)) {
        classroomIds.push(matched.id)
      }
    }
  }

  return {
    rowNumber,
    summary: `${firstName} ${lastName} (${section})`,
    payload: {
      first_name: firstName,
      last_name: lastName,
      email,
      phone: phone || undefined,
      language_section: section,
      ...(canSetSalary && monthlySalary !== undefined ? { monthly_salary: monthlySalary } : {}),
      classroom_ids: classroomIds,
      is_active: parseBooleanCell(values.is_active ?? '', true),
    },
  }
}
