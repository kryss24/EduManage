import type { ClassroomDto } from '../../api/generated/schema'
import type { SubjectInput, TeacherDto } from '../../api/types/teachersSubjects'
import type { ParsedImportRow } from '../../components/ui'
import { findOptionByNameOrId, normalizeHeaderKey, type ExcelTemplateSpec } from '../../utils/excel'

export function buildSubjectsExcelTemplate(
  classrooms: ClassroomDto[],
  teachers: TeacherDto[],
): ExcelTemplateSpec {
  const sampleClass = classrooms[0]?.name ?? 'CP1'
  const sampleTeacher = teachers[0]
    ? teachers[0].email || `${teachers[0].first_name} ${teachers[0].last_name}`
    : 'enseignant@ecole.cm'

  return {
    fileName: 'modele-import-matieres.xlsx',
    sheetName: 'Matières',
    columns: [
      {
        key: 'classroom',
        label: 'Classe',
        required: true,
        aliases: ['classe'],
        description: 'Nom exact de la classe cible (ex. CP1 A).',
        example: sampleClass,
        width: 18,
      },
      {
        key: 'name',
        label: 'Nom de la matière',
        required: true,
        aliases: ['matiere', 'nom'],
        description: 'Intitulé de la matière (unique par classe).',
        example: 'Histoire-Géographie',
        width: 24,
      },
      {
        key: 'coefficient',
        label: 'Coefficient',
        required: true,
        aliases: ['coef'],
        description: 'Entier supérieur ou égal à 1.',
        example: '2',
        width: 14,
      },
      {
        key: 'teacher',
        label: 'Enseignant (e-mail ou nom)',
        required: true,
        aliases: ['enseignant', 'professeur', 'email_enseignant'],
        description: 'Adresse e-mail ou nom complet d’un enseignant déjà affecté à la classe.',
        example: sampleTeacher,
        width: 30,
      },
    ],
    sampleRows: [
      {
        classroom: sampleClass,
        name: 'Histoire-Géographie',
        coefficient: '2',
        teacher: sampleTeacher,
      },
    ],
  }
}

function findTeacher(teachers: TeacherDto[], query: string): TeacherDto | undefined {
  const trimmed = query.trim()
  if (!trimmed) return undefined
  const lower = trimmed.toLowerCase()
  const norm = normalizeHeaderKey(trimmed)
  return teachers.find((t) => {
    const fullName = `${t.first_name} ${t.last_name}`.trim()
    const reverseName = `${t.last_name} ${t.first_name}`.trim()
    return (
      t.id.toLowerCase() === lower ||
      t.email.toLowerCase() === lower ||
      (t.phone ?? '').toLowerCase() === lower ||
      normalizeHeaderKey(fullName) === norm ||
      normalizeHeaderKey(reverseName) === norm
    )
  })
}

export function parseSubjectImportRow(
  values: Record<string, string>,
  rowNumber: number,
  classrooms: ClassroomDto[],
  teachers: TeacherDto[],
): ParsedImportRow<SubjectInput> {
  const classroomRaw = (values.classroom ?? '').trim()
  const name = (values.name ?? '').trim()
  const coeffRaw = (values.coefficient ?? '').trim()
  const teacherRaw = (values.teacher ?? '').trim()
  const summary = name ? `${name}${classroomRaw ? ` (${classroomRaw})` : ''}` : `Ligne ${rowNumber}`

  const matchedClassroom = findOptionByNameOrId(classrooms, classroomRaw, (c) => c.name)
  if (!matchedClassroom) {
    return { rowNumber, summary, error: `Classe introuvable (« ${classroomRaw || 'vide'} »).` }
  }
  if (!name) {
    return { rowNumber, summary, error: 'Le nom de la matière est obligatoire.' }
  }

  const coeff = Number(coeffRaw)
  if (!Number.isInteger(coeff) || coeff < 1) {
    return {
      rowNumber,
      summary,
      error: `Coefficient invalide (« ${coeffRaw} ») : entier >= 1 attendu.`,
    }
  }

  const matchedTeacher = findTeacher(teachers, teacherRaw)
  if (!matchedTeacher) {
    return {
      rowNumber,
      summary,
      error: `Enseignant introuvable (« ${teacherRaw || 'vide'} »).`,
    }
  }

  return {
    rowNumber,
    summary: `${name} (${matchedClassroom.name}, coef ${coeff})`,
    payload: {
      classroom: matchedClassroom.id,
      teacher: matchedTeacher.id,
      name,
      coefficient: coeff,
    },
  }
}
