import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { SCHOOL_A_ID, SCHOOL_B_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const HORIZON = '[DEMO] École Horizon'
const PALMIERS = '[DEMO] École Les Palmiers'
const LAURIERS = '[DEMO] École Les Lauriers'

function open(path: string) {
  seedMockSessionCookie('parent@ecole-demo-a.test')
  const { container } = renderApp([path])
  return { user: userEvent.setup(), container }
}

/** Parent d'une seule école, le cas le plus courant. */
function keepOnlyFirstSchool() {
  const parent = mockDb.users.find((u) => u.role === 'PARENT')!
  mockDb.guardians
    .filter((g) => g.user === parent.id && g.school !== SCHOOL_A_ID)
    .forEach((g) => (g.user = null))
  mockDb.parentLinkRequests.length = 0
}

describe('Un parent, plusieurs écoles : pages', () => {
  it('nomme l’école de chaque notification et filtre par école', async () => {
    const { user, container } = open('/parent/notifications')
    const filter = await screen.findByRole('group', { name: 'Filtrer par école' })
    expect(await screen.findAllByText(PALMIERS)).toHaveLength(5)
    expect(screen.getAllByText(HORIZON)).toHaveLength(2)

    await user.click(within(filter).getByRole('button', { name: /Horizon.*1 non lue/ }))
    await waitFor(() => expect(screen.queryByText(PALMIERS)).not.toBeInTheDocument())
    expect(screen.getAllByText(HORIZON)).toHaveLength(2)
    expect(screen.getByText('1 notification non lue')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    // Seule l'école affichée est marquée comme lue
    await user.click(screen.getByRole('button', { name: 'Tout marquer comme lu' }))
    await screen.findByText('Toutes les notifications sont lues')
    await screen.findByRole('link', { name: 'Notifications (3 non lues)' })
  })

  it('affiche l’école, les mots et les reçus de l’enfant choisi', async () => {
    const { user } = open('/parent')
    const children = await screen.findByRole('group', { name: 'Sélecteur d’enfant' })
    await within(children).findAllByText('Les Palmiers')
    await user.click(within(children).getByRole('button', { name: /Horizon$/ }))

    await screen.findByText(/kermesse de l’école/)
    expect(screen.queryByText(/jardin botanique/)).not.toBeInTheDocument()
    expect(screen.getAllByText(HORIZON).length).toBeGreaterThan(1)
    await user.click(await screen.findByRole('button', { name: 'Voir les reçus de paiement' }))
    await user.click(await screen.findByRole('button', { name: /^Voir le reçu / }))
    const receipt = await screen.findByRole('dialog', { name: /Reçu de paiement/ })
    expect(await within(receipt).findAllByText(/École Horizon/)).not.toHaveLength(0)
  })

  it('relie une nouvelle école quand le parent confirme', async () => {
    const { user, container } = open('/parent/profile')
    const slip = await screen.findByRole('region', { name: `Demande de ${LAURIERS}` })
    expect(slip).toHaveTextContent('Junior T.')
    expect(screen.queryByText(/Junior Tchoumi/)).not.toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()

    await user.click(within(slip).getByRole('button', { name: 'Confirmer' }))
    await screen.findByText(`${LAURIERS} est maintenant reliée à votre compte.`)
    await screen.findByText('Junior Tchoumi, CM1')
  })

  it('demande une confirmation avant de refuser', async () => {
    const { user } = open('/parent/profile')
    const slip = await screen.findByRole('region', { name: `Demande de ${LAURIERS}` })
    await user.click(within(slip).getByRole('button', { name: 'Ce n’est pas mon enfant' }))
    expect(mockDb.parentLinkRequests).toHaveLength(1)
    await user.click(within(slip).getByRole('button', { name: 'Oui, refuser' }))
    await screen.findByText(`La demande de ${LAURIERS} est refusée.`)
    expect(mockDb.parentLinkRequests).toHaveLength(0)
  })

  it('n’envoie une demande générale qu’à l’école choisie', async () => {
    const { user } = open('/parent/support')
    const recipient = await screen.findByLabelText('École et enfant concernés')
    expect(screen.getByRole('button', { name: 'Envoyer la demande' })).toBeDisabled()
    await user.selectOptions(recipient, SCHOOL_B_ID)
    await user.type(screen.getByLabelText('Objet'), 'Photo de classe')
    await user.type(screen.getByLabelText('Votre message'), 'Quel jour aura lieu la photo ?')
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
    const sent = await screen.findByRole('button', { name: /Photo de classe/ })
    expect(sent).toHaveTextContent(HORIZON)
    expect(mockDb.supportRequests.at(-1)!.school).toBe(SCHOOL_B_ID)
  })

  it('reste simple pour un parent d’une seule école', async () => {
    keepOnlyFirstSchool()
    const { user } = open('/parent/notifications')
    // L'école est tout de même nommée sur chaque notification
    await waitFor(() => expect(screen.getAllByText(PALMIERS)).toHaveLength(6))
    expect(screen.queryByRole('group', { name: 'Filtrer par école' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Profil' }))
    await screen.findByRole('heading', { name: 'Mes enfants (2)' })
    await user.click(screen.getByRole('link', { name: 'Assistance' }))
    await screen.findByLabelText('Au sujet de')
  })
})
