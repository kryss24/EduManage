import type { AcademicYearDto, ClassroomCreateInput, LevelDto } from '../../api/generated/schema'
import type { ParsedImportRow } from '../../components/ui'
import { findOptionByNameOrId, type ExcelTemplateSpec } from '../../utils/excel'

export function buildClassroomsExcelTemplate(
  levels: LevelDto[],
  years: AcademicYearDto[],
  activeYear: AcademicYearDto | null,
): ExcelTemplateSpec {
  const levelExample = levels[0]?.name ?? 'CP1'
  const yearExample = activeYear?.label ?? years[0]?.label ?? '2025-2026'

  return {
    fileName: 'modele-import-classes.xlsx',
    sheetName: 'Classes',
    columns: [
      {
        key: 'name',
        label: 'Nom de la classe',
        required: true,
        aliases: ['nom', 'classe'],
        description: 'Nom de la classe (ex. CP1 A, CM2 B).',
        example: `${levelExample} C`,
        width: 22,
      },
      {
        key: 'level',
        label: 'Niveau',
        required: true,
        aliases: ['niveau_nom'],
        description: 'Nom exact d’un niveau configuré (ex. CP1, CE1, CM2).',
        example: levelExample,
        width: 18,
      },
      {
        key: 'academic_year',
        label: 'Année scolaire',
        required: !activeYear,
        aliases: ['annee', 'annee_scolaire'],
        description: `Libellé d’année scolaire non archivée (défaut : ${yearExample}).`,
        example: yearExample,
        width: 20,
      },
      {
        key: 'capacity',
        label: 'Capacité',
        required: false,
        aliases: ['capacite', 'places'],
        description: 'Nombre de places prévu, entier positif (facultatif).',
        example: '40',
        width: 12,
      },
    ],
    sampleRows: [
      { name: `${levelExample} C`, level: levelExample, academic_year: yearExample, capacity: '40' },
      { name: `${levelExample} D`, level: levelExample, academic_year: yearExample, capacity: '' },
    ],
  }
}

export function parseClassroomImportRow(
  values: Record<string, string>,
  rowNumber: number,
  levels: LevelDto[],
  years: AcademicYearDto[],
  activeYear: AcademicYearDto | null,
): ParsedImportRow<ClassroomCreateInput> {
  const name = (values.name ?? '').trim()
  const levelRaw = (values.level ?? '').trim()
  const yearRaw = (values.academic_year ?? '').trim()
  const capacityRaw = (values.capacity ?? '').trim()
  const summary = name || `Ligne ${rowNumber}`

  if (!name) {
    return { rowNumber, summary, error: 'Le nom de la classe est obligatoire.' }
  }

  const matchedLevel = findOptionByNameOrId(levels, levelRaw, (l) => l.name)
  if (!matchedLevel) {
    return {
      rowNumber,
      summary,
      error: `Niveau introuvable (« ${levelRaw || 'vide'} »).`,
    }
  }

  const matchedYear = yearRaw
    ? findOptionByNameOrId(years, yearRaw, (y) => y.label)
    : activeYear ?? undefined

  if (!matchedYear) {
    return {
      rowNumber,
      summary,
      error: `Année scolaire introuvable (« ${yearRaw || 'vide'} »).`,
    }
  }
  if (matchedYear.is_archived) {
    return {
      rowNumber,
      summary,
      error: `L’année ${matchedYear.label} est archivée (lecture seule).`,
    }
  }
  if (capacityRaw && !/^[1-9]\d{0,3}$/.test(capacityRaw)) {
    return {
      rowNumber,
      summary,
      error: `Capacité invalide (« ${capacityRaw} ») : indiquez un entier positif.`,
    }
  }

  return {
    rowNumber,
    summary: `${name} (${matchedLevel.name} · ${matchedYear.label})`,
    payload: {
      name,
      level: matchedLevel.id,
      academic_year: matchedYear.id,
      ...(capacityRaw ? { capacity: Number(capacityRaw) } : {}),
    },
  }
}
