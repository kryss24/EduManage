import { http, HttpResponse } from 'msw'
import type { OwnSalaryDto } from '../../api/types/salaries'
import { formatMoney } from '../../utils/formatters'
import { applySimulation, authenticateBearer, mockDb } from '../db'
import { paginate, resolveScopedSchool } from '../helpers'
import { recordHours } from '../payroll'
import { buildMinimalPdfBytes } from '../pdfFixtures'

/** La fiche de l'enseignant connecté, dans l'école ouverte. */
export async function findOwnTeacher(request: Request) {
  const sim = await applySimulation()
  if (sim) return { error: sim }
  const user = authenticateBearer(request)
  if (!user) {
    return { error: HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 }) }
  }
  if (user.role !== 'TEACHER') {
    return {
      error: HttpResponse.json(
        { detail: "Vous n'avez pas la permission d'effectuer cette action." },
        { status: 403 },
      ),
    }
  }
  const scoped = resolveScopedSchool(request, user)
  if ('error' in scoped) return scoped
  return {
    teacher: mockDb.teachers.find((t) => t.user === user.id && t.school === scoped.schoolId),
  }
}

export const ownSalariesHandlers = [
  http.get('/api/teachers/me/salaries/', async ({ request }) => {
    const found = await findOwnTeacher(request)
    if ('error' in found) return found.error
    const { teacher } = found
    if (teacher) recordHours(teacher.school)
    const items: OwnSalaryDto[] = mockDb.salaryPayments
      .filter((p) => p.teacher === teacher?.id)
      .sort((a, b) => b.month.localeCompare(a.month) || b.paid_at.localeCompare(a.paid_at))
      .map((p) => ({
        id: p.id,
        reference: p.reference,
        month: p.month,
        amount: p.amount,
        payment_method: p.payment_method,
        status: p.status,
        paid_at: p.paid_at,
        cancellation_reason: p.cancellation_reason ?? null,
        lines: p.lines ?? [],
      }))
    return HttpResponse.json({
      ...paginate(items, new URL(request.url)),
      monthly_salary: teacher?.monthly_salary ?? null,
    })
  }),

  http.get('/api/teachers/me/salaries/:id/receipt.pdf', async ({ request, params }) => {
    const found = await findOwnTeacher(request)
    if ('error' in found) return found.error
    const { teacher } = found
    const payment = mockDb.salaryPayments.find(
      (p) => p.id === params.id && p.teacher === teacher?.id && p.status === 'VALID',
    )
    if (!payment || !teacher) {
      return HttpResponse.json({ detail: 'Salaire introuvable.' }, { status: 404 })
    }
    const pdf = buildMinimalPdfBytes([
      mockDb.schools.find((s) => s.id === payment.school)!.name,
      `RECU DE SALAIRE ${payment.reference}`,
      `Enseignant : ${teacher.first_name} ${teacher.last_name}`,
      `Mois : ${payment.month}`,
      `Montant : ${formatMoney(payment.amount).replace(/\s/g, ' ')}`,
    ])
    return new HttpResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="recu-${payment.reference}.pdf"`,
      },
    })
  }),
]
