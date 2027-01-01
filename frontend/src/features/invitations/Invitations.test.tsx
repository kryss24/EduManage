import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ApiError } from '../../api/client'
import { mockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { runBatchImport } from '../../utils/excel'
import { guardianInviteHint, wantsInvitation } from './guardianInvitation'

const SLOW = { timeout: 8000 }
const account = (email: string) => mockDb.users.find((u) => u.email === email)
const studentOf = (guardian: string) =>
  mockDb.studentGuardians.find((sg) => sg.guardian === guardian)!.student
const unlinkedGuardian = () =>
  mockDb.guardians.find((g) => g.school === SCHOOL_A_ID && !g.user && g.email)!

function upload(dialog: HTMLElement, lines: string[]) {
  const file = new File([lines.join('\n')], 'import.csv', { type: 'text/csv' })
  fireEvent.change(within(dialog).getByLabelText(/importer le fichier complété/i), {
    target: { files: [file] },
  })
}

describe('Inviter un enseignant', () => {
  beforeEach(() => seedMockSessionCookie('admin@ecole-demo-a.test'))

  const fillTeacher = async (user: ReturnType<typeof userEvent.setup>, email: string) => {
    await user.click(await screen.findByRole('button', { name: 'Ajouter un enseignant' }, SLOW))
    const dialog = screen.getByRole('dialog', { name: 'Ajouter un enseignant' })
    await user.type(within(dialog).getByLabelText('Prénom'), 'Hélène')
    await user.type(within(dialog).getByLabelText('Nom'), 'Nkomo')
    await user.type(within(dialog).getByLabelText('Adresse e-mail'), email)
    return dialog
  }

  it('ouvre le compte par défaut, et pas si la case est décochée', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    renderApp(['/teachers'])
    let dialog = await fillTeacher(user, 'helene@ecole.cm')
    const box = within(dialog).getByRole('checkbox', { name: 'Envoyer une invitation' })
    expect(box).toBeChecked()
    expect(box).toHaveAccessibleDescription(/partira à helene@ecole\.cm/)

    // Un enseignant inactif ne s'invite pas
    await user.click(within(dialog).getByLabelText('Enseignant actif'))
    expect(box).toBeDisabled()
    expect(box).not.toBeChecked()
    await user.click(within(dialog).getByLabelText('Enseignant actif'))

    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/a été ajouté\. Invitation envoyée à helene@ecole\.cm/, {}, SLOW)
    expect(account('helene@ecole.cm')?.role).toBe('TEACHER')

    dialog = await fillTeacher(user, 'plus.tard@ecole.cm')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Envoyer une invitation' }))
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(mockDb.teachers.at(-1)!.email).toBe('plus.tard@ecole.cm'), SLOW)
    expect(account('plus.tard@ecole.cm')).toBeUndefined()
  })

  it('invite plus tard depuis la fiche', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    const teacher = mockDb.teachers.find((t) => t.school === SCHOOL_A_ID && t.is_active)!
    Object.assign(teacher, { user: null, email: 'sans.compte@ecole.cm' })
    renderApp([`/teachers/${teacher.id}`])
    await screen.findByText('Pas de compte', {}, SLOW)
    await user.click(screen.getByRole('button', { name: 'Inviter' }))
    await screen.findByText('Invitation envoyée à sans.compte@ecole.cm.', {}, SLOW)
    await screen.findByText('A un compte', {}, SLOW)
    expect(screen.queryByRole('button', { name: 'Inviter' })).not.toBeInTheDocument()
  })

  it('ne dit pas à l’école que l’adresse a déjà un compte', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    const elsewhere = mockDb.users.find((u) => u.role === 'PARENT')!
    renderApp(['/teachers'])
    const dialog = await fillTeacher(user, elsewhere.email)
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(
      `L'enseignant Hélène Nkomo a été ajouté. Invitation envoyée à ${elsewhere.email}.`,
      {},
      SLOW,
    )
    const created = mockDb.teachers.at(-1)!
    expect(created.user).toBeNull()
    expect(mockDb.teacherLinkRequests.some((r) => r.teacher === created.id)).toBe(true)
  })
})

