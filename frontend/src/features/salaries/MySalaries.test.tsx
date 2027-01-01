import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import * as download from '../../utils/download'
import { ownSalaryLines } from './ownSalaryLines'

const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const YEAR = { start_date: '2025-09-08', end_date: '2026-06-30' }

afterEach(() => vi.restoreAllMocks())

function ownPayments() {
  const user = mockDb.users.find((u) => u.email === TEACHER)!
  const teacher = mockDb.teachers.find((t) => t.user === user.id)!
  return mockDb.salaryPayments.filter((p) => p.teacher === teacher.id)
}

describe('Mes salaires', () => {
  it('montre chaque mois, le motif d’une annulation et le total réellement reçu', async () => {
    const user = userEvent.setup()
    const save = vi.spyOn(download, 'triggerBlobDownload').mockImplementation(() => undefined)
    // Le versement qui remplaçait l'annulé n'a pas encore eu lieu
    const redone = ownPayments().find((p) => p.month === '2025-11' && p.status === 'VALID')!
    mockDb.salaryPayments = mockDb.salaryPayments.filter((p) => p !== redone)
    seedMockSessionCookie(TEACHER)
    renderApp(['/my-salaries'])

    const rows = await screen.findAllByRole('row')
    const [, september] = rows
    expect(september).toHaveTextContent(/^Septembre.*28 sept\. 2025.*Payé/)
    const [cancelled, unpaid] = rows.filter((row) => within(row).queryByText('Novembre'))
    expect(cancelled).toHaveTextContent('Annulé')
    expect(cancelled).toHaveTextContent('Erreur de numéro')
    expect(within(cancelled!).queryByRole('button')).toBeNull()
    expect(unpaid).toHaveTextContent('Pas encore payé')

    const valid = ownPayments().filter((p) => p.status === 'VALID' && p.month <= '2026-08')
    const total = valid.reduce((sum, p) => sum + p.amount, 0)
    const shown = screen.getByText(/Reçu cette année/).textContent!.replace(/\D/g, '')
    expect(Number(shown)).toBe(total)

    await user.click(screen.getByRole('button', { name: 'Reçu de septembre' }))
    await vi.waitFor(() => expect(save).toHaveBeenCalled())
    expect(save.mock.calls[0]![1]).toMatch(/^recu-SAL-2025-\d+\.pdf$/)
  })

  it('n’existe que dans l’espace enseignant', async () => {
    seedMockSessionCookie('admin@ecole-demo-a.test')
    renderApp(['/my-salaries'])
    expect(await screen.findByText(/accès non autorisé/i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mes salaires' })).toBeNull()
  })
})

describe('ownSalaryLines', () => {
  const payment = (month: string, status: 'VALID' | 'CANCELLED', paid_at: string) => ({
    id: paid_at,
    reference: 'SAL',
    month,
    amount: 1,
    payment_method: 'CASH' as const,
    status,
    paid_at,
    cancellation_reason: null,
    lines: [],
  })

  it('garde un salaire de vacances sans réclamer les autres mois d’été', () => {
    const lines = ownSalaryLines(YEAR, [
      payment('2026-07', 'VALID', '2026-07-28'),
      payment('2026-09', 'VALID', '2026-09-28'),
    ])
    expect(lines).toHaveLength(11)
    expect(lines.at(-1)).toMatchObject({ month: '2026-07', payment: { status: 'VALID' } })
  })

  it('place le versement annulé avant celui qui le remplace', () => {
    const lines = ownSalaryLines(YEAR, [
      payment('2025-09', 'VALID', '2025-09-30'),
      payment('2025-09', 'CANCELLED', '2025-09-28'),
    ])
    expect(lines.slice(0, 3).map((line) => line.payment?.status)).toEqual([
      'CANCELLED',
      'VALID',
      undefined,
    ])
  })
})
