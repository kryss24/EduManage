import type {
  FeeClassroomOverviewDto,
  FeeConfigCreateInput,
  FeeInstallmentInput,
} from '../../api/types/fees'
import type { ParsedImportRow } from '../../components/ui'
import { normalizeIsoDateInput, type ExcelTemplateSpec } from '../../utils/excel'

export const FEES_IMPORT_TEMPLATE: ExcelTemplateSpec = {
  fileName: 'modele-configurations-pension.xlsx',
  sheetName: 'Pensions',
  columns: [
    {
      key: 'classe',
      label: 'Nom de la classe',
      required: true,
      description: 'Nom exact de la classe dans l’année sélectionnée (ex. CM1).',
      example: 'CM1',
    },
    {
      key: 'montant_total_fcfa',
      label: 'Montant total (FCFA)',
      required: true,
      description: 'Entier en FCFA égal à la somme des tranches.',
      example: '160000',
    },
    {
      key: 'tranche_1_libelle',
      label: 'Libellé tranche 1',
      required: true,
      description: 'Ex. Inscription.',
      example: 'Inscription',
    },
    {
      key: 'tranche_1_montant',
      label: 'Montant tranche 1 (FCFA)',
      required: true,
      description: 'Entier strictement positif.',
      example: '50000',
    },
    {
      key: 'tranche_1_echeance',
      label: 'Échéance tranche 1 (AAAA-MM-JJ)',
      required: true,
      description: 'Format AAAA-MM-JJ ou JJ/MM/AAAA.',
      example: '2025-09-15',
    },
    {
      key: 'tranche_2_libelle',
      label: 'Libellé tranche 2',
      required: false,
      description: 'Optionnel si payé en 1 fois.',
      example: 'Tranche 1',
    },
    {
      key: 'tranche_2_montant',
      label: 'Montant tranche 2 (FCFA)',
      required: false,
      description: 'Entier positif.',
      example: '60000',
    },
    {
      key: 'tranche_2_echeance',
      label: 'Échéance tranche 2 (AAAA-MM-JJ)',
      required: false,
      description: 'Format AAAA-MM-JJ.',
      example: '2025-11-15',
    },
    {
      key: 'tranche_3_libelle',
      label: 'Libellé tranche 3',
      required: false,
      description: 'Optionnel.',
      example: 'Tranche 2',
    },
    {
      key: 'tranche_3_montant',
      label: 'Montant tranche 3 (FCFA)',
      required: false,
      description: 'Entier positif.',
      example: '50000',
    },
    {
      key: 'tranche_3_echeance',
      label: 'Échéance tranche 3 (AAAA-MM-JJ)',
      required: false,
      description: 'Format AAAA-MM-JJ.',
      example: '2026-02-15',
    },
    {
      key: 'tranche_4_libelle',
      label: 'Libellé tranche 4',
      required: false,
      description: 'Optionnel.',
      example: '',
    },
    {
      key: 'tranche_4_montant',
      label: 'Montant tranche 4 (FCFA)',
      required: false,
      description: 'Entier positif.',
      example: '',
    },
    {
      key: 'tranche_4_echeance',
      label: 'Échéance tranche 4 (AAAA-MM-JJ)',
      required: false,
      description: 'Format AAAA-MM-JJ.',
      example: '',
    },
  ],
  sampleRows: [
    {
      classe: 'CM1',
      montant_total_fcfa: '160000',
      tranche_1_libelle: 'Inscription',
      tranche_1_montant: '50000',
      tranche_1_echeance: '2025-09-15',
      tranche_2_libelle: 'Tranche 1',
      tranche_2_montant: '60000',
      tranche_2_echeance: '2025-11-15',
      tranche_3_libelle: 'Tranche 2',
      tranche_3_montant: '50000',
      tranche_3_echeance: '2026-02-15',
    },
  ],
}

export function parseFeeConfigExcelRow(
  values: Record<string, string>,
  rowNumber: number,
  classrooms: FeeClassroomOverviewDto[],
): ParsedImportRow<FeeConfigCreateInput> {
  const className = (values.classe ?? '').trim()
  const rawTotal = (values.montant_total_fcfa ?? '').trim().replace(/\s+/g, '')
  const matchedClassroom = classrooms.find(
    (c) => c.classroom_name.toLowerCase() === className.toLowerCase(),
  )

  const errors: string[] = []
  if (!className) {
    errors.push('Classe obligatoire.')
  } else if (!matchedClassroom) {
    errors.push(`Classe "${className}" introuvable pour cette année.`)
  }

  const totalAmount = Number(rawTotal)
  if (!rawTotal || !Number.isInteger(totalAmount) || totalAmount < 0) {
    errors.push('Montant total invalide (entier FCFA >= 0 requis).')
  }

  const installments: FeeInstallmentInput[] = []
  for (let i = 1; i <= 4; i += 1) {
    const label = (values[`tranche_${i}_libelle`] ?? '').trim()
    const rawAmount = (values[`tranche_${i}_montant`] ?? '').trim().replace(/\s+/g, '')
    const rawDue = (values[`tranche_${i}_echeance`] ?? '').trim()
    if (!label && !rawAmount && !rawDue) continue

    const amount = Number(rawAmount)
    const dueDate = normalizeIsoDateInput(rawDue)
    if (!label) {
      errors.push(`Tranche ${i} : libellé manquant.`)
    }
    if (!rawAmount || !Number.isInteger(amount) || (totalAmount > 0 ? amount <= 0 : amount < 0)) {
      errors.push(`Tranche ${i} : montant entier invalide.`)
    }
    if (!dueDate) {
      errors.push(`Tranche ${i} : date d'échéance invalide (AAAA-MM-JJ).`)
    }
    if (label && Number.isInteger(amount) && dueDate) {
      installments.push({ label, amount, due_date: dueDate })
    }
  }

  if (installments.length === 0) {
    errors.push('Au moins une tranche valide est requise.')
  } else if (Number.isInteger(totalAmount)) {
    const sum = installments.reduce((acc, item) => acc + item.amount, 0)
    if (sum !== totalAmount) {
      errors.push(`Somme des tranches (${sum}) ≠ total (${totalAmount}).`)
    }
  }

  if (errors.length > 0 || !matchedClassroom) {
    return {
      rowNumber,
      summary: className || `Ligne ${rowNumber}`,
      error: errors.join(' '),
    }
  }

  return {
    rowNumber,
    summary: `${matchedClassroom.classroom_name} — ${totalAmount} FCFA (${installments.length} tranches)`,
    payload: {
      classroom: matchedClassroom.classroom,
      total_amount: totalAmount,
      installments,
    },
  }
}