describe('Inviter les parents', () => {
  beforeEach(() => seedMockSessionCookie('admin@ecole-demo-a.test'))

  it(
    'coche la case dès qu’une adresse est saisie, tuteur par tuteur',
    { timeout: 30000 },
    async () => {
      const user = userEvent.setup()
      renderApp(['/students'])
      await user.click(await screen.findByRole('button', { name: 'Ajouter un élève' }, SLOW))
      const dialog = screen.getByRole('dialog', { name: 'Ajouter un élève' })
      const field = (label: string, index = 0) => within(dialog).getAllByLabelText(label)[index]!
      await user.type(field('Prénom'), 'Grace')
      await user.type(field('Nom'), 'Kamga')
      fireEvent.change(field('Date de naissance'), { target: { value: '2019-03-12' } })
      await user.type(field('Nom du tuteur'), 'Kamga')
      await user.type(field('Téléphone du tuteur'), '+237 670111111')
      await user.click(within(dialog).getByRole('button', { name: '+ Ajouter un tuteur' }))
      await user.type(field('Nom du tuteur', 1), 'Kamga')
      await user.type(field('Téléphone du tuteur', 1), '+237 670222222')

      const boxes = () =>
        within(dialog).getAllByRole('checkbox', { name: 'Envoyer une invitation' })
      expect(boxes()[0]).toBeDisabled()
      await user.type(field('E-mail (optionnel)'), 'emmanuel@mail.cm')
      expect(boxes()[0]).toBeChecked()
      expect(boxes()[1]).toBeDisabled()
      expect(boxes()[1]).toHaveAccessibleDescription('Ajoutez une adresse e-mail pour l’inviter.')

      await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
      await screen.findByText(/a été inscrit\. Le parent invité reçoit un e-mail/, {}, SLOW)
      expect(account('emmanuel@mail.cm')?.role).toBe('PARENT')
    },
  )

  it('invite depuis la fiche de l’élève, avec ou sans adresse', { timeout: 30000 }, async () => {
    const user = userEvent.setup()
    const guardian = unlinkedGuardian()
    const { container } = renderApp([`/students/${studentOf(guardian.id)}`])
    await user.click(await screen.findByRole('button', { name: /^Inviter / }, SLOW))
    await screen.findByText(`Invitation envoyée à ${guardian.email}.`, {}, SLOW)
    await screen.findByText('A un compte', {}, SLOW)
    expect(await axe(container)).toHaveNoViolations()

    await user.click(screen.getByRole('button', { name: 'Rattacher un tuteur' }))
    const attach = screen.getByRole('dialog', { name: 'Rattacher un tuteur' })
    await user.type(within(attach).getByLabelText('Nom'), 'Fotso')
    await user.type(within(attach).getByLabelText('Téléphone'), '+237 670333333')
    expect(within(attach).getByRole('checkbox', { name: 'Envoyer une invitation' })).toBeDisabled()
    await user.click(within(attach).getByRole('button', { name: 'Rattacher' }))

    await user.click(
      await screen.findByRole('button', { name: 'Ajouter un e-mail pour l’inviter' }, SLOW),
    )
    const dialog = screen.getByRole('dialog', { name: /Inviter .*Fotso/ })
    // Une adresse déjà prise dans l'école est refusée sans fermer la fenêtre
    await user.type(within(dialog).getByLabelText('Adresse e-mail'), guardian.email)
    await user.click(within(dialog).getByRole('button', { name: 'Inviter' }))
    await within(dialog).findByText('Cette adresse e-mail est déjà utilisée.', {}, SLOW)
    await user.clear(within(dialog).getByLabelText('Adresse e-mail'))
    await user.type(within(dialog).getByLabelText('Adresse e-mail'), 'paul@mail.cm')
    await user.click(within(dialog).getByRole('button', { name: 'Inviter' }))
    await screen.findByText('Invitation envoyée à paul@mail.cm.', {}, SLOW)
    expect(account('paul@mail.cm')?.role).toBe('PARENT')
  })

  it('explique quand l’offre n’a pas l’espace parent', { timeout: 30000 }, async () => {
    server.use(
      http.get('/api/school-settings/', () =>
        HttpResponse.json({ parent_accounts_allowed: false, appreciation_bands: [] }),
      ),
    )
    renderApp([`/students/${studentOf(unlinkedGuardian().id)}`])
    await screen.findByText(/ne comprend pas l’espace parent/, {}, SLOW)
    expect(screen.queryByRole('button', { name: /^Inviter / })).not.toBeInTheDocument()
  })

  it(
    'demande une fois à la fin de l’import, et n’envoie rien avant',
    { timeout: 30000 },
    async () => {
      const user = userEvent.setup()
      renderApp(['/students'])
      await screen.findByText('90 résultats', {}, SLOW)
      await user.click(screen.getByRole('button', { name: 'Importer (Excel)' }))
      const dialog = screen.getByRole('dialog', { name: 'Importer des élèves (Excel)' })
      upload(dialog, [
        'Prénom *;Nom *;Date de naissance *;Sexe *;Classe *;Nom du tuteur *;Téléphone du tuteur *;E-mail du tuteur',
        'Brice;Tchinda;14/06/2018;M;CP1;Tchinda;+237 677223344;tchinda@mail.cm',
        'Aline;Tchinda;14/06/2017;F;CP1;Tchinda;+237 677223344;tchinda@mail.cm',
        'Rose;Mbida;14/06/2018;F;CP1;Mbida;+237 677223355;mbida@mail.cm',
        'Paul;Abena;14/06/2018;M;CP1;Abena;+237 677223366;',
      ])
      await user.click(await within(dialog).findByRole('button', { name: /importer \(4\)/i }))
      await within(dialog).findByText('Inviter les parents maintenant ?', {}, SLOW)
      // Deux enfants, un seul e-mail
      expect(within(dialog).getByText(/^2 parents ont une adresse/)).toBeInTheDocument()
      expect(within(dialog).getByText(/^1 parent n’a pas d’adresse/)).toBeInTheDocument()
      expect(within(dialog).queryByText(/Télécharger le modèle/)).not.toBeInTheDocument()
      expect(account('tchinda@mail.cm')).toBeUndefined()

      await user.click(within(dialog).getByRole('button', { name: 'Inviter les 2 parents' }))
      await within(dialog).findByText('2 invitations envoyées.', {}, SLOW)
      expect(account('tchinda@mail.cm')?.role).toBe('PARENT')
      expect(account('mbida@mail.cm')?.role).toBe('PARENT')
    },
  )

  it(
    '« Plus tard » ferme sans rien envoyer, pour les enseignants aussi',
    { timeout: 30000 },
    async () => {
      const user = userEvent.setup()
      renderApp(['/teachers'])
      await user.click(await screen.findByRole('button', { name: 'Importer (Excel)' }, SLOW))
      const dialog = screen.getByRole('dialog', { name: 'Importer des enseignants (Excel)' })
      upload(dialog, [
        'Prénom *;Nom *;Adresse e-mail *;Section linguistique *',
        'Luc;Ewane;luc@ecole.cm;FR',
      ])
      await user.click(await within(dialog).findByRole('button', { name: /importer \(1\)/i }))
      await within(dialog).findByText('Inviter les enseignants maintenant ?', {}, SLOW)
      await user.click(within(dialog).getByRole('button', { name: 'Plus tard' }))
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      expect(account('luc@ecole.cm')).toBeUndefined()
    },
  )
})

describe('Règles d’envoi', () => {
  const known = { guardian_id: 'g', last_name: 'N', phone: '1', email: 'a@b.cm' }

  it('n’invite une fiche déjà connue que sur demande', () => {
    expect(wantsInvitation(known)).toBe(false)
    expect(wantsInvitation({ ...known, create_account: true })).toBe(true)
    expect(wantsInvitation({ ...known, create_account: true, has_account: true })).toBe(false)
    expect(wantsInvitation({ ...known, create_account: true, email: ' ' })).toBe(false)
    expect(guardianInviteHint({ email: '' })).toMatch(/Ajoutez une adresse/)
  })

  it('patiente quand le serveur demande de ralentir', async () => {
    vi.useFakeTimers()
    try {
      const send = vi
        .fn<(id: string) => Promise<string>>()
        .mockRejectedValueOnce(new ApiError('Trop de demandes.', 429))
        .mockResolvedValue('ok')
      const sent = runBatchImport([{ rowNumber: 1, summary: 'A', payload: 'a' }], send)
      await vi.advanceTimersByTimeAsync(15_000)
      expect((await sent).map((o) => o.status)).toEqual(['created'])
      expect(send).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
