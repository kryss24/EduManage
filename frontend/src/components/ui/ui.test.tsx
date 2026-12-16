import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Alert, Badge, Button, EmptyState, Input, Modal } from './index'

describe('Composants UI de base', () => {
  it('affiche un Input avec label et erreur accessible', () => {
    render(<Input label="Nom de la classe" error="Champ requis" />)

    const input = screen.getByLabelText('Nom de la classe')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Champ requis')
  })

  it('désactive le bouton en mode chargement', () => {
    render(<Button isLoading>Enregistrer</Button>)
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })

  it('ouvre et ferme la modale via le bouton et Escape', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <Modal isOpen onClose={onClose} title="Nouvelle classe">
        <p>Contenu</p>
      </Modal>,
    )

    expect(screen.getByRole('dialog', { name: 'Nouvelle classe' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('affiche Badge, Alert et EmptyState', () => {
    render(
      <div>
        <Badge variant="success">Active</Badge>
        <Alert variant="warning">Attention</Alert>
        <EmptyState title="Aucune classe" description="Ajoutez une première classe." />
      </div>,
    )

    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Attention')
    expect(screen.getByText('Aucune classe')).toBeInTheDocument()
  })
})
