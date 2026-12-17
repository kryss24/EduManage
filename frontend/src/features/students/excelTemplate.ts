import type { ClassroomDto } from '../../api/generated/schema'
import type {
  GuardianRelationship,
  StudentCreateInput,
  StudentGender,
} from '../../api/types/students'
import type { ParsedImportRow } from '../../components/ui'
import {
  findOptionByNameOrId,
  normalizeChoiceCell,
  normalizeIsoDateInput,
  type ExcelTemplateSpec,
} from '../../utils/excel'

const GENDER_MAPPING: Record<string, StudentGender> = {
  m: 'M',
  masculin: 'M',
  garcon: 'M',
  homme: 'M',
  f: 'F',
  feminin: 'F',
  fille: 'F',
  femme: 'F',
}

const RELATIONSHIP_MAPPING: Record<string, GuardianRelationship> = {
  father: 'FATHER',
  pere: 'FATHER',
  mother: 'MOTHER',
  mere: 'MOTHER',
  tutor: 'TUTOR',
  tuteur: 'TUTOR',
  tutrice: 'TUTOR',
  other: 'OTHER',
  autre: 'OTHER',
}

export function buildStudentsExcelTemplate(classrooms: ClassroomDto[]): ExcelTemplateSpec {
  const defaultClassroom = classrooms[0]?.name ?? 'CP1'
  return {
    fileName: 'modele-import-eleves.xlsx',
    sheetName: 'Élèves',
    columns: [
      {
        key: 'first_name',
        label: 'Prénom',
        required: true,
        aliases: ['prenom'],
        description: 'Prénom de l’élève.',
        example: 'Aminata',
        width: 18,
      },
      {
        key: 'last_name',
        label: 'Nom',
        required: true,
        aliases: ['nom'],
        description: 'Nom de famille de l’élève.',
        example: 'Diallo',
        width: 18,
      },
      {
        key: 'birth_date',
        label: 'Date de naissance',
        required: true,
        description: 'Format AAAA-MM-JJ ou JJ/MM/AAAA.',
        example: '2018-04-12',
        width: 18,
      },
      {
        key: 'gender',
        label: 'Sexe',
        required: true,
        aliases: ['genre'],
        description: 'M (Garçon) ou F (Fille).',
        example: 'F',
        width: 12,
      },
      {
        key: 'classroom',
        label: 'Classe',
        required: true,
        aliases: ['classe'],
        description: 'Nom exact de la classe d’inscription (ex. CP1 A).',
        example: defaultClassroom,
        width: 18,
      },
      {
        key: 'guardian_last_name',
        label: 'Nom du tuteur',
        required: true,
        aliases: ['nom_tuteur', 'tuteur_nom'],
        description: 'Nom du parent ou tuteur légal.',
        example: 'Diallo',
        width: 20,
      },
      {
        key: 'guardian_first_name',
        label: 'Prénom du tuteur',
        aliases: ['prenom_tuteur', 'tuteur_prenom'],
        description: 'Prénom du parent ou tuteur (optionnel).',
        example: 'Mamadou',
        width: 20,
      },
      {
        key: 'guardian_phone',
        label: 'Téléphone du tuteur',
        required: true,
        aliases: ['telephone_tuteur', 'tuteur_telephone', 'telephone'],
        description: 'Téléphone joignable du tuteur (8 à 15 chiffres).',
        example: '+237 670112233',
        width: 22,
      },
      {
        key: 'guardian_email',
        label: 'E-mail du tuteur',
        aliases: ['email_tuteur', 'tuteur_email'],
        description: 'Adresse e-mail optionnelle du tuteur.',
        example: 'mamadou.diallo@exemple.cm',
        width: 26,
      },
      {
        key: 'guardian_relationship',
        label: 'Lien de parenté',
        aliases: ['lien_parente', 'lien'],
        description: 'Père, Mère, Tuteur ou Autre (défaut : Tuteur).',
        example: 'Père',
        width: 16,
      },
    ],
    sampleRows: [
      {
        first_name: 'Aminata',
        last_name: 'Diallo',
        birth_date: '2018-04-12',
        gender: 'F',
        classroom: defaultClassroom,
        guardian_last_name: 'Diallo',
        guardian_first_name: 'Mamadou',
        guardian_phone: '+237 670112233',
        guardian_email: 'mamadou.diallo@exemple.cm',
        guardian_relationship: 'Père',
      },
    ],
  }
}

export function parseStudentImportRow(
  values: Record<string, string>,
  rowNumber: number,
  classrooms: ClassroomDto[],
): ParsedImportRow<StudentCreateInput> {
  const firstName = (values.first_name ?? '').trim()
  const lastName = (values.last_name ?? '').trim()
  const birthDate = normalizeIsoDateInput(values.birth_date ?? '')
  const gender = normalizeChoiceCell(values.gender ?? '', GENDER_MAPPING)
  const classroomRaw = (values.classroom ?? '').trim()
  const guardianLast = (values.guardian_last_name ?? '').trim()
  const guardianFirst = (values.guardian_first_name ?? '').trim()
  const guardianPhone = (values.guardian_phone ?? '').trim()
  const guardianEmail = (values.guardian_email ?? '').trim()
  const relationship =
    normalizeChoiceCell(values.guardian_relationship ?? '', RELATIONSHIP_MAPPING) ?? 'TUTOR'

  const summary = `${firstName} ${lastName}`.trim() || `Ligne ${rowNumber}`

  if (!firstName || !lastName) {
    return { rowNumber, summary, error: 'Le prénom et le nom de l’élève sont obligatoires.' }
  }
  if (!birthDate) {
    return {
      rowNumber,
      summary,
      error: 'Date de naissance invalide (format AAAA-MM-JJ ou JJ/MM/AAAA).',
    }
  }
  if (!gender) {
    return { rowNumber, summary, error: 'Sexe invalide : utilisez M ou F.' }
  }

  const matchedClassroom = findOptionByNameOrId(classrooms, classroomRaw, (c) => c.name)
  if (!matchedClassroom) {
    return {
      rowNumber,
      summary,
      error: `Classe introuvable (« ${classroomRaw || 'vide'} »).`,
    }
  }

  if (!guardianLast || !guardianPhone) {
    return {
      rowNumber,
      summary,
      error: 'Le nom et le téléphone du tuteur sont obligatoires.',
    }
  }

  return {
    rowNumber,
    summary: `${firstName} ${lastName} → ${matchedClassroom.name}`,
    payload: {
      first_name: firstName,
      last_name: lastName,
      birth_date: birthDate,
      gender,
      classroom: matchedClassroom.id,
      guardians: [
        {
          first_name: guardianFirst,
          last_name: guardianLast,
          phone: guardianPhone,
          email: guardianEmail || undefined,
          relationship,
        },
      ],
    },
  }
}
