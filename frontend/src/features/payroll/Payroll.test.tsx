import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { mockDb, resetMockDb } from '../../mocks/db'
import { recordHours } from '../../mocks/payroll'
import { getMockSchoolSettings } from '../../mocks/schoolSettings'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const ADMIN = 'admin@ecole-demo-a.test'
const CASHIER = 'caisse@ecole-demo-a.test'
const TEACHER = 'directeur@ecole-demo-a.test'
const MONTH = '2027-01'

const essomba = () => mockDb.teachers.find((t) => t.email === TEACHER)!
const ownHours = (month = MONTH) =>
  recordHours(SCHOOL_A_ID).filter((h) => h.teacher === essomba().id && h.date.startsWith(month))
const waiting = (month = MONTH) => ownHours(month).filter((h) => h.status === 'PENDING')

/** Un mercredi de février : janvier est terminé, il reste trois cours à valider. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T16:00:00') })
  resetMockDb({ latencyMs: 0 })
})
afterEach(() => vi.useRealTimers())

const open = (email: string, path: string) => {
  seedMockSessionCookie(email)
  renderApp([path])
  return userEvent.setup()
}

describe('Heures des vacataires', () => {
  it('montre le mois, puis valide les cours cochés et rejette l’autre avec un motif', async () => {
    const user = open(ADMIN, `/finance?tab=hours&month=${MONTH}`)
    expect(await screen.findByText(/^3 h à valider\./)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Voir les heures de Paul Essomba' }))

    expect(await screen.findByRole('heading', { name: 'Heures de Paul Essomba' })).toBeVisible()
    expect(await axe(document.body)).toHaveNoViolations()
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(4)
    await user.click(boxes[1]!)
    await user.click(screen.getByRole('button', { name: 'Valider les 2 cours' }))
    expect(await screen.findByText('2 cours validés.')).toBeInTheDocument()
    expect(waiting()).toHaveLength(1)

    await user.click(await screen.findByRole('button', { name: /^Voir / }))
    await user.click(screen.getByRole('button', { name: 'Rejeter' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Indiquez le motif du rejet.')
    await user.type(screen.getByLabelText('Motif du rejet'), 'Cours assuré par un collègue')
    await user.click(screen.getByRole('button', { name: 'Rejeter' }))
    expect(await screen.findByText('Cours rejeté.')).toBeInTheDocument()
    expect(waiting()).toHaveLength(0)
    expect(await screen.findByText('Aucun cours à valider.')).toBeInTheDocument()
  })

  it('valide à la main un cours non compté, et revient sur une décision', async () => {
    const user = open(ADMIN, `/finance/hours/${essomba().id}?month=${MONTH}`)
    await user.click(await screen.findByRole('button', { name: /^Rejetées et non comptées/ }))
    const row = screen.getAllByRole('row').find((r) => within(r).queryByText('Non comptée'))!
    await user.click(within(row).getByRole('button'))
    expect(screen.getByText(/^Non compté : /)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(await screen.findByText('Cours validé.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Validées/ }))
    await user.click(screen.getAllByRole('button', { name: /^Voir / })[0]!)
    await user.click(screen.getByRole('button', { name: 'Retirer la décision' }))
    expect(await screen.findByText('Décision retirée.')).toBeInTheDocument()
  })

  it('corrige un cours déjà payé sur le salaire suivant', async () => {
    const paid = recordHours(SCHOOL_A_ID).find((h) => h.salary && !h.correction)!
    const user = open(ADMIN, `/finance/hours/${paid.teacher}?month=${MONTH}`)
    await user.click(await screen.findByRole('button', { name: /^Validées/ }))
    // Le premier de la liste est déjà corrigé
    await user.click(screen.getAllByRole('button', { name: /^Voir / })[1]!)
    expect(screen.queryByRole('button', { name: 'Rejeter' })).toBeNull()
    await user.type(screen.getByLabelText('Motif de la correction'), 'Cours non donné')
    await user.click(screen.getByRole('button', { name: 'Retirer du prochain salaire' }))
    expect(await screen.findByText(/Correction notée/)).toBeInTheDocument()
    const corrected = recordHours(SCHOOL_A_ID).filter((h) => h.correction)
    expect(corrected.map((h) => h.correction!.minutes)).toEqual([-60, -60])
  })

  it('laisse lire la caisse, sans rien décider', async () => {
    const user = open(CASHIER, `/finance/hours/${essomba().id}?month=${MONTH}`)
    await user.click((await screen.findAllByRole('button', { name: /^Voir / }))[0]!)
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Valider/ })).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('explique une offre sans paie à l’heure et un mois sans pointage', async () => {
    const user = open(ADMIN, `/finance?tab=hours&month=${MONTH}`)
    await user.selectOptions(await screen.findByLabelText('Mois'), '2026-11')
    expect(await screen.findByText('Aucune heure relevée pour ce mois')).toBeInTheDocument()
    mockDb.schools.find((s) => s.id === SCHOOL_A_ID)!.plan = 'STANDARD'
    await user.selectOptions(screen.getByLabelText('Mois'), MONTH)
    expect(
      await screen.findByText('Paie à l’heure non comprise dans votre offre'),
    ).toBeInTheDocument()
  })
})

describe('Payer un vacataire', () => {
  const openPayment = async (user: ReturnType<typeof userEvent.setup>) => {
    const row = (await screen.findAllByRole('row')).find((r) => within(r).queryByText(TEACHER))!
    expect(row).toHaveTextContent(/1\s500 FCFA l’heure/)
    await user.click(within(row).getByRole('button', { name: 'Payer le salaire' }))
    return screen.findByRole('dialog', { name: 'Payer le salaire de Paul Essomba' })
  }

  it('attend la validation, puis paie le montant calculé', async () => {
    const user = open(CASHIER, '/finance?tab=salaries')
    await user.clear(await screen.findByLabelText('Mois de paie'))
    await user.type(screen.getByLabelText('Mois de paie'), MONTH)
    let dialog = await openPayment(user)
    expect(await within(dialog).findByText(/3 h attendent encore/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Confirmer le paiement' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))

    for (const hour of waiting()) Object.assign(hour, { status: 'VALIDATED', decided_at: 'x' })
    dialog = await openPayment(user)
    const confirm = within(dialog).getByRole('button', { name: 'Confirmer le paiement' })
    await waitFor(() => expect(confirm).toBeEnabled())
    expect(within(dialog).queryByLabelText(/Montant du versement/)).toBeNull()
    expect(await axe(dialog)).toHaveNoViolations()
    await user.click(confirm)
    expect(await screen.findByText(/^Salaire payé pour Paul Essomba/)).toBeInTheDocument()
    const payment = mockDb.salaryPayments.at(-1)!
    const validated = ownHours().filter((h) => h.status === 'VALIDATED')
    expect(payment.amount).toBe(validated.length * 1500)
    expect(ownHours().every((h) => h.salary === payment.id)).toBe(true)
  })
})

describe('Permanents', () => {
  it('propose une retenue, que la direction change ou refuse', async () => {
    const user = open(ADMIN, `/finance?tab=hours&view=permanents&month=${MONTH}`)
    const row = (await screen.findAllByRole('row')).find((r) => within(r).queryByText('À décider'))!
    await user.click(within(row).getByRole('button'))
    expect(screen.getByText(/^Retenue proposée/)).toBeInTheDocument()
    const amount = screen.getByLabelText('Montant de la retenue')
    await user.clear(amount)
    await user.type(amount, '900000')
    await user.type(screen.getByLabelText(/^Motif/), 'Absence non prévenue')
    await user.click(screen.getByRole('button', { name: 'Appliquer la retenue' }))
    expect(await screen.findByText(/rester sous le salaire/)).toBeInTheDocument()
    await user.clear(amount)
    await user.type(amount, '2000')
    await user.click(screen.getByRole('button', { name: 'Appliquer la retenue' }))
    expect(await screen.findByText('Retenue notée.')).toBeInTheDocument()
    expect(mockDb.payroll!.deductions.at(-1)).toMatchObject({ amount: 2000, month: MONTH })
  })

  it('montre le relevé sans retenue si l’école n’en propose pas', async () => {
    mockDb.schoolSettings.set(SCHOOL_A_ID, {
      ...getMockSchoolSettings(SCHOOL_A_ID),
      suggest_deductions: false,
    })
    open(ADMIN, `/finance?tab=hours&view=permanents&month=${MONTH}`)
    expect(await screen.findByText(/Aucune retenue n’est proposée/)).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Retenue' })).toBeNull()
  })
})

describe('Mes heures', () => {
  it('montre à l’enseignant chaque cours, sa décision et ses versements', async () => {
    const [rejected] = waiting()
    Object.assign(rejected!, { status: 'REJECTED', reason: 'salle vide', decided_at: 'x' })
    const user = open(TEACHER, '/my-salaries')
    await user.click(await screen.findByRole('button', { name: /Enseignant/ }))
    await user.click(await screen.findByRole('link', { name: 'Mes salaires' }))
    await user.selectOptions(await screen.findByLabelText('Mois'), MONTH)
    expect(await screen.findByText('2 h attendent la validation de l’école')).toBeInTheDocument()
    expect(screen.getByText('Motif : salle vide')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mes versements' }))
    expect(await screen.findByText(/Reçu cette année/)).toBeInTheDocument()
  })

  it('reste absent pour un salaire fixe', async () => {
    open('enseignant.cp1.fr@ecole-demo-a.test', '/my-salaries')
    expect(await screen.findByText(/Reçu cette année/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mes heures' })).toBeNull()
  })
})

describe('Réglages « Heures et paie »', () => {
  it('refuse un délai impossible, puis enregistre', async () => {
    const user = open(ADMIN, '/settings?tab=hours')
    const delay = await screen.findByLabelText(/Ne pas compter le cours/)
    await user.clear(delay)
    await user.type(delay, '300')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/entre 1 et 240/)).toBeInTheDocument()
    await user.clear(delay)
    await user.type(delay, '45')
    await user.click(screen.getByLabelText(/Proposer une retenue/))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/^Réglages enregistrés/)
    expect(getMockSchoolSettings(SCHOOL_A_ID)).toMatchObject({
      uncounted_after_minutes: 45,
      suggest_deductions: false,
    })
  })
})
