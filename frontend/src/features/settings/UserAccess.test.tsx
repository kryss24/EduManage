import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { mockDb } from '../../mocks/db'
import {
  DEMO_CASHIER_PARENT,
  DEMO_DIRECTOR_TEACHER,
  SCHOOL_A_ID,
  SCHOOL_B_ID,
} from '../../mocks/seed'
import { postsOf, spacesOf } from '../../mocks/spaces'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const ADMIN_A = 'admin@ecole-demo-a.test'
const ADMIN_B = 'admin@ecole-demo-b.test'
const accountOf = (email: string) => mockDb.users.find((u) => u.email === email)!

async function openAccess(name: string, email = ADMIN_A) {
  const user = userEvent.setup()
  seedMockSessionCookie(email)
  const { container } = renderApp(['/settings?tab=users'])
  await user.click(await screen.findByRole('tab', { name: 'Utilisateurs' }))
  await user.type(await screen.findByLabelText('Rechercher un utilisateur'), name.split(' ')[1]!)
  await user.click(await screen.findByRole('button', { name: `Gérer les accès de ${name}` }))
  return { user, container, dialog: screen.getByRole('dialog', { name: `Accès de ${name}` }) }
}

const changeRole = (email: string, userId: string, role: string, action: string) =>
  fetch(`/api/users/${userId}/roles/${role}/${action}/`, {
    method: 'POST',
    headers: { Authorization: `Bearer mock-access-::${accountOf(email).id}::1` },
  })

async function childCount(userId: string) {
  const response = await fetch('/api/parent/children/', {
    headers: { Authorization: `Bearer mock-access-::${userId}::1`, 'X-Space': 'PARENT' },
  })
  const body = (await response.json()) as unknown[] | { results: unknown[] }
  return (Array.isArray(body) ? body : body.results).length
}

describe('Accès par rôle', () => {
  it('coupe un seul rôle après confirmation, puis le rouvre', async () => {
    const person = accountOf(DEMO_CASHIER_PARENT)
    const { user, dialog, container } = await openAccess('Brigitte Kamdem')
    const inside = within(dialog)

    await user.click(inside.getByRole('button', { name: 'Désactiver : Caisse' }))
    const question = 'Désactiver seulement le rôle Caisse ? Ses autres accès restent ouverts.'
    expect(inside.getByRole('group', { name: question })).toHaveFocus()
    expect(await axe(container)).toHaveNoViolations()
    await user.click(inside.getByRole('button', { name: 'Annuler' }))
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    expect(spacesOf(person.id)).toEqual(['CASHIER', 'PARENT'])

    await user.click(inside.getByRole('button', { name: 'Désactiver : Caisse' }))
    await user.click(inside.getByRole('button', { name: 'Désactiver la caisse' }))
    await inside.findByText('Rôle Caisse désactivé.')
    expect(spacesOf(person.id)).toEqual(['PARENT'])
    expect(person.isActive).toBe(true)

    const row = screen.getByText(DEMO_CASHIER_PARENT).closest('tr')!
    await waitFor(() => expect(row).toHaveTextContent('Caisse, désactivé'))
    expect(row).toHaveTextContent('Actif')

    await user.click(inside.getByRole('button', { name: 'Rouvrir : Caisse' }))
    await inside.findByText('Rôle Caisse rouvert.')
    expect(spacesOf(person.id)).toEqual(['CASHIER', 'PARENT'])
  })

  it('ferme le compte avec son dernier accès, et rouvre un rôle sans les autres', async () => {
    const person = accountOf(DEMO_CASHIER_PARENT)
    const { user, dialog } = await openAccess('Brigitte Kamdem')
    const inside = within(dialog)
    await user.click(inside.getByRole('button', { name: /^Désactiver tout le compte/ }))
    await user.click(inside.getByRole('button', { name: 'Tout désactiver' }))
    await inside.findByText('Compte désactivé.')
    expect(person.isActive).toBe(false)

    await user.click(inside.getByRole('button', { name: 'Rouvrir : Parent' }))
    await inside.findByText('Rôle Parent rouvert.')
    expect(person.isActive).toBe(true)
    expect(spacesOf(person.id)).toEqual(['PARENT'])

    await user.click(inside.getByRole('button', { name: 'Désactiver : Parent' }))
    expect(inside.getByText(/C’est son dernier accès à votre école/)).toBeInTheDocument()
  })

  it('ne propose pas de retirer la direction, mais bien les autres rôles', async () => {
    const director = accountOf(DEMO_DIRECTOR_TEACHER)
    const { dialog } = await openAccess('Paul Essomba')
    const inside = within(dialog)
    expect(inside.queryByRole('button', { name: 'Désactiver : Direction' })).not.toBeInTheDocument()
    expect(inside.queryByRole('button', { name: /tout le compte/ })).not.toBeInTheDocument()
    expect(inside.getByRole('button', { name: 'Désactiver : Enseignant' })).toBeInTheDocument()
    expect((await changeRole(ADMIN_A, director.id, 'SCHOOL_ADMIN', 'deactivate')).status).toBe(403)
  })

  it('ne touche pas aux autres écoles, et n’apprend rien d’elles', async () => {
    const director = accountOf(DEMO_DIRECTOR_TEACHER)
    expect((await changeRole(ADMIN_B, director.id, 'TEACHER', 'deactivate')).status).toBe(404)

    expect(await childCount(director.id)).toBe(2)
    const cut = await (await changeRole(ADMIN_B, director.id, 'PARENT', 'deactivate')).json()
    expect(cut).toMatchObject({ roles: ['CASHIER', 'PARENT'], closed_roles: ['PARENT'] })
    expect(spacesOf(director.id)).toContain('PARENT')
    await changeRole(ADMIN_B, director.id, 'CASHIER', 'deactivate')
    expect(postsOf(director.id).map((p) => p.school.id)).toEqual([SCHOOL_A_ID, SCHOOL_A_ID])

    expect(await childCount(director.id)).toBe(1)
  })

  it('garde un administrateur actif dans l’école', async () => {
    const root = mockDb.users.find((u) => u.role === 'SUPER_ADMIN')!
    const response = await fetch(
      `/api/users/${accountOf(ADMIN_B).id}/roles/SCHOOL_ADMIN/deactivate/`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer mock-access-::${root.id}::1`,
          'X-School-Id': SCHOOL_B_ID,
        },
      },
    )
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ code: 'last_school_admin' })
  })
})
