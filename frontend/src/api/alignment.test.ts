import { beforeEach, describe, expect, it } from 'vitest'
import { mockDb } from '../mocks/db'
import { SCHOOL_A_ID } from '../mocks/seed'
import { configureApiClient } from './client'
import { getUnreadNotificationCount, markAllParentNotificationsRead } from './resources/parent'
import { downloadLedgerCsv, listPayments } from './resources/payments'
import { listSchoolNotices } from './resources/schoolNotices'
import { updateGuardian } from './resources/students'
import { listTeachers, updateTeacher } from './resources/teachers'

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

describe('Fonctions ajoutées pour suivre l’API', () => {
  beforeEach(() => actAs(ADMIN))

  it('exporte toutes les lignes du filtre, pas seulement une page', async () => {
    const { count } = await listPayments({ entry_type: 'EXPENSE' })
    const { blob } = await downloadLedgerCsv({ entry_type: 'EXPENSE' })
    const [header, ...lines] = (await blob.text()).split('\n')
    expect(header).toContain('Montant (FCFA)')
    expect(lines).toHaveLength(count)
    expect(lines.every((line) => line.includes(';Sortie;'))).toBe(true)
  })

  it('compte les notifications non lues sans charger la liste', async () => {
    actAs(PARENT)
    expect((await getUnreadNotificationCount()).unread_count).toBeGreaterThan(0)
    await markAllParentNotificationsRead()
    expect((await getUnreadNotificationCount()).unread_count).toBe(0)
  })

  it('sépare les mots en pages et filtre ceux à valider', async () => {
    const model = mockDb.schoolNotices.find((n) => n.school === SCHOOL_A_ID)!
    for (let i = 0; i < 25; i++) {
      mockDb.schoolNotices.push({ ...model, id: `mot-${i}`, status: 'PENDING' })
    }
    const first = await listSchoolNotices(undefined, { status: 'PENDING' })
    expect(first.results).toHaveLength(20)
    expect(first.next).not.toBeNull()
    const second = await listSchoolNotices(undefined, { status: 'PENDING', page: 2 })
    expect(second.results).toHaveLength(first.count - 20)
  })

  it('corrige la fiche d’un tuteur, sauf avec le numéro d’un autre', async () => {
    const [one, other] = mockDb.guardians.filter((g) => g.school === SCHOOL_A_ID)
    await updateGuardian(one!.id, { last_name: 'Corrigé' })
    expect(one!.last_name).toBe('Corrigé')
    await expect(updateGuardian(one!.id, { phone: other!.phone })).rejects.toMatchObject({
      status: 409,
    })
  })

  it('coupe le compte d’un enseignant seulement si on le demande', async () => {
    const teacher = (await listTeachers({ page_size: 100 })).results.find(
      (t) => t.account_is_active,
    )!
    const { language_section } = teacher
    const kept = await updateTeacher(teacher.id, { language_section, is_active: false })
    expect(kept.account_is_active).toBe(true)
    const closed = await updateTeacher(teacher.id, { is_active: false, deactivate_account: true })
    expect(closed.account_is_active).toBe(false)
  })
})
