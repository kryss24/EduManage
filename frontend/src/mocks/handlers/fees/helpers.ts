import { HttpResponse } from 'msw'
import type { FeeConfigDto, FeeInstallmentInput } from '../../../api/types/fees'
import { mockDb, nextMockUuid } from '../../db'
import type { MockFeeConfigRecord, MockFeeInstallmentRecord } from '../../seed'

export function serializeFeeConfig(record: MockFeeConfigRecord): FeeConfigDto {
  const year = mockDb.years.find((y) => y.id === record.academic_year)
  const classroom = mockDb.classrooms.find((c) => c.id === record.classroom)
  return {
    id: record.id,
    school: record.school,
    academic_year: record.academic_year,
    academic_year_label: year?.label ?? classroom?.academic_year_label ?? '',
    is_year_archived: Boolean(year?.is_archived),
    classroom: record.classroom,
    classroom_name: classroom?.name ?? '',
    level_name: classroom?.level_name ?? '',
    total_amount: record.total_amount,
    installments: record.installments
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((inst) => ({ ...inst })),
    created_at: record.created_at,
    updated_at: record.updated_at,
  }
}

export function validateFeePayload(
  totalAmountRaw: unknown,
  installmentsRaw: unknown,
): { error: Response } | { totalAmount: number; installments: MockFeeInstallmentRecord[] } {
  if (
    typeof totalAmountRaw !== 'number' ||
    !Number.isInteger(totalAmountRaw) ||
    totalAmountRaw < 0
  ) {
    return {
      error: HttpResponse.json(
        {
          total_amount: [
            'Le montant total de la pension doit être un entier positif ou nul en FCFA.',
          ],
        },
        { status: 400 },
      ),
    }
  }

  if (!Array.isArray(installmentsRaw) || installmentsRaw.length === 0) {
    return {
      error: HttpResponse.json(
        { installments: ['Ajoutez au moins une tranche de paiement.'] },
        { status: 400 },
      ),
    }
  }

  const parsed: MockFeeInstallmentRecord[] = []
  let sum = 0

  for (let idx = 0; idx < installmentsRaw.length; idx += 1) {
    const item = installmentsRaw[idx] as Partial<FeeInstallmentInput> | undefined
    const label = (item?.label ?? '').trim()
    const amount = item?.amount
    const dueDate = (item?.due_date ?? '').trim()

    if (!label) {
      return {
        error: HttpResponse.json(
          { installments: [`Tranche ${idx + 1} : le libellé est obligatoire.`] },
          { status: 400 },
        ),
      }
    }
    if (
      typeof amount !== 'number' ||
      !Number.isInteger(amount) ||
      (totalAmountRaw > 0 ? amount <= 0 : amount < 0)
    ) {
      return {
        error: HttpResponse.json(
          {
            installments: [
              `Tranche "${label}" : le montant doit être un entier strictement positif en FCFA.`,
            ],
          },
          { status: 400 },
        ),
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return {
        error: HttpResponse.json(
          {
            installments: [
              `Tranche "${label}" : la date d'échéance doit être au format AAAA-MM-JJ.`,
            ],
          },
          { status: 400 },
        ),
      }
    }
    sum += amount
    parsed.push({
      id: nextMockUuid('f1000000'),
      order: idx + 1,
      label,
      amount,
      due_date: dueDate,
    })
  }

  if (sum !== totalAmountRaw) {
    return {
      error: HttpResponse.json(
        {
          installments: [
            'La somme des tranches doit être exactement égale au montant total de la pension.',
          ],
        },
        { status: 400 },
      ),
    }
  }

  return { totalAmount: totalAmountRaw, installments: parsed }
}
