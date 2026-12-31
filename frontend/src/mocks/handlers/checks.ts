import { http, HttpResponse } from 'msw'
import type { FindingDetailDto, FindingDto, FindingSubject } from '../../api/types/checks'
import { findingsOf } from '../checks'
import { applySimulation, mockDb } from '../db'
import { paginate, requireFeatureAccess } from '../helpers'
import type { MockUserRecord } from '../seed'
import { fullName } from './attendance'
import { notFound, refuse } from './timetable'

interface Context {
  school: string
  user: MockUserRecord
  /** Absent pour la liste, ou s'il n'existe pas */
  finding: FindingDetailDto | undefined
  request: Request
}

function route(
  method: 'get' | 'post',
  path: string,
  run: (context: Context) => Response | Promise<Response>,
) {
  return http[method](`/api/checks/${path}`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'attendance', 'A')
    if ('error' in auth) return auth.error
    const { schoolId: school, user } = auth
    if (mockDb.schools.find((s) => s.id === school)!.plan !== 'PREMIUM') {
      return HttpResponse.json(
        {
          detail: "L'offre de l'école n'inclut pas les contrôles automatiques.",
          code: 'plan_feature_unavailable',
        },
        { status: 403 },
      )
    }
    const finding = findingsOf(school).find((row) => row.id === params.id)
    return params.id && !finding ? notFound() : run({ school, user, finding, request })
  })
}

function isAbout(subject: string | null, { kind, teacher }: FindingDto): boolean {
  const kinds: Record<FindingSubject, boolean> = {
    ROLL_CALL: kind === 'MISSING_ROLL_CALL' || (kind === 'PHONE_CLOCK' && !teacher),
    CHECK_IN:
      kind === 'MISSING_CHECK_IN' ||
      kind === 'WRONG_ROOM' ||
      (kind === 'PHONE_CLOCK' && Boolean(teacher)),
    ABSENCE: kind === 'LEFT_DURING_DAY' || kind === 'REPEATED_ABSENCES',
  }
  return !subject || kinds[subject as FindingSubject]
}

export const checksHandlers = [
  route('get', '', ({ school, request }) => {
    const url = new URL(request.url)
    const closed = url.searchParams.get('closed') === 'true'
    const every = findingsOf(school)
    const rows = every.filter(
      (row) =>
        Boolean(row.closed_at) === closed && isAbout(url.searchParams.get('subject'), row),
    )
    return HttpResponse.json({
      ...paginate(rows, url),
      open_count: every.filter((row) => !row.closed_at).length,
    })
  }),
  route('get', ':id/', ({ finding }) => HttpResponse.json(finding)),
  route('post', ':id/close/', async ({ school, user, finding, request }) => {
    if (finding!.closed_at) return refuse('Ce constat est déjà traité.', 'already_closed')
    const { comment } = (await request.json()) as { comment: string }
    const outcome = {
      comment,
      closed_at: new Date().toISOString(),
      closed_by: fullName(user),
    }
    mockDb.closedFindings.set(finding!.id, { school, finding: finding!, outcome })
    return HttpResponse.json({ ...finding, ...outcome })
  }),
  route('post', ':id/reopen/', ({ finding }) => {
    if (!mockDb.closedFindings.delete(finding!.id)) {
      return refuse("Ce constat n'a pas été traité à la main.", 'not_closed')
    }
    return HttpResponse.json({ ...finding, comment: '', closed_at: null, closed_by: null })
  }),
]
