import { MIN_CANCEL_REASON } from '../../../utils/paymentStatus'
import { http, HttpResponse } from 'msw'
import type { PaymentMethod } from '../../../api/types/payments'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { getMockSchoolSettings } from '../../schoolSettings'
import type { MockPaymentRecord } from '../../seed'
import { isReservedToDirection, serializePayment, VALID_METHODS } from './helpers'

/** Sans le montant ni le motif : la page de la pension dit le reste. */
function notifyPaymentCancelled(payment: MockPaymentRecord) {
  const student = mockDb.students.find((s) => s.id === payment.student)
  const guardians = mockDb.studentGuardians
    .filter((sg) => sg.student === payment.student)
    .map((sg) => sg.guardian)
  for (const { user } of mockDb.guardians.filter((g) => guardians.includes(g.id))) {
    if (!user) continue
    mockDb.parentNotifications.push({
      id: nextMockUuid('b3000000'),
      school: payment.school,
      parent_user: user,
      student_id: payment.student,
      title: 'Paiement annulé',
      message: `Un paiement pour ${student?.first_name ?? 'votre enfant'} a été annulé par l’école. Le reste à payer a été mis à jour.`,
      category: 'PAYMENT',
      link: `/parent?child=${payment.student}`,
      is_read: false,
      created_at: new Date().toISOString(),
    })
  }
}

