import type { GradeGridRowDto } from '../../api/types/grades'
import type { ParsedImportRow } from '../../components/ui'
import type { ExcelTemplateSpec } from '../../utils/excel'
import { formatGradeNumber, parseGradeInput } from '../../utils/gradeCalculations'

export const GRADES_IMPORT_TEMPLATE: ExcelTemplateSpec = {
  fileName: 'modele-saisie-notes.xlsx',
  sheetName: 'Notes',
  columns: [
    {
      key: 'matricule',
      label: 'Matricule élève',
      required: true,
      description: 'Matricule exact de l’élève inscrit dans la classe.',
      example: 'DEMO-A-0001',
    },
    {
      key: 'note',
      label: 'Note (/20)',
      required: true,
      description: 'Nombre de 0 à 20 selon la précision de l’école (virgule ou point acceptés, vide pour effacer).',
      example: '14,5',
    },
  ],
  sampleRows: [{ matricule: 'DEMO-A-0001', note: '14,5' }],
}

export interface GradeExcelImportPayload {
  student: string
  value: number | null
}

export function parseGradeExcelRow(
  values: Record<string, string>,
  rowNumber: number,
  gridRows: GradeGridRowDto[],
  step?: number,
): ParsedImportRow<GradeExcelImportPayload> {
  const matricule = (values.matricule ?? '').trim()
  const rawNote = (values.note ?? '').trim()

  const matchedStudent = gridRows.find(
    (r) => r.matricule.toLowerCase() === matricule.toLowerCase(),
  )
  const parsed = parseGradeInput(rawNote, step)

  const errors: string[] = []
  if (!matricule) {
    errors.push('Matricule obligatoire.')
  } else if (!matchedStudent) {
    errors.push(`Élève "${matricule}" absent de cette classe.`)
  }
  if (!parsed.valid && parsed.error) {
    errors.push(parsed.error)
  }

  if (errors.length > 0 || !matchedStudent) {
    return {
      rowNumber,
      summary: matricule || `Ligne ${rowNumber}`,
      error: errors.join(' '),
    }
  }

  return {
    rowNumber,
    summary: `${matchedStudent.matricule} (${matchedStudent.last_name} ${matchedStudent.first_name}) → ${
      parsed.value !== null ? `${formatGradeNumber(parsed.value)} / 20` : 'Note effacée'
    }`,
    payload: {
      student: matchedStudent.student,
      value: parsed.value,
    },
  }
}
