import { retryDelay } from './retry'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureApiClient } from '../../api/client'
import { getGradeGrid } from '../../api/resources/grades'
import type { GradeGridDto } from '../../api/types/grades'
import { mockDb, setSimulationConfig } from '../../mocks/db'
import { server } from '../../mocks/node'
import type { AuthSession } from '../../types/auth'
import {
  countPending,
  gridKey,
  listGrids,
  loadOfflineSession,
  OFFLINE_TTL_MS,
  purgeOfflineData,
} from './db'
import { addEdits, prepareGrid, resolveConflict, syncPending } from './sync'

const EMAIL = 'enseignant.cp1.fr@ecole-demo-a.test'
let session: AuthSession
let grid: GradeGridDto
let key: string
let owner: string

const stored = async () => (await listGrids(owner)).find((g) => g.key === key)
const serverGrade = (student: string) =>
  mockDb.grades.find(
    (g) =>
      g.student === student && g.subject === grid.subject.id && g.sequence === grid.sequence.id,
  )

beforeEach(async () => {
  const response = await fetch('/api/auth/login/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: 'DemoPassword2026!' }),
  })
  const login = (await response.json()) as AuthSession & { access: string }
  session = login
  owner = login.user.id
  configureApiClient({
    getAccessToken: () => login.access,
    getSchoolId: () => null,
    refreshAccessToken: () => Promise.resolve(null),
    onSessionExpired: () => undefined,
  })
  const teacherId = mockDb.teachers.find((t) => t.user === owner)!.id
  const cp1 = mockDb.classrooms.find((c) => c.name === 'CP1')!
  const subject = mockDb.subjects.find(
    (s) => s.classroom === cp1.id && s.teacher === teacherId && s.name === 'Mathématiques',
  )!
  const sequence = mockDb.sequences.find(
    (s) => s.academic_year === cp1.academic_year && s.number === 6,
  )!
  grid = await getGradeGrid(subject.id, sequence.id)
  key = gridKey(owner, subject.id, sequence.id)
  await prepareGrid(grid, session)
})

afterEach(async () => {
  vi.restoreAllMocks()
  setSimulationConfig({ gradeConflict: false })
  await purgeOfflineData(owner)
  configureApiClient(null)
})

describe('Saisie hors connexion', () => {
  it('ne garde que le nécessaire, et aucun jeton', async () => {
    const local = (await stored())!
    expect(Object.keys(local.rows[0]!).sort()).toEqual([
      'matricule',
      'name',
      'student',
      'updated_at',
      'value',
    ])
    expect(JSON.stringify(await loadOfflineSession())).not.toMatch(/access|token/i)
  })

  it('envoie les notes puis efface les données de l’appareil', async () => {
    const [first, second] = grid.rows
    await addEdits(key, [
      { student: first!.student, value: 11 },
      { student: second!.student, value: null },
    ])
    expect(await syncPending(owner)).toBe(true)
    expect(serverGrade(first!.student)?.value).toBe(11)
    expect(serverGrade(second!.student)).toBeUndefined()
    expect(await stored()).toBeUndefined()
  })

  it('renvoie le même lot, avec la même clé, après une coupure', async () => {
    const keys: (string | null)[] = []
    server.use(
      http.put(
        '/api/grades/grid/',
        ({ request }) => {
          keys.push(request.headers.get('Idempotency-Key'))
          return HttpResponse.error()
        },
        { once: true },
      ),
      http.put('/api/grades/grid/', ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'))
        return undefined
      }),
    )
    const student = grid.rows[0]!.student
    await addEdits(key, [{ student, value: 9 }])
    expect(await syncPending(owner)).toBe(false)
    const waiting = (await stored())!
    expect(waiting.batch?.attempts).toBe(1)
    expect(countPending(waiting)).toBe(1)

    // Pas de nouvel essai avant le délai, sauf demande explicite
    await syncPending(owner)
    expect(keys).toHaveLength(1)
    // Corrigée entre-temps : le lot en cours reste identique, la correction suit
    await addEdits(key, [{ student, value: 10 }])
    await syncPending(owner, { force: true })
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
    expect(serverGrade(student)?.value).toBe(9)
    await syncPending(owner)
    expect(serverGrade(student)?.value).toBe(10)
    expect(await stored()).toBeUndefined()
  })

  it('n’écrase jamais une note plus récente sans le choix de l’enseignant', async () => {
    const student = grid.rows[0]!.student
    const other = grid.rows[1]!.student
    serverGrade(student)!.value = 6
    serverGrade(student)!.updated_at = '2026-06-10T08:00:00Z'
    await addEdits(key, [
      { student, value: 15 },
      { student: other, value: 14 },
    ])
    await syncPending(owner)
    expect(serverGrade(student)?.value).toBe(6)
    expect(serverGrade(other)?.value).toBe(14)
    expect((await stored())!.conflicts).toEqual([
      expect.objectContaining({ student, code: 'newer_value', local_value: 15, server_value: 6 }),
    ])

    await resolveConflict(key, student, 'local')
    await syncPending(owner)
    expect(serverGrade(student)?.value).toBe(15)
    expect(await stored()).toBeUndefined()
  })

  it('garde la note de l’école si c’est le choix fait', async () => {
    const student = grid.rows[0]!.student
    setSimulationConfig({ gradeConflict: true })
    await addEdits(key, [{ student, value: 15 }])
    await syncPending(owner)
    const kept = serverGrade(student)!.value
    await resolveConflict(key, student, 'server')
    expect(serverGrade(student)?.value).toBe(kept)
    expect(await stored()).toBeUndefined()
  })

  it.each([
    ['note par note', undefined],
    ['pour tout le lot', () => HttpResponse.json({ detail: 'Verrouillée' }, { status: 409 })],
  ])('conserve les notes d’une séquence verrouillée (%s)', async (_name, handler) => {
    const student = grid.rows[0]!.student
    if (handler) server.use(http.put('/api/grades/grid/', handler))
    else mockDb.lockedSubjectSequences.add(`${grid.subject.id}:${grid.sequence.id}`)
    await addEdits(key, [{ student, value: 15 }])
    await syncPending(owner)
    expect((await stored())!.conflicts).toEqual([
      expect.objectContaining({ code: 'sequence_locked', local_value: 15 }),
    ])
  })

  it('efface tout après 24 h et à la déconnexion', async () => {
    const later = Date.now() + OFFLINE_TTL_MS + 1
    expect(await listGrids(owner, later)).toEqual([])
    expect(await stored()).toBeUndefined()
    expect(await loadOfflineSession(later)).toBeNull()

    await prepareGrid(grid, session)
    await addEdits(key, [{ student: grid.rows[0]!.student, value: 12 }])
    await purgeOfflineData(owner, { keepPending: true })
    expect(await stored()).toBeDefined()
    expect(await loadOfflineSession()).toBeNull()
    await purgeOfflineData(owner)
    expect(await stored()).toBeUndefined()
  })

  it('espace les essais sans dépasser 5 minutes', () => {
    expect(retryDelay(1, 0.5)).toBe(5_000)
    expect(retryDelay(3, 0.5)).toBe(20_000)
    expect(retryDelay(50, 1)).toBe(360_000)
  })
})
