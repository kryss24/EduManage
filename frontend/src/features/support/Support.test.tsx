import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { configureApiClient } from '../../api/client'
import { cancelPayment } from '../../api/resources/payments'
import { getSupportThread, sendSupportMessage } from '../../api/resources/support'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const ADMIN = 'admin@ecole-demo-a.test'
const OTHER_ADMIN = 'admin@ecole-demo-b.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'

const requestOf = (subject: string) => mockDb.supportRequests.find((r) => r.subject === subject)!

function open(email: string, path: string) {
  seedMockSessionCookie(email)
  renderApp([path])
  return userEvent.setup()
}

function actAs(email: string) {
  const user = mockDb.users.find((u) => u.email === email)!
  configureApiClient({
    getAccessToken: () => `mock-access-::${user.id}::1`,
    getSchoolId: () => null,
    refreshAccessToken: () => Promise.resolve(null),
    onSessionExpired: () => undefined,
  })
}

const panel = () => screen.findByRole('region', { name: 'Demande ouverte' })

describe('Demandes des parents, côté direction', () => {
  it('répond, puis garde la demande ouverte jusqu’à l’accord du parent', async () => {
    const user = open(ADMIN, '/support-requests')
    await user.click(await screen.findByRole('button', { name: /Livre de lecture/ }))
    const sheet = within(await panel())
    await sheet.findByRole('heading', { name: 'Livre de lecture' })
    expect(await screen.findByRole('button', { name: 'À traiter (2)' })).toBeInTheDocument()

    await user.type(sheet.getByLabelText('Votre réponse'), 'Il en reste au secrétariat.')
    // Une réponse commencée ne peut pas être perdue par erreur
    expect(sheet.getByRole('button', { name: /sans répondre/ })).toBeDisabled()
    await user.click(sheet.getByRole('checkbox', { name: 'Pour l’école, c’est réglé' }))
    await user.click(sheet.getByRole('button', { name: 'Envoyer' }))

    await waitFor(() => expect(sheet.getByLabelText('Votre réponse')).toHaveValue(''))
    expect(sheet.getByText('Il en reste au secrétariat.')).toBeInTheDocument()
    expect(sheet.getByText('pas encore réglé')).toBeInTheDocument()
    await screen.findByRole('button', { name: 'À traiter (1)' })
    // Elle a quitté la liste, mais reste affichée
    expect(sheet.getByRole('heading', { name: 'Livre de lecture' })).toBeInTheDocument()
    expect(requestOf('Livre de lecture').status).toBe('WAITING_PARENT')
  })

  it('clôt la demande quand le parent a déjà donné son accord', async () => {
    const user = open(ADMIN, '/support-requests')
    await user.click(await screen.findByRole('button', { name: /Changement de numéro/ }))
    const sheet = within(await panel())
    await user.click(
      await sheet.findByRole('button', { name: 'Marquer comme réglé sans répondre' }),
    )
    await sheet.findByText('Cette demande est réglée pour l’école et pour le parent.')
    expect(sheet.queryByLabelText('Votre réponse')).not.toBeInTheDocument()
  })

  it('filtre par statut et par recherche', async () => {
    const user = open(ADMIN, '/support-requests')
    await user.click(await screen.findByRole('button', { name: 'Réglées (1)' }))
    await screen.findByRole('button', { name: /Date de la deuxième tranche/ })
    await user.type(screen.getByRole('searchbox'), 'introuvable')
    await screen.findByText('Aucune demande ne correspond à cette recherche.')
  })

  it('montre l’erreur et garde le texte si la demande vient d’être réglée', async () => {
    const user = open(ADMIN, '/support-requests')
    await user.click(await screen.findByRole('button', { name: /Livre de lecture/ }))
    const sheet = within(await panel())
    server.use(
      http.post('/api/support-requests/:id/messages/', () =>
        HttpResponse.json(
          { detail: 'Cette demande est réglée.', code: 'support_request_resolved' },
          { status: 409 },
        ),
      ),
    )
    await user.type(await sheet.findByLabelText('Votre réponse'), 'Trop tard')
    await user.click(sheet.getByRole('button', { name: 'Envoyer' }))
    expect(await sheet.findByRole('alert')).toBeInTheDocument()
    expect(sheet.getByLabelText('Votre réponse')).toHaveValue('Trop tard')
  })

  it('refuse l’enseignant et l’autre école', async () => {
    const { id } = requestOf('Cantine du mercredi')
    for (const [email, status] of [
      [TEACHER, 403],
      [OTHER_ADMIN, 404],
    ] as const) {
      actAs(email)
      await expect(getSupportThread('school', id)).rejects.toMatchObject({ status })
    }
  })
})

describe('Demandes, côté parent', () => {
  it('continue l’échange, puis donne son accord', async () => {
    const user = open(PARENT, '/parent/support')
    await user.click(await screen.findByRole('button', { name: /Cantine du mercredi/ }))
    await screen.findByRole('heading', { name: 'Cantine du mercredi' })
    expect(screen.getByText('En attente de votre réponse')).toBeInTheDocument()
    // Le nom de la personne qui répond n'est pas montré au parent
    expect(screen.queryByText(/Paul Mbarga/)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Votre message'), 'Et pour son frère ?')
    await user.click(screen.getByRole('button', { name: 'Continuer l’échange' }))
    await screen.findByText('En attente de l’école')
    // Le nouveau message a retiré l'accord de l'école
    expect(requestOf('Cantine du mercredi').school_satisfied_at).toBeNull()

    await user.click(screen.getByRole('button', { name: 'C’est réglé pour moi' }))
    await screen.findByText('En attente de l’accord de l’école')
    expect(screen.queryByRole('button', { name: 'C’est réglé pour moi' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '← Mes demandes' }))
    await screen.findByRole('heading', { name: 'Écrire à l’école' })
  })

  it('ouvre la demande depuis la notification et la marque lue', async () => {
    actAs(ADMIN)
    const { id } = requestOf('Livre de lecture')
    await sendSupportMessage('school', id, { body: 'Il en reste.', resolved: true })
    const user = open(PARENT, '/parent/notifications')
    await user.click(await screen.findByRole('link', { name: 'Réponse de l’école' }))
    await screen.findByRole('heading', { name: 'Livre de lecture' })
    const notification = mockDb.parentNotifications.find((n) => n.link?.includes(id))!
    await waitFor(() => expect(notification.is_read).toBe(true))

    await user.click(screen.getByRole('button', { name: 'C’est réglé pour moi' }))
    await screen.findByText(/réglée pour vous et pour l’école/)
  })

  it('est prévenu de l’annulation d’un paiement, sans montant ni motif', async () => {
    actAs(ADMIN)
    const parentId = mockDb.users.find((u) => u.email === PARENT)!.id
    const guardian = mockDb.guardians.find((g) => g.user === parentId)!.id
    const children = mockDb.studentGuardians
      .filter((sg) => sg.guardian === guardian)
      .map((sg) => sg.student)
    const year = mockDb.years.find((y) => y.is_active)!.id
    const payment = mockDb.payments.find(
      (p) => children.includes(p.student) && p.status === 'VALID' && p.academic_year === year,
    )!
    await cancelPayment(payment.id, { reason: 'Chèque impayé' })
    const notice = mockDb.parentNotifications.at(-1)!
    expect(notice).toMatchObject({ title: 'Paiement annulé', parent_user: parentId })
    expect(notice.message).not.toMatch(/impayé|FCFA/)
  })
})
