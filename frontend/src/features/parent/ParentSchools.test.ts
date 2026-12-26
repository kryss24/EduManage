import { beforeEach, describe, expect, it } from 'vitest'
import { mockDb } from '../../mocks/db'
import { SCHOOL_A_ID, SCHOOL_B_ID } from '../../mocks/seed'
import { SCHOOL_C_ID } from '../../mocks/seed/constants'
import type {
  ParentChildDto,
  ParentNotificationsResponseDto,
  ParentSchoolsResponseDto,
} from '../../api/types/parent'

const parent = () => mockDb.users.find((u) => u.role === 'PARENT')!

async function call<T>(path: string, options: { body?: unknown; school?: string } = {}) {
  const response = await fetch(`/api${path}`, {
    method: options.body === undefined ? 'GET' : 'POST',
    headers: {
      Authorization: `Bearer mock-access-::${parent().id}::1`,
      'Content-Type': 'application/json',
      ...(options.school && { 'X-School-Id': options.school }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  return { status: response.status, data: (await response.json()) as T }
}

const children = async () =>
  (await call<{ results: ParentChildDto[] }>('/parent/children/')).data.results
const schools = async () => (await call<ParentSchoolsResponseDto>('/parent/schools/')).data
const notifications = async (query = '') =>
  (await call<ParentNotificationsResponseDto>(`/parent/notifications/${query}`)).data

describe('Un parent, plusieurs écoles : contrat d’API', () => {
  let childB: ParentChildDto

  beforeEach(async () => {
    childB = (await children()).find((c) => c.school === SCHOOL_B_ID)!
  })

  it('réunit les enfants de ses écoles, chacun avec la sienne', async () => {
    expect((await children()).map((c) => c.school)).toEqual([SCHOOL_A_ID, SCHOOL_A_ID, SCHOOL_B_ID])
    expect(childB.school_name).toBe('[DEMO] École Horizon')
    const { status, data } = await call<{ overall_average: number }>(
      `/parent/children/${childB.student_id}/results/`,
    )
    expect(status).toBe(200)
    expect(data.overall_average).toBeGreaterThan(0)
  })

  it('filtre les notifications par école, sans changer le total non lu', async () => {
    const all = await notifications()
    const onlyB = await notifications(`?school=${SCHOOL_B_ID}`)
    expect(onlyB.results.length).toBeGreaterThan(0)
    expect(onlyB.results.every((n) => n.school_name === '[DEMO] École Horizon')).toBe(true)
    expect(onlyB.unread_count).toBe(all.unread_count)
    expect(all.unread_by_school).toEqual({
      [SCHOOL_A_ID]: 2,
      [SCHOOL_B_ID]: 1,
    })
  })

  it('ne marque comme lues que les notifications de l’école demandée', async () => {
    await call('/parent/notifications/read-all/', {
      body: { school: SCHOOL_B_ID },
    })
    expect((await notifications()).unread_by_school).toEqual({
      [SCHOOL_A_ID]: 2,
      [SCHOOL_B_ID]: 0,
    })
  })

  it('ouvre les pages d’une école reliée, jamais celles d’une autre', async () => {
    const tuition = `/payments/students/${childB.student_id}/status/`
    expect((await call(tuition, { school: SCHOOL_B_ID })).status).toBe(200)
    // L'enfant n'existe pas dans l'autre école, et une école non reliée est introuvable
    expect((await call(tuition, { school: SCHOOL_A_ID })).status).toBe(404)
    expect((await call('/school-settings/', { school: SCHOOL_C_ID })).status).toBe(404)
    expect((await call('/school-notices/', { school: SCHOOL_C_ID })).status).toBe(404)
  })

  it('adresse une demande à l’école de l’élève, ou à celle choisie', async () => {
    const base = { subject: 'Absence', description: 'Absent demain matin.' }
    const send = (body: object) =>
      call<{ school: string }>('/parent/support-requests/', {
        body: { ...base, ...body },
      })
    expect((await send({ student: childB.student_id })).data.school).toBe(SCHOOL_B_ID)
    expect((await send({ school: SCHOOL_A_ID })).data.school).toBe(SCHOOL_A_ID)
    expect((await send({})).status).toBe(400)
    expect((await send({ school: SCHOOL_C_ID })).status).toBe(400)
  })

  it('ne relie une école qu’avec l’accord du parent', async () => {
    const [request] = (await schools()).requests
    expect(request).toMatchObject({
      school_name: '[DEMO] École Les Lauriers',
      student_names: ['Junior T.'],
    })
    await call(`/parent/school-requests/${request!.id}/accept/`, { body: {} })
    expect((await schools()).requests).toEqual([])
    expect((await children()).map((c) => c.school)).toContain(SCHOOL_C_ID)
  })

  it('retire la demande refusée sans rien relier', async () => {
    const [request] = (await schools()).requests
    await call(`/parent/school-requests/${request!.id}/refuse/`, { body: {} })
    expect((await schools()).requests).toEqual([])
    expect((await children()).map((c) => c.school)).not.toContain(SCHOOL_C_ID)
    expect(
      (
        await call(`/parent/school-requests/${request!.id}/accept/`, {
          body: {},
        })
      ).status,
    ).toBe(404)
  })
})
