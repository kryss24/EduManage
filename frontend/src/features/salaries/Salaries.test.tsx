import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const month = new Date().toISOString().slice(0, 7)

async function openSalaries(email: string, hasSeveralPosts = false) {
  const user = userEvent.setup()
  seedMockSessionCookie(email)
  const view = renderApp(['/finance?tab=salaries'])
  if (hasSeveralPosts) await user.click(await screen.findByRole('button', { name: /Caisse/ }))
  if (hasSeveralPosts) await user.click(await screen.findByRole('tab', { name: 'Salaires' }))
  await screen.findByRole('heading', { name: /Historique des versements/ })
  return { user, ...view }
}

describe('Salaires', () => {
  it('annule un versement avec un motif, puis laisse payer le mois à nouveau', async () => {
    const { user } = await openSalaries('admin@ecole-demo-a.test')
    const paid = mockDb.salaryPayments.find((p) => p.month === month)!
    await user.click(
      await screen.findByRole('button', { name: `Annuler le versement ${paid.reference}` }),
    )
    const dialog = await screen.findByRole('dialog', { name: /Annuler le versement/ })
    const confirm = within(dialog).getByRole('button', { name: 'Confirmer l’annulation' })
    await user.type(within(dialog).getByLabelText(/Motif/), 'Non')
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/Motif/), ', erreur de mois')
    expect(await axe(dialog)).toHaveNoViolations()
    await user.click(confirm)
    await screen.findByText(`Le versement ${paid.reference} est annulé.`)
    expect(paid.status).toBe('CANCELLED')
    expect(await screen.findByText('Non, erreur de mois')).toBeInTheDocument()
    const teacher = mockDb.teachers.find((t) => t.id === paid.teacher)!
    const row = (await screen.findAllByRole('row')).find((r) =>
      within(r).queryByText(teacher.email),
    )!
    expect(within(row).getByRole('button', { name: 'Payer le salaire' })).toBeInTheDocument()
  })

  it('ne propose pas l’annulation à la caisse, qui ne se paie pas elle-même', async () => {
    const cashier = mockDb.users.find(
      (u) => u.role === 'CASHIER' && u.schoolId === SCHOOL_A_ID,
    )!
    const teacher = mockDb.teachers.find(
      (t) =>
        t.school === SCHOOL_A_ID &&
        t.is_active &&
        !mockDb.salaryPayments.some((p) => p.teacher === t.id && p.month === month),
    )!
    teacher.user = cashier.id
    const { user } = await openSalaries(cashier.email, true)
    expect(screen.queryByRole('button', { name: /Annuler le versement/ })).toBeNull()
    const row = (await screen.findAllByRole('row')).find((r) =>
      within(r).queryByText(teacher.email),
    )!
    await user.click(within(row).getByRole('button', { name: 'Payer le salaire' }))
    await user.click(await screen.findByRole('button', { name: 'Confirmer le paiement' }))
    expect(
      await screen.findByText('La direction enregistre votre propre salaire.'),
    ).toBeInTheDocument()
  })
})
