import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])

function openIdentity() {
  seedMockSessionCookie('admin@ecole-demo-a.test')
  renderApp(['/settings?tab=identity'])
}

describe('Identité de l’école', () => {
  it('envoie la signature, puis la retire après confirmation', async () => {
    const user = userEvent.setup()
    openIdentity()
    const input = await screen.findByLabelText('Choisir un fichier : Signature de la direction')
    await user.upload(input, new File([PNG], 'signature.png', { type: 'image/png' }))
    const remove = await screen.findByRole('button', { name: 'Retirer : Signature de la direction' })
    const key = `${SCHOOL_A_ID}:signature`
    expect(mockDb.schoolImages.get(key)).toMatch(/^data:image\/png/)

    await user.click(remove)
    const dialog = await screen.findByRole('dialog')
    expect(await axe(dialog)).toHaveNoViolations()
    expect(mockDb.schoolImages.has(key)).toBe(true)
    await user.click(within(dialog).getByRole('button', { name: 'Retirer l’image' }))
    await waitFor(() => expect(mockDb.schoolImages.has(key)).toBe(false))
    expect(
      await screen.findByLabelText('Choisir un fichier : Signature de la direction'),
    ).toBeInTheDocument()
  })

  it('refuse un fichier qui n’est pas une image, quel que soit son nom', async () => {
    const user = userEvent.setup()
    openIdentity()
    const input = await screen.findByLabelText('Remplacer : Cachet')
    const before = mockDb.schoolImages.get(`${SCHOOL_A_ID}:stamp`)
    await user.upload(input, new File(['bonjour'], 'cachet.png', { type: 'image/png' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(mockDb.schoolImages.get(`${SCHOOL_A_ID}:stamp`)).toBe(before)
  })

  it('n’accepte pas de logo quand l’offre ne le comprend pas', async () => {
    mockDb.schools.find((s) => s.id === SCHOOL_A_ID)!.plan = 'STARTER'
    openIdentity()
    expect(await screen.findByText(/ne comprend pas le logo/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Remplacer : Logo')).toBeNull()
    expect(screen.getByLabelText('Remplacer : Cachet')).toBeInTheDocument()
  })
})
