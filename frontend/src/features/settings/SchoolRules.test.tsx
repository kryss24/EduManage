import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { getGradeGrid, saveGradeGrid } from '../../api/resources/grades'
import { getParentChildResults, listParentChildren } from '../../api/resources/parent'
import { getStudentTuitionStatus } from '../../api/resources/payments'
import { getSchoolSettings, updateSchoolSettings } from '../../api/resources/schoolSettings'
import { configureApiClient } from '../../api/client'
import { mockDb } from '../../mocks/db'
import { getMockSchoolSettings } from '../../mocks/schoolSettings'
import { SCHOOL_A_ID, SCHOOL_B_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const ADMIN = 'admin@ecole-demo-a.test'
const PARENT = 'parent@ecole-demo-a.test'

function actAs(email: string) {
  const user = mockDb.users.find((u) => u.email === email)!
  configureApiClient({
    getAccessToken: () => `mock-access-::${user.id}::1`,
    getSchoolId: () => null,
    refreshAccessToken: () => Promise.resolve(null),
    onSessionExpired: () => undefined,
  })
}

describe('Paramètres de l’école', () => {
  it('garde les modifications d’un onglet à l’autre et n’envoie que ce qui a changé', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie(ADMIN)
    renderApp(['/settings'])

    const head = await screen.findByLabelText('Responsable de l’école')
    await user.clear(head)
    await user.type(head, 'Aïcha Bello')
    await user.click(screen.getByRole('tab', { name: 'Notes' }))
    const threshold = screen.getByLabelText('Note de passage')
    await user.clear(threshold)
    await user.type(threshold, '9,5')
    expect(screen.getByText(/2 réglages modifiés/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await screen.findByText(/Réglages enregistrés/)
    expect(getMockSchoolSettings(SCHOOL_A_ID)).toMatchObject({
      head_name: 'Aïcha Bello',
      pass_threshold: 9.5,
      phone: '+237 670000001',
    })
    // L'autre école n'est pas touchée
    expect(getMockSchoolSettings(SCHOOL_B_ID).pass_threshold).toBe(10)
  })

  it('refuse un barème incomplet et ramène à l’onglet en erreur', async () => {
    const user = userEvent.setup()
    seedMockSessionCookie(ADMIN)
    renderApp(['/settings?tab=grades'])

    await user.click(await screen.findByRole('button', { name: 'Retirer la ligne 6' }))
    await user.click(screen.getByRole('tab', { name: 'Espace parent' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText(/Une ligne doit commencer à 0/)
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true')

    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByLabelText('Appréciation, ligne 6')).toHaveValue('Insuffisant')
  })

  it('ne propose au caissier que les modes acceptés', async () => {
    mockDb.schoolSettings.set(SCHOOL_A_ID, { accepted_payment_methods: ['MOBILE_MONEY', 'CHECK'] })
    const user = userEvent.setup()
    seedMockSessionCookie('caisse@ecole-demo-a.test')
    renderApp(['/finance'])
    await user.click(await screen.findByRole('tab', { name: 'Pensions & Encaissements' }))
    await user.click(await screen.findByRole('button', { name: /^Ewane Chantal.*DEMO-A-0003/ }))
    await user.click(await screen.findByRole('button', { name: 'Enregistrer un paiement' }))
    const select = within(screen.getByRole('dialog')).getByLabelText('Mode de paiement')
    await waitFor(() =>
      expect(
        within(select)
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['Mobile Money', 'Chèque']),
    )
  })

  it('ferme la messagerie des parents', async () => {
    mockDb.schoolSettings.set(SCHOOL_A_ID, {
      parents_can_write: false,
      phone: '+237 670000001',
    })
    const user = userEvent.setup()
    seedMockSessionCookie(PARENT)
    renderApp(['/parent'])
    await user.click(await screen.findByRole('link', { name: /Assistance/ }))
    // Chaque école a sa règle : elle s'applique dès que l'école est choisie
    await user.selectOptions(
      await screen.findByLabelText('École et enfant concernés'),
      SCHOOL_A_ID,
    )
    await screen.findByText(/ne reçoit pas de messages/)
    expect(screen.queryByLabelText('Objet')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+237 670000001' })).toHaveAttribute(
      'href',
      'tel:+237670000001',
    )
  })
})

describe('Effet des réglages côté serveur simulé', () => {
  beforeEach(() => actAs(ADMIN))

  it('applique la précision des notes', async () => {
    await updateSchoolSettings({ grade_step: 1 })
    const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1' && c.school === SCHOOL_A_ID)!
    const subject = mockDb.subjects.find((s) => s.classroom === cp1.id)!
    const sequence = mockDb.sequences.find(
      (s) => s.academic_year === cp1.academic_year && s.number === 6,
    )!
    const grid = await getGradeGrid(subject.id, sequence.id)
    expect(grid.grade_step).toBe(1)
    const response = await saveGradeGrid(
      {
        subject: subject.id,
        sequence: sequence.id,
        grades: [{ student: grid.rows[0]!.student, value: 12.5 }],
      },
      'test-precision',
    )
    expect(response.results[0]).toMatchObject({ status: 'error' })
  })

  it('décale les retards du délai de grâce', async () => {
    const student = mockDb.students.find((s) => s.matricule === 'DEMO-A-0003')!
    const before = await getStudentTuitionStatus(student.id)
    const late = before.installments.find((i) => i.status === 'OVERDUE')!
    // Échéance d'hier : en retard sans délai, plus avec 5 jours
    const config = mockDb.feeConfigs.find((c) => c.installments.some((i) => i.id === late.id))!
    config.installments.find((i) => i.id === late.id)!.due_date = new Date(
      Date.now() - 2 * 86_400_000,
    )
      .toISOString()
      .slice(0, 10)
    const status = async () =>
      (await getStudentTuitionStatus(student.id)).installments.find((i) => i.id === late.id)!.status
    expect(await status()).toBe('OVERDUE')
    await updateSchoolSettings({ overdue_grace_days: 5 })
    expect(await status()).not.toBe('OVERDUE')
  })

  it('cache le rang et la moyenne de classe aux parents, sans changer un résultat déjà publié', async () => {
    await updateSchoolSettings({
      parents_see_rank: false,
      parents_see_class_average: false,
      appreciation_bands: [
        { min: 0, label: 'À encourager' },
        { min: 5, label: 'Acquis' },
      ],
    })
    actAs(PARENT)
    const child = (await listParentChildren()).results[0]!
    const results = await getParentChildResults(child.student_id)
    expect(results.is_published).toBe(true)
    expect(results.rank).toBeNull()
    expect(results.subjects.every((s) => s.class_average === null)).toBe(true)
    // Publié avec l'ancien barème : la nouvelle échelle n'y touche pas
    expect(results.appreciation).not.toBeNull()
    expect(['Acquis', 'À encourager']).not.toContain(results.appreciation)
  })

  it('réserve la modification à la direction et contrôle les valeurs', async () => {
    await expect(updateSchoolSettings({ phone: 'abc' })).rejects.toMatchObject({ status: 400 })
    await expect(updateSchoolSettings({ accepted_payment_methods: [] })).rejects.toMatchObject({
      status: 400,
    })
    actAs(PARENT)
    await expect(updateSchoolSettings({ pass_threshold: 0 })).rejects.toMatchObject({ status: 403 })
    expect((await getSchoolSettings()).pass_threshold).toBe(10)
  })
})
