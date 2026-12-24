import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { configureApiClient } from '../../api/client'
import { listParentChildren } from '../../api/resources/parent'
import {
  createSchoolNotice,
  deleteSchoolNotice,
  listSchoolNotices,
  publishSchoolNotice,
  rejectSchoolNotice,
  updateSchoolNotice,
} from '../../api/resources/schoolNotices'
import { mockDb } from '../../mocks/db'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const ADMIN = 'admin@ecole-demo-a.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'
const ALL = { classroom: null, student: null, visible_until: null }

function actAs(email: string) {
  const user = mockDb.users.find((u) => u.email === email)!
  configureApiClient({
    getAccessToken: () => `mock-access-::${user.id}::1`,
    getSchoolId: () => null,
    refreshAccessToken: () => Promise.resolve(null),
    onSessionExpired: () => undefined,
  })
}

const classroomId = (name: string) =>
  mockDb.classrooms.find((c) => c.name === name && c.school === SCHOOL_A_ID)!.id
const messages = async () => (await listSchoolNotices()).results.map((n) => n.message).sort()

beforeEach(() => {
  mockDb.schoolNotices = []
})

describe('Page « Mots aux parents »', () => {
  it('l’enseignant écrit au parent d’un élève et voit le mot en attente', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie(TEACHER)
    renderApp(['/notices'])
    await screen.findByText('Vous n’avez pas encore écrit de mot.')
    await user.click(screen.getByRole('button', { name: 'Écrire un mot' }))
    const dialog = screen.getByRole('dialog', { name: 'Écrire un mot' })
    const classroom = within(dialog).getByLabelText('Classe')
    await within(dialog).findByRole('option', { name: 'CP1' })
    expect(within(classroom).queryByRole('option', { name: 'Toute l’école' })).toBeNull()
    expect(within(classroom).queryByRole('option', { name: 'CM2' })).toBeNull()

    await user.type(within(dialog).getByLabelText('Message'), 'Venu sans son livre')
    await user.selectOptions(classroom, 'CP1')
    const child = (await within(dialog).findAllByRole('option', { name: /^Parents de / }))[0]!
    await user.selectOptions(within(dialog).getByLabelText('Destinataires'), child)
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer à la direction' }))

    await screen.findByText('En attente de validation')
    expect(screen.getByText('Venu sans son livre')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Publier/ })).not.toBeInTheDocument()
    expect(mockDb.schoolNotices[0]).toMatchObject({ status: 'PENDING', published_at: null })
    expect(mockDb.schoolNotices[0]!.student).not.toBeNull()
  })

  it('la direction publie un mot, en refuse un autre avec un motif', async () => {
    actAs(TEACHER)
    const cp1 = classroomId('CP1')
    await createSchoolNotice({ ...ALL, message: 'Livre à acheter', classroom: cp1 })
    await createSchoolNotice({ ...ALL, message: 'Apportez de l’argent', classroom: cp1 })
    const user = userEvent.setup()
    seedMockSessionCookie(ADMIN)
    renderApp(['/notices'])

    await screen.findByRole('tab', { name: 'À valider (2)' })
    await user.click(screen.getByRole('button', { name: 'Publier le mot : Livre à acheter' }))
    await screen.findByText(/Mot publié/)
    await user.click(
      await screen.findByRole('button', { name: 'Refuser le mot : Apportez de l’argent' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Refuser ce mot' })
    await user.type(within(dialog).getByLabelText('Motif pour l’enseignant'), 'Précisez')
    await user.click(within(dialog).getByRole('button', { name: 'Refuser' }))
    await screen.findByText('Aucun mot à valider.')

    await user.click(screen.getByRole('tab', { name: 'Refusés' }))
    expect(screen.getByText('Précisez')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Publiés' }))
    expect(screen.getByText('Livre à acheter')).toBeInTheDocument()
  })

  it('la direction écrit plusieurs mots, les modifie et les supprime', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie(ADMIN)
    renderApp(['/notices'])
    await screen.findByText('Aucun mot publié pour le moment.')
    for (const message of ['Réunion samedi', 'Fête de l’école']) {
      await user.click(screen.getByRole('button', { name: 'Écrire un mot' }))
      const dialog = screen.getByRole('dialog', { name: 'Écrire un mot' })
      await user.type(within(dialog).getByLabelText('Message'), message)
      await user.click(within(dialog).getByRole('button', { name: 'Publier' }))
      await screen.findByText(message)
    }
    await user.click(screen.getByRole('button', { name: 'Modifier le mot : Réunion samedi' }))
    const edit = screen.getByRole('dialog', { name: 'Modifier le mot' })
    await user.type(within(edit).getByLabelText('Message'), ' à 9 h')
    await user.click(within(edit).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('Réunion samedi à 9 h')
    await user.click(screen.getByRole('button', { name: 'Supprimer le mot : Fête de l’école' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(screen.queryByText('Fête de l’école')).not.toBeInTheDocument())
  })
})

describe('Règles des mots côté serveur simulé', () => {
  it('n’envoie au parent que les mots publiés, en cours et qui le concernent', async () => {
    actAs(PARENT)
    const children = (await listParentChildren()).results
    const child = children.find((c) => c.classroom_name === 'CP1')!
    const cp1 = child.classroom
    const neighbour = mockDb.enrollments.find(
      (e) => e.classroom === cp1 && !children.some((c) => c.student_id === e.student),
    )!.student
    actAs(TEACHER)
    const notice = { ...ALL, classroom: cp1 }
    const own = await createSchoolNotice({
      ...notice,
      message: 'Son enfant',
      student: child.student_id,
    })
    const other = await createSchoolNotice({
      ...notice,
      message: 'Autre enfant',
      student: neighbour,
    })
    await createSchoolNotice({ ...notice, message: 'Pas validé' })
    actAs(PARENT)
    expect(await messages()).toEqual([])

    actAs(ADMIN)
    await publishSchoolNotice(own.id, own.updated_at)
    await publishSchoolNotice(other.id, other.updated_at)
    await createSchoolNotice({ ...ALL, message: 'Toute l’école' })
    await createSchoolNotice({ ...ALL, message: 'Autre classe', classroom: classroomId('CM1') })
    await createSchoolNotice({ ...ALL, message: 'Terminé', visible_until: '2020-01-01' })
    actAs(PARENT)
    expect(await messages()).toEqual(['Son enfant', 'Toute l’école'])
  })

  it('l’enseignant ne peut ni publier, ni viser une autre classe, ni toucher un mot publié', async () => {
    actAs(TEACHER)
    const base = { ...ALL, message: 'Bonjour', classroom: classroomId('CP1') }
    await expect(createSchoolNotice({ ...ALL, message: 'x' })).rejects.toMatchObject({
      status: 400,
    })
    await expect(
      createSchoolNotice({ ...base, classroom: classroomId('CM2') }),
    ).rejects.toMatchObject({ status: 400 })
    const notice = await createSchoolNotice({ ...base, status: 'PUBLISHED' } as typeof base)
    expect(notice.status).toBe('PENDING')
    await expect(publishSchoolNotice(notice.id, notice.updated_at)).rejects.toMatchObject({
      status: 403,
    })
    actAs(ADMIN)
    await createSchoolNotice({ ...ALL, message: 'De la direction' })
    await publishSchoolNotice(notice.id, notice.updated_at)
    actAs(TEACHER)
    expect(await messages()).toEqual(['Bonjour'])
    await expect(updateSchoolNotice(notice.id, base)).rejects.toMatchObject({ status: 409 })
    await expect(deleteSchoolNotice(notice.id)).rejects.toMatchObject({ status: 409 })
    actAs('caisse@ecole-demo-a.test')
    await expect(listSchoolNotices()).rejects.toMatchObject({ status: 403 })
  })

  it('refuse de publier un texte modifié depuis sa relecture, et revalide un mot corrigé', async () => {
    actAs(TEACHER)
    const base = { ...ALL, message: 'Version 1', classroom: classroomId('CP1') }
    const read = await createSchoolNotice(base)
    const edited = await updateSchoolNotice(read.id, { ...base, message: 'Version 2' })
    actAs(ADMIN)
    await expect(publishSchoolNotice(read.id, read.updated_at)).rejects.toMatchObject({
      status: 409,
    })
    const rejected = await rejectSchoolNotice(read.id, edited.updated_at, 'À préciser')
    expect(rejected.status).toBe('REJECTED')
    actAs(TEACHER)
    const fixed = await updateSchoolNotice(read.id, { ...base, message: 'Version 3' })
    expect(fixed).toMatchObject({ status: 'PENDING', rejection_reason: null })
  })
})
