import { http, HttpResponse } from 'msw'
import type {
  FeeClassroomOverviewDto,
  FeeConfigDto,
  FeeInstallmentInput,
} from '../../api/types/fees'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  applySort,
  paginate,
  requireFeatureAccess,
  validateOrdering,
} from '../helpers'
import type { MockFeeConfigRecord, MockFeeInstallmentRecord } from '../seed'

function serializeFeeConfig(record: MockFeeConfigRecord): FeeConfigDto {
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

function validateFeePayload(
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

export const feesHandlers = [
  http.get('/api/fees/overview/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    const schoolYears = mockDb.years
      .filter((y) => y.school === auth.schoolId)
      .sort((a, b) => (a.start_date < b.start_date ? 1 : -1))

    const url = new URL(request.url)
    const requestedYearId = url.searchParams.get('academic_year')
    const targetYear = requestedYearId
      ? schoolYears.find((y) => y.id === requestedYearId)
      : schoolYears.find((y) => y.is_active) ?? schoolYears[0]

    if (requestedYearId && !targetYear) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }

    const levelOrderById = new Map(
      mockDb.levels.filter((l) => l.school === auth.schoolId).map((l) => [l.id, l.order]),
    )

    const classrooms: FeeClassroomOverviewDto[] = targetYear
      ? mockDb.classrooms
          .filter((c) => c.school === auth.schoolId && c.academic_year === targetYear.id)
          .sort((a, b) => {
            const oa = levelOrderById.get(a.level) ?? 999
            const ob = levelOrderById.get(b.level) ?? 999
            if (oa !== ob) return oa - ob
            return a.name.localeCompare(b.name, 'fr')
          })
          .map((c) => {
            const cfg = mockDb.feeConfigs.find(
              (f) => f.school === auth.schoolId && f.classroom === c.id,
            )
            const studentsCount = mockDb.enrollments.filter((e) => e.classroom === c.id).length
            return {
              classroom: c.id,
              classroom_name: c.name,
              level_name: c.level_name,
              level_order: levelOrderById.get(c.level) ?? 999,
              students_count: studentsCount,
              is_configured: Boolean(cfg),
              config: cfg ? serializeFeeConfig(cfg) : null,
            }
          })
      : []

    return HttpResponse.json({
      academic_year: targetYear?.id ?? null,
      available_years: schoolYears.map((y) => ({
        id: y.id,
        label: y.label,
        is_active: y.is_active,
        is_archived: y.is_archived,
      })),
      classrooms,
    })
  }),

  http.get('/api/fees/configs/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['classroom_name', 'total_amount'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.feeConfigs
      .filter((f) => f.school === auth.schoolId)
      .map(serializeFeeConfig)

    const yearId = url.searchParams.get('academic_year')
    if (yearId) items = items.filter((f) => f.academic_year === yearId)
    const classroomId = url.searchParams.get('classroom')
    if (classroomId) items = items.filter((f) => f.classroom === classroomId)
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter(
        (f) =>
          f.classroom_name.toLowerCase().includes(search) ||
          f.academic_year_label.toLowerCase().includes(search),
      )
    }

    items = applySort(items, orderingOrErr ?? 'classroom_name', {
      classroom_name: (f) => f.classroom_name.toLowerCase(),
      total_amount: (f) => f.total_amount,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.put('/api/fees/classrooms/:classroomId/config/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'A')
    if ('error' in auth) return auth.error

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.classroomId && c.school === auth.schoolId,
    )
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }
    const year = mockDb.years.find((y) => y.id === classroom.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Impossible de modifier la pension sur une année scolaire archivée.',
        },
        { status: 409 },
      )
    }

    const body = (await request.json()) as {
      total_amount?: unknown
      installments?: unknown
    }
    const validated = validateFeePayload(body.total_amount, body.installments)
    if ('error' in validated) return validated.error

    const now = new Date().toISOString()
    const existing = mockDb.feeConfigs.find(
      (f) => f.school === auth.schoolId && f.classroom === classroom.id,
    )
    if (existing) {
      if (mockDb.feeConfigsWithPayments.has(existing.id)) {
        return HttpResponse.json(
          {
            code: 'fee_config_has_payments',
            detail: 'Des paiements existent déjà sur cette configuration.',
          },
          { status: 409 },
        )
      }
      existing.total_amount = validated.totalAmount
      existing.installments = validated.installments
      existing.updated_at = now
      return HttpResponse.json(serializeFeeConfig(existing))
    }

    const created: MockFeeConfigRecord = {
      id: nextMockUuid('f0000000'),
      school: auth.schoolId,
      academic_year: classroom.academic_year,
      classroom: classroom.id,
      total_amount: validated.totalAmount,
      installments: validated.installments,
      created_at: now,
      updated_at: now,
    }
    mockDb.feeConfigs.push(created)
    return HttpResponse.json(serializeFeeConfig(created))
  }),

  http.post('/api/fees/configs/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'A')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      classroom?: string
      total_amount?: unknown
      installments?: unknown
    }
    if (!body.classroom) {
      return HttpResponse.json({ classroom: ['Ce champ est obligatoire.'] }, { status: 400 })
    }
    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === auth.schoolId,
    )
    if (!classroom) {
      return HttpResponse.json({ classroom: ['Classe introuvable dans cette école.'] }, { status: 400 })
    }
    const year = mockDb.years.find((y) => y.id === classroom.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Impossible de configurer une pension sur une année scolaire archivée.',
        },
        { status: 409 },
      )
    }

    const duplicate = mockDb.feeConfigs.find(
      (f) => f.school === auth.schoolId && f.classroom === classroom.id,
    )
    if (duplicate) {
      return HttpResponse.json(
        {
          code: 'fee_config_already_exists',
          detail: 'Une configuration de pension existe déjà pour cette classe.',
        },
        { status: 409 },
      )
    }

    const validated = validateFeePayload(body.total_amount, body.installments)
    if ('error' in validated) return validated.error

    const now = new Date().toISOString()
    const created: MockFeeConfigRecord = {
      id: nextMockUuid('f0000000'),
      school: auth.schoolId,
      academic_year: classroom.academic_year,
      classroom: classroom.id,
      total_amount: validated.totalAmount,
      installments: validated.installments,
      created_at: now,
      updated_at: now,
    }
    mockDb.feeConfigs.push(created)
    return HttpResponse.json(serializeFeeConfig(created), { status: 201 })
  }),

  http.post('/api/fees/copy/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'A')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      source_classroom?: string
      target_classrooms?: string[]
      overwrite?: boolean
    }

    if (!body.source_classroom || !Array.isArray(body.target_classrooms) || body.target_classrooms.length === 0) {
      return HttpResponse.json(
        { target_classrooms: ['Sélectionnez au moins une classe cible.'] },
        { status: 400 },
      )
    }

    const sourceClassroom = mockDb.classrooms.find(
      (c) => c.id === body.source_classroom && c.school === auth.schoolId,
    )
    if (!sourceClassroom) {
      return HttpResponse.json({ detail: 'Classe source introuvable.' }, { status: 404 })
    }
    const sourceConfig = mockDb.feeConfigs.find(
      (f) => f.school === auth.schoolId && f.classroom === sourceClassroom.id,
    )
    if (!sourceConfig) {
      return HttpResponse.json(
        { source_classroom: ["La classe source n'a aucune configuration à copier."] },
        { status: 400 },
      )
    }

    const uniqueTargets = Array.from(new Set(body.target_classrooms)).filter(
      (id) => id !== sourceClassroom.id,
    )
    if (uniqueTargets.length === 0) {
      return HttpResponse.json(
        { target_classrooms: ['Choisissez au moins une autre classe cible.'] },
        { status: 400 },
      )
    }

    const targetObjects = []
    for (const targetId of uniqueTargets) {
      const target = mockDb.classrooms.find(
        (c) => c.id === targetId && c.school === auth.schoolId,
      )
      if (!target) {
        return HttpResponse.json({ detail: 'Une classe cible est introuvable.' }, { status: 404 })
      }
      if (target.academic_year !== sourceClassroom.academic_year) {
        return HttpResponse.json(
          { target_classrooms: ['Toutes les classes cibles doivent appartenir à la même année scolaire.'] },
          { status: 400 },
        )
      }
      const year = mockDb.years.find((y) => y.id === target.academic_year)
      if (year?.is_archived) {
        return HttpResponse.json(
          { code: 'year_archived', detail: 'Année archivée en lecture seule.' },
          { status: 409 },
        )
      }
      targetObjects.push(target)
    }

    if (!body.overwrite) {
      const alreadyConfigured = targetObjects.some((t) =>
        mockDb.feeConfigs.some((f) => f.school === auth.schoolId && f.classroom === t.id),
      )
      if (alreadyConfigured) {
        return HttpResponse.json(
          {
            code: 'target_already_configured',
            detail: 'Au moins une classe cible possède déjà une configuration.',
          },
          { status: 409 },
        )
      }
    }

    const now = new Date().toISOString()
    const updatedConfigs: FeeConfigDto[] = []

    for (const target of targetObjects) {
      const clonedInstallments: MockFeeInstallmentRecord[] = sourceConfig.installments.map(
        (inst, idx) => ({
          id: nextMockUuid('f1000000'),
          order: idx + 1,
          label: inst.label,
          amount: inst.amount,
          due_date: inst.due_date,
        }),
      )
      const existing = mockDb.feeConfigs.find(
        (f) => f.school === auth.schoolId && f.classroom === target.id,
      )
      if (existing) {
        if (mockDb.feeConfigsWithPayments.has(existing.id)) {
          return HttpResponse.json(
            {
              code: 'fee_config_has_payments',
              detail: `La classe ${target.name} a déjà des paiements enregistrés.`,
            },
            { status: 409 },
          )
        }
        existing.total_amount = sourceConfig.total_amount
        existing.installments = clonedInstallments
        existing.updated_at = now
        updatedConfigs.push(serializeFeeConfig(existing))
      } else {
        const created: MockFeeConfigRecord = {
          id: nextMockUuid('f0000000'),
          school: auth.schoolId,
          academic_year: target.academic_year,
          classroom: target.id,
          total_amount: sourceConfig.total_amount,
          installments: clonedInstallments,
          created_at: now,
          updated_at: now,
        }
        mockDb.feeConfigs.push(created)
        updatedConfigs.push(serializeFeeConfig(created))
      }
    }

    return HttpResponse.json({
      copied_count: updatedConfigs.length,
      configs: updatedConfigs,
    })
  }),

  http.delete('/api/fees/configs/:configId/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'A')
    if ('error' in auth) return auth.error

    const idx = mockDb.feeConfigs.findIndex(
      (f) => f.id === params.configId && f.school === auth.schoolId,
    )
    if (idx === -1) {
      return HttpResponse.json({ detail: 'Configuration introuvable.' }, { status: 404 })
    }
    const existing = mockDb.feeConfigs[idx]!
    const year = mockDb.years.find((y) => y.id === existing.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { code: 'year_archived', detail: 'Année archivée en lecture seule.' },
        { status: 409 },
      )
    }
    if (mockDb.feeConfigsWithPayments.has(existing.id)) {
      return HttpResponse.json(
        { code: 'fee_config_has_payments', detail: 'Des paiements dépendent de cette configuration.' },
        { status: 409 },
      )
    }
    mockDb.feeConfigs.splice(idx, 1)
    return new HttpResponse(null, { status: 204 })
  }),
]
