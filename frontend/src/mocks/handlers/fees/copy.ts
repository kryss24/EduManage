import { http, HttpResponse } from 'msw'
import type { FeeConfigDto } from '../../../api/types/fees'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import type { MockFeeInstallmentRecord, MockFeeConfigRecord } from '../../seed'
import { serializeFeeConfig } from './helpers'

export const feeCopyHandlers = [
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

    if (
      !body.source_classroom ||
      !Array.isArray(body.target_classrooms) ||
      body.target_classrooms.length === 0
    ) {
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
      const target = mockDb.classrooms.find((c) => c.id === targetId && c.school === auth.schoolId)
      if (!target) {
        return HttpResponse.json({ detail: 'Une classe cible est introuvable.' }, { status: 404 })
      }
      if (target.academic_year !== sourceClassroom.academic_year) {
        return HttpResponse.json(
          {
            target_classrooms: [
              'Toutes les classes cibles doivent appartenir à la même année scolaire.',
            ],
          },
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
        {
          code: 'fee_config_has_payments',
          detail: 'Des paiements dépendent de cette configuration.',
        },
        { status: 409 },
      )
    }
    mockDb.feeConfigs.splice(idx, 1)
    return new HttpResponse(null, { status: 204 })
  }),
]
