import { describe, expect, it } from 'vitest'
import { buildClassroomsExcelTemplate, parseClassroomImportRow } from '../features/academics/excelTemplate'
import { parseSchoolImportRow, SCHOOLS_EXCEL_TEMPLATE } from '../features/schools/excelTemplate'
import {
  buildUsersExcelTemplate,
  LEVELS_EXCEL_TEMPLATE,
  parseAcademicYearImportRow,
  parseLevelImportRow,
  parseUserImportRow,
  YEARS_EXCEL_TEMPLATE,
} from '../features/settings/excelTemplates'
import { buildStudentsExcelTemplate, parseStudentImportRow } from '../features/students/excelTemplate'
import { buildSubjectsExcelTemplate, parseSubjectImportRow } from '../features/subjects/excelTemplate'
import { buildTeachersExcelTemplate, parseTeacherImportRow } from '../features/teachers/excelTemplate'
import {
  buildXlsxBlob,
  buildXlsxBytes,
  excelSerialToIsoDate,
  normalizeIsoDateInput,
  parseCsvText,
  parseSpreadsheetFile,
} from './excel'

describe('Utilitaire Excel (.xlsx et .csv)', () => {
  it('génère un modèle .xlsx valide et le relit intégralement avec correspondance des colonnes', async () => {
    const blob = buildXlsxBlob(LEVELS_EXCEL_TEMPLATE)
    expect(blob.size).toBeGreaterThan(200)
    const bytes = buildXlsxBytes(LEVELS_EXCEL_TEMPLATE)
    const file = new File([bytes.slice()], LEVELS_EXCEL_TEMPLATE.fileName, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    const result = await parseSpreadsheetFile(file, LEVELS_EXCEL_TEMPLATE.columns)
    expect(result.sheetName).toBe('Niveaux')
    expect(result.missingRequiredColumns).toEqual([])
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0]!.rowNumber).toBe(2)
    expect(result.rows[0]!.values.name).toBe('SIL')
    expect(result.rows[0]!.values.order).toBe('1')

    const parsed = parseLevelImportRow(result.rows[0]!.values, result.rows[0]!.rowNumber)
    expect(parsed.error).toBeUndefined()
    expect(parsed.payload).toEqual({ name: 'SIL', order: 1 })
  })

  it('lit un fichier CSV UTF-8 avec séparateur point-virgule et détecte les colonnes manquantes', async () => {
    const csvContent = '\uFEFF"Nom";"Ordre"\r\n"CE1";3\r\n"CE2";4'
    const matrix = parseCsvText(csvContent)
    expect(matrix).toEqual([
      ['Nom', 'Ordre'],
      ['CE1', '3'],
      ['CE2', '4'],
    ])

    const csvFile = new File([csvContent], 'niveaux.csv', { type: 'text/csv' })
    const parsed = await parseSpreadsheetFile(csvFile, LEVELS_EXCEL_TEMPLATE.columns)
    expect(parsed.missingRequiredColumns).toEqual([])
    expect(parsed.rows).toHaveLength(2)
    expect(parsed.rows[1]!.values.name).toBe('CE2')

    const invalidCsv = new File(['Ordre\n1'], 'incomplet.csv', { type: 'text/csv' })
    const missingResult = await parseSpreadsheetFile(invalidCsv, LEVELS_EXCEL_TEMPLATE.columns)
    expect(missingResult.missingRequiredColumns).toEqual(['Nom'])
  })

  it('convertit les dates Excel (numéro de série, JJ/MM/AAAA et AAAA-MM-JJ)', () => {
    expect(normalizeIsoDateInput('2018-04-12')).toBe('2018-04-12')
    expect(normalizeIsoDateInput('12/04/2018')).toBe('2018-04-12')
    expect(normalizeIsoDateInput('31/02/2020')).toBeNull()
    expect(excelSerialToIsoDate(43202)).toBe('2018-04-12')
  })

  it('rejette un fichier .xls binaire hérité ou un fichier vide', async () => {
    const emptyFile = new File([], 'vide.xlsx')
    await expect(parseSpreadsheetFile(emptyFile, LEVELS_EXCEL_TEMPLATE.columns)).rejects.toThrow(
      /vide/i,
    )

    const oleHeader = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    const xlsFile = new File([oleHeader], 'ancien.xls')
    await expect(parseSpreadsheetFile(xlsFile, LEVELS_EXCEL_TEMPLATE.columns)).rejects.toThrow(
      /\.xlsx ou \.csv/i,
    )
  })

  it('valide les modèles et parseurs Excel spécifiques de toutes les pages de création', () => {
    // Écoles
    expect(SCHOOLS_EXCEL_TEMPLATE.fileName).toBe('modele-import-ecoles.xlsx')
    expect(
      parseSchoolImportRow(
        { name: 'École Test', city: 'Douala', plan: 'PREMIUM', currency: 'xaf', is_active: 'oui' },
        2,
      ).payload,
    ).toEqual({
      name: 'École Test',
      city: 'Douala',
      plan: 'PREMIUM',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
    })
    expect(parseSchoolImportRow({ name: '', city: 'Douala', plan: 'STANDARD' }, 3).error).toMatch(
      /obligatoire/i,
    )
    expect(parseSchoolImportRow({ name: 'Test', city: 'Douala', plan: 'VIP' }, 4).error).toMatch(
      /forfait invalide/i,
    )

    // Utilisateurs
    expect(buildUsersExcelTemplate(true).fileName).toBe('modele-import-utilisateurs.xlsx')
    expect(
      parseUserImportRow(
        { email: 'admin@ecole.cm', first_name: 'Jean', last_name: 'Ndi', role: 'Administrateur' },
        2,
        false,
      ).error,
    ).toMatch(/SUPER_ADMIN/i)
    expect(
      parseUserImportRow(
        { email: 'prof@ecole.cm', first_name: 'Anne', last_name: 'Eto', role: 'Enseignant' },
        3,
        false,
      ).payload?.role,
    ).toBe('TEACHER')

    // Années scolaires
    expect(YEARS_EXCEL_TEMPLATE.fileName).toBe('modele-import-annees-scolaires.xlsx')
    expect(
      parseAcademicYearImportRow(
        { label: '2026-2027', start_date: '07/09/2026', end_date: '30/06/2027' },
        2,
      ).payload,
    ).toEqual({
      label: '2026-2027',
      start_date: '2026-09-07',
      end_date: '2027-06-30',
    })
    expect(
      parseAcademicYearImportRow(
        { label: '2026-2027', start_date: '2026-09-07', end_date: '2026-09-01' },
        3,
      ).error,
    ).toMatch(/postérieure/i)

    // Classes
    const levels = [{ id: 'lvl-1', name: 'CP1', order: 1, school: 's-1', created_at: '', updated_at: '' }]
    const years = [
      {
        id: 'yr-1',
        school: 's-1',
        label: '2025-2026',
        start_date: '2025-09-01',
        end_date: '2026-06-30',
        is_active: true,
        is_archived: false,
        sequences_count: 6,
        created_at: '',
        updated_at: '',
      },
    ]
    const classTemplate = buildClassroomsExcelTemplate(levels, years, years[0]!)
    expect(classTemplate.fileName).toBe('modele-import-classes.xlsx')
    expect(
      parseClassroomImportRow({ name: 'CP1 C', level: 'CP1', academic_year: '' }, 2, levels, years, years[0]!)
        .payload,
    ).toEqual({ name: 'CP1 C', level: 'lvl-1', academic_year: 'yr-1' })
    expect(
      parseClassroomImportRow({ name: 'CP1 C', level: 'Inconnu', academic_year: '' }, 3, levels, years, years[0]!)
        .error,
    ).toMatch(/niveau introuvable/i)
    const capacityRow = (capacity: string) =>
      parseClassroomImportRow({ name: 'CP1 C', level: 'CP1', academic_year: '', capacity }, 4, levels, years, years[0]!)
    expect(capacityRow('40').payload?.capacity).toBe(40)
    expect(capacityRow('0').error).toMatch(/capacité invalide/i)

    // Élèves
    const classrooms = [
      {
        id: 'cls-1',
        school: 's-1',
        name: 'CP1',
        level: 'lvl-1',
        level_name: 'CP1',
        academic_year: 'yr-1',
        academic_year_label: '2025-2026',
        students_count: 10,
        capacity: null,
        subjects_count: 0,
        created_at: '',
        updated_at: '',
      },
    ]
    expect(buildStudentsExcelTemplate(classrooms).fileName).toBe('modele-import-eleves.xlsx')
    expect(
      parseStudentImportRow(
        {
          first_name: 'Paul',
          last_name: 'Biya',
          birth_date: '05/03/2018',
          gender: 'Garçon',
          classroom: 'CP1',
          guardian_last_name: 'Biya',
          guardian_phone: '+237 670000011',
        },
        2,
        classrooms,
      ).payload?.gender,
    ).toBe('M')

    // Enseignants
    const teacherTpl = buildTeachersExcelTemplate(classrooms, true)
    expect(teacherTpl.columns.some((c) => c.key === 'monthly_salary')).toBe(true)
    expect(
      parseTeacherImportRow(
        {
          first_name: 'Hélène',
          last_name: 'Nkomo',
          email: 'helene@ecole.cm',
          language_section: 'FR',
          classrooms: 'CP1',
          monthly_salary: '150000',
        },
        2,
        classrooms,
        true,
      ).payload,
    ).toEqual({
      first_name: 'Hélène',
      last_name: 'Nkomo',
      email: 'helene@ecole.cm',
      phone: undefined,
      language_section: 'FR',
      monthly_salary: 150000,
      classroom_ids: ['cls-1'],
      is_active: true,
    })
    expect(
      parseTeacherImportRow(
        {
          first_name: 'Bad',
          last_name: 'Salary',
          email: 'bad@ecole.cm',
          language_section: 'EN',
          monthly_salary: '-10',
        },
        3,
        classrooms,
        true,
      ).error,
    ).toMatch(/salaire mensuel invalide/i)

    // Matières
    const teachers = [
      {
        id: 't-1',
        school: 's-1',
        user: null,
        first_name: 'Hélène',
        last_name: 'Nkomo',
        email: 'helene@ecole.cm',
        language_section: 'FR' as const,
        is_active: true,
        assignments: [],
        subjects_count: 0,
        created_at: '',
        updated_at: '',
      },
    ]
    expect(buildSubjectsExcelTemplate(classrooms, teachers).fileName).toBe(
      'modele-import-matieres.xlsx',
    )
    expect(
      parseSubjectImportRow(
        { classroom: 'CP1', name: 'Calcul', coefficient: '2', teacher: 'helene@ecole.cm' },
        2,
        classrooms,
        teachers,
      ).payload,
    ).toEqual({
      classroom: 'cls-1',
      teacher: 't-1',
      name: 'Calcul',
      coefficient: 2,
    })
    expect(
      parseSubjectImportRow(
        { classroom: 'CP1', name: 'Calcul', coefficient: '0', teacher: 'helene@ecole.cm' },
        3,
        classrooms,
        teachers,
      ).error,
    ).toMatch(/coefficient invalide/i)
  })
})
