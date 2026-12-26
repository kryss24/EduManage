import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RouteErrorBoundary } from '../components/RouteErrorBoundary'
import { Modal } from '../components/ui'
import { server } from '../mocks/node'
import { renderApp, seedMockSessionCookie } from '../test/renderApp'

afterEach(() => {
  vi.restoreAllMocks()
})

async function openSupportForm() {
  const user = userEvent.setup()
  seedMockSessionCookie('parent@ecole-demo-a.test')
  renderApp(['/parent/support'])
  await screen.findByRole('heading', { name: 'Écrire à l’école' })
  const recipient = await screen.findByLabelText('École et enfant concernés')
  await within(recipient).findByRole('option', { name: /^Grace Kamga/ })
  await user.selectOptions(recipient, within(recipient).getByRole('option', { name: /^Grace Kamga/ }))
  await user.type(screen.getByLabelText('Objet'), 'Absence de lundi')
  await user.type(screen.getByLabelText('Votre message'), 'Grace sera absente lundi matin.')
  return user
}

describe('Continuité de la session', () => {
  it('redemande le mot de passe sans perdre la saisie quand la session expire', async () => {
    const user = await openSupportForm()
    const unauthorized = () => HttpResponse.json({ detail: 'expiré' }, { status: 401 })
    server.use(
      http.post('/api/parent/support-requests/', unauthorized, { once: true }),
      http.post('/api/auth/refresh/', unauthorized, { once: true }),
    )
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    const dialog = await screen.findByRole('dialog', { name: 'Votre session a expiré' })
    expect(within(dialog).queryByRole('button', { name: /fermer/i })).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/Mot de passe/), 'DemoPassword2026!')
    await user.click(within(dialog).getByRole('button', { name: 'Continuer' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Objet')).toHaveValue('Absence de lundi')
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
    await screen.findByText('Absence de lundi')
  })

  it('garde la session et la saisie pendant une coupure réseau', async () => {
    const user = await openSupportForm()
    server.use(
      http.post('/api/parent/support-requests/', () => HttpResponse.json({}, { status: 401 }), {
        once: true,
      }),
      http.post('/api/auth/refresh/', () => HttpResponse.error(), { once: true }),
    )
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    await screen.findByText(/impossible de joindre le serveur/i)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Objet')).toHaveValue('Absence de lundi')

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    fireEvent(window, new Event('offline'))
    expect(await screen.findByText('Hors connexion.')).toBeInTheDocument()
  })
})

describe('Robustesse de l’interface', () => {
  it('contient l’erreur d’une page et repart après une navigation', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    function Broken(): never {
      throw new Error('boum')
    }
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/a">
        <Broken />
      </RouteErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Cette page a rencontré un problème')
    rerender(
      <RouteErrorBoundary resetKey="/b">
        <p>Autre page</p>
      </RouteErrorBoundary>,
    )
    expect(screen.getByText('Autre page')).toBeInTheDocument()
  })

  it('garde le focus dans la fenêtre puis le rend au bouton d’ouverture', async () => {
    const user = userEvent.setup()
    function Demo() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Ouvrir</button>
          <Modal isOpen={open} onClose={() => setOpen(false)} title="Essai">
            <input aria-label="Nom" />
            <button>Valider</button>
          </Modal>
        </>
      )
    }
    render(<Demo />)
    await user.click(screen.getByRole('button', { name: 'Ouvrir' }))
    expect(screen.getByLabelText('Nom')).toHaveFocus()
    await user.tab()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Fermer la fenêtre' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Valider' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toHaveFocus()
  })
})
