import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { getOrCreateWorkflowRecord, syncClassroomSequenceLock, teachesIn } from './helpers'
import { openHonorRolls } from '../../honorRolls'
import { getMockSchoolSettings } from '../../schoolSettings'
import { buildWorkflowDetail } from './serializers'

export const gradeWorkflowDecisionHandlers = [
  http.post('/api/grades/workflow/validate/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'A')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as { classroom?: string; sequence?: string }
    if (!body.classroom || !body.sequence) {
      return HttpResponse.json(
        { detail: 'classroom et sequence sont obligatoires.' },
        { status: 400 },
      )
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === auth.schoolId,
    )
    const sequence = mockDb.sequences.find(
      (s) => s.id === body.sequence && s.school === auth.schoolId,
    )
    if (!classroom || !sequence) {
      return HttpResponse.json({ detail: 'Classe ou séquence introuvable.' }, { status: 404 })
    }

    const wf = getOrCreateWorkflowRecord(auth.schoolId, classroom.id, sequence.id)
    if (wf.status !== 'SUBMITTED') {
      return HttpResponse.json(
        {
          code: 'invalid_workflow_transition',
          detail: 'Seule une séquence soumise peut être validée.',
        },
        { status: 409 },
      )
    }

    const nowIso = new Date().toISOString()
    const actorName = `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    wf.status = 'VALIDATED'
    wf.validated_by_name = actorName
    wf.validated_at = nowIso
    wf.history.push({
      id: nextMockUuid('a1000000'),
      action: 'VALIDATED',
      from_status: 'SUBMITTED',
      to_status: 'VALIDATED',
      actor_name: actorName,
      comment: null,
      created_at: nowIso,
      own_grades: teachesIn(auth.user, classroom.id),
    })
    syncClassroomSequenceLock(auth.schoolId, classroom.id, sequence.id, 'VALIDATED')

    return HttpResponse.json(
      buildWorkflowDetail(auth.schoolId, classroom.id, sequence.id, auth.user.id),
    )
  }),

  http.post('/api/grades/workflow/return/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'A')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      classroom?: string
      sequence?: string
      comment?: string
    }
    if (!body.classroom || !body.sequence) {
      return HttpResponse.json(
        { detail: 'classroom et sequence sont obligatoires.' },
        { status: 400 },
      )
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === auth.schoolId,
    )
    const sequence = mockDb.sequences.find(
      (s) => s.id === body.sequence && s.school === auth.schoolId,
    )
    if (!classroom || !sequence) {
      return HttpResponse.json({ detail: 'Classe ou séquence introuvable.' }, { status: 404 })
    }

    const wf = getOrCreateWorkflowRecord(auth.schoolId, classroom.id, sequence.id)
    if (wf.status === 'PUBLISHED') {
      return HttpResponse.json(
        {
          code: 'publication_irreversible',
          detail: 'Impossible de renvoyer des notes déjà publiées (publication irréversible).',
        },
        { status: 409 },
      )
    }
    if (wf.status !== 'SUBMITTED' && wf.status !== 'VALIDATED') {
      return HttpResponse.json(
        {
          code: 'invalid_workflow_transition',
          detail: 'Seule une séquence soumise ou validée peut être renvoyée.',
        },
        { status: 409 },
      )
    }

    const comment = (body.comment ?? '').trim()
    if (comment.length < 3) {
      return HttpResponse.json(
        { comment: ['Un commentaire explicatif est obligatoire pour renvoyer les notes.'] },
        { status: 400 },
      )
    }

    const nowIso = new Date().toISOString()
    const actorName = `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    const prevStatus = wf.status
    wf.status = 'OPEN'
    wf.last_return_comment = comment
    wf.validated_by_name = null
    wf.validated_at = null
    wf.history.push({
      id: nextMockUuid('a1000000'),
      action: 'RETURNED',
      from_status: prevStatus,
      to_status: 'OPEN',
      actor_name: actorName,
      comment,
      created_at: nowIso,
    })
    syncClassroomSequenceLock(auth.schoolId, classroom.id, sequence.id, 'OPEN')

    return HttpResponse.json(
      buildWorkflowDetail(auth.schoolId, classroom.id, sequence.id, auth.user.id),
    )
  }),

  http.post('/api/grades/workflow/publish/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'A')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      classroom?: string
      sequence?: string
      confirm_irreversible?: boolean
    }
    if (!body.classroom || !body.sequence) {
      return HttpResponse.json(
        { detail: 'classroom et sequence sont obligatoires.' },
        { status: 400 },
      )
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === auth.schoolId,
    )
    const sequence = mockDb.sequences.find(
      (s) => s.id === body.sequence && s.school === auth.schoolId,
    )
    if (!classroom || !sequence) {
      return HttpResponse.json({ detail: 'Classe ou séquence introuvable.' }, { status: 404 })
    }

    const wf = getOrCreateWorkflowRecord(auth.schoolId, classroom.id, sequence.id)
    if (wf.status === 'PUBLISHED') {
      return HttpResponse.json(
        {
          code: 'publication_irreversible',
          detail: 'Ces notes sont déjà publiées.',
        },
        { status: 409 },
      )
    }
    if (wf.status !== 'VALIDATED') {
      return HttpResponse.json(
        {
          code: 'invalid_workflow_transition',
          detail: 'Les notes doivent d’abord être validées avant leur publication.',
        },
        { status: 409 },
      )
    }
    if (body.confirm_irreversible !== true) {
      return HttpResponse.json(
        {
          confirm_irreversible: [
            'La confirmation explicite de l’irréversibilité est requise pour publier.',
          ],
        },
        { status: 400 },
      )
    }

    const nowIso = new Date().toISOString()
    const actorName = `${auth.user.first_name} ${auth.user.last_name}`.trim() || auth.user.email
    wf.status = 'PUBLISHED'
    wf.published_by_name = actorName
    wf.published_at = nowIso
    wf.published_bands = getMockSchoolSettings(auth.schoolId).appreciation_bands
    wf.history.push({
      id: nextMockUuid('a1000000'),
      action: 'PUBLISHED',
      from_status: 'VALIDATED',
      to_status: 'PUBLISHED',
      actor_name: actorName,
      comment: 'Publication irréversible confirmée',
      created_at: nowIso,
    })
    syncClassroomSequenceLock(auth.schoolId, classroom.id, sequence.id, 'PUBLISHED')
    openHonorRolls(mockDb, auth.schoolId, classroom.id)

    return HttpResponse.json(
      buildWorkflowDetail(auth.schoolId, classroom.id, sequence.id, auth.user.id),
    )
  }),
]