export const paymentRecordingHandlers = [
  http.post('/api/payments/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'E')
    if ('error' in auth) return auth.error

    const idempotencyKey = (request.headers.get('Idempotency-Key') ?? '').trim()
    if (!idempotencyKey) {
      return HttpResponse.json(
        { detail: "L'en-tête Idempotency-Key est obligatoire pour enregistrer un paiement." },
        { status: 400 },
      )
    }

    const body = (await request.json()) as {
      student?: string
      installment?: string
      amount?: unknown
      payment_method?: PaymentMethod
      note?: string
    }

    const studentId = body.student ?? ''
    const installmentId = body.installment ?? ''
    const paymentMethod = body.payment_method
    const note = (body.note ?? '').trim()
    const payloadHash = JSON.stringify({
      student: studentId,
      installment: installmentId,
      amount: body.amount,
      payment_method: paymentMethod,
      note,
    })

    const scopedKey = `${auth.schoolId}:${idempotencyKey}`
    const existingIdem = mockDb.paymentIdempotencyRecords.get(scopedKey)
    if (existingIdem) {
      if (existingIdem.payloadHash !== payloadHash) {
        return HttpResponse.json(
          {
            code: 'idempotency_key_reused',
            detail: "Cette clé d'idempotence a déjà été utilisée pour un autre paiement.",
          },
          { status: 409 },
        )
      }
      const existingPayment = mockDb.payments.find((p) => p.id === existingIdem.paymentId)
      if (existingPayment) {
        return HttpResponse.json(serializePayment(existingPayment), { status: 200 })
      }
    }

    const student = mockDb.students.find((s) => s.id === studentId && s.school === auth.schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }
    if (isReservedToDirection(auth.user, auth.schoolId, student.id)) {
      return HttpResponse.json(
        {
          code: 'own_child_payment',
          detail: 'La direction enregistre les paiements de votre enfant.',
        },
        { status: 403 },
      )
    }

    const targetFeeConfig = mockDb.feeConfigs.find(
      (fc) =>
        fc.school === auth.schoolId && fc.installments.some((inst) => inst.id === installmentId),
    )
    if (!targetFeeConfig) {
      return HttpResponse.json(
        {
          code: 'fee_config_missing',
          detail: 'Tranche ou configuration de pension introuvable pour cette école.',
        },
        { status: 409 },
      )
    }

    const enrollment = mockDb.enrollments.find(
      (e) =>
        e.school === auth.schoolId &&
        e.student === student.id &&
        e.classroom === targetFeeConfig.classroom &&
        e.academic_year === targetFeeConfig.academic_year,
    )
    if (!enrollment) {
      return HttpResponse.json(
        { student: ["Cet élève n'est pas inscrit dans la classe de cette tranche."] },
        { status: 400 },
      )
    }

    const year = mockDb.years.find((y) => y.id === targetFeeConfig.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Année scolaire archivée : encaissement impossible.',
        },
        { status: 409 },
      )
    }

    if (!paymentMethod || !VALID_METHODS.has(paymentMethod)) {
      return HttpResponse.json({ payment_method: ['Mode de paiement invalide.'] }, { status: 400 })
    }

    if (!getMockSchoolSettings(auth.schoolId).accepted_payment_methods.includes(paymentMethod)) {
      return HttpResponse.json(
        { payment_method: ['Ce mode de paiement n’est pas accepté par l’école.'] },
        { status: 400 },
      )
    }

    const installment = targetFeeConfig.installments.find((i) => i.id === installmentId)!
    const alreadyPaid = mockDb.payments
      .filter(
        (p) =>
          p.school === auth.schoolId &&
          p.student === student.id &&
          p.installment === installment.id &&
          p.status === 'VALID',
      )
      .reduce((sum, p) => sum + p.amount, 0)
    const remaining = Math.max(0, installment.amount - alreadyPaid)

    if (remaining === 0) {
      return HttpResponse.json(
        {
          code: 'installment_already_paid',
          detail: 'Cette tranche est déjà entièrement soldée.',
        },
        { status: 409 },
      )
    }

    if (typeof body.amount !== 'number' || !Number.isInteger(body.amount) || body.amount <= 0) {
      return HttpResponse.json(
        { amount: ['Le montant doit être un entier strictement positif en FCFA.'] },
        { status: 400 },
      )
    }

    if (body.amount > remaining) {
      return HttpResponse.json(
        {
          amount: [
            `Le montant (${body.amount} FCFA) dépasse le reste à payer sur cette tranche (${remaining} FCFA).`,
          ],
        },
        { status: 400 },
      )
    }

    const nowIso = new Date().toISOString()
    const receiptYear = Number(nowIso.slice(0, 4)) || 2026
    const counterKey = `${auth.schoolId}:${receiptYear}`
    const nextSeq = (mockDb.paymentReceiptCounterBySchoolYear.get(counterKey) ?? 0) + 1
    mockDb.paymentReceiptCounterBySchoolYear.set(counterKey, nextSeq)
    const receiptNumber = `EDU-${receiptYear}-${String(nextSeq).padStart(6, '0')}`

    const created: MockPaymentRecord = {
      id: nextMockUuid('d0000000'),
      receipt_number: receiptNumber,
      school: auth.schoolId,
      academic_year: targetFeeConfig.academic_year,
      classroom: targetFeeConfig.classroom,
      student: student.id,
      installment: installment.id,
      amount: body.amount,
      payment_method: paymentMethod,
      note,
      status: 'VALID',
      paid_at: nowIso,
      recorded_by_name: `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email,
      cancelled_at: null,
      cancelled_by_name: null,
      cancellation_reason: null,
    }

    mockDb.payments.push(created)
    mockDb.feeConfigsWithPayments.add(targetFeeConfig.id)
    mockDb.studentsWithDependencies.add(student.id)
    mockDb.paymentIdempotencyRecords.set(scopedKey, {
      payloadHash,
      paymentId: created.id,
    })

    return HttpResponse.json(serializePayment(created), { status: 201 })
  }),

  http.post('/api/payments/:paymentId/cancel/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tuition_payments', 'A')
    if ('error' in auth) return auth.error

    const record = mockDb.payments.find(
      (p) => p.id === params.paymentId && p.school === auth.schoolId,
    )
    if (!record) {
      return HttpResponse.json({ detail: 'Paiement introuvable.' }, { status: 404 })
    }

    const year = mockDb.years.find((y) => y.id === record.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          code: 'year_archived',
          detail: 'Année scolaire archivée : annulation impossible.',
        },
        { status: 409 },
      )
    }

    if (record.status === 'CANCELLED') {
      return HttpResponse.json(
        {
          code: 'payment_already_cancelled',
          detail: 'Ce paiement a déjà été annulé.',
        },
        { status: 409 },
      )
    }

    const body = (await request.json()) as { reason?: string }
    const reason = (body.reason ?? '').trim()
    if (reason.length < MIN_CANCEL_REASON) {
      return HttpResponse.json(
        { reason: ["Le motif d'annulation est obligatoire (au moins 5 caractères)."] },
        { status: 400 },
      )
    }

    record.status = 'CANCELLED'
    record.cancelled_at = new Date().toISOString()
    record.cancelled_by_name =
      `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    record.cancellation_reason = reason
    notifyPaymentCancelled(record)

    return HttpResponse.json(serializePayment(record))
  }),
]
