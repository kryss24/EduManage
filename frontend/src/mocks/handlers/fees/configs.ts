import { http, HttpResponse } from 'msw'
import type { FeeClassroomOverviewDto } from '../../../api/types/fees'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess, validateOrdering, applySort, paginate } from '../../helpers'
import type { MockFeeConfigRecord } from '../../seed'
import { serializeFeeConfig, validateFeePayload } from './helpers'

export const feeConfigHandlers = [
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
      : (schoolYears.find((y) => y.is_active) ?? schoolYears[0])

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

    let items = mockDb.feeConfigs.filter((f) => f.school === auth.schoolId).map(serializeFeeConfig)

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
      return HttpResponse.json(
        { classroom: ['Classe introuvable dans cette école.'] },
        { status: 400 },
      )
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
]
