import { http, HttpResponse } from 'msw'
import type { SequenceDto } from '../../../api/generated/schema'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { validateOrdering, applySort, paginate } from '../../helpers'
import { requireAcademicsAccess } from './helpers'

export const sequenceHandlers = [
  http.post('/api/academics/years/:id/generate-sequences/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    if (mockDb.sequences.some((s) => s.academic_year === year.id)) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire possède déjà des séquences.', code: 'conflict' },
        { status: 409 },
      )
    }

    const raw = (await request.json()) as Array<{ start_date?: string; end_date?: string }>
    if (!Array.isArray(raw) || raw.length !== 6) {
      return HttpResponse.json(
        { detail: 'Exactement 6 plages de dates doivent être fournies.' },
        { status: 400 },
      )
    }

    const validated: Array<{ number: number; start_date: string; end_date: string }> = []
    for (let idx = 0; idx < raw.length; idx += 1) {
      const i = idx + 1
      const period = raw[idx]
      if (!period?.start_date || !period?.end_date) {
        return HttpResponse.json(
          {
            detail: `Les dates de début et de fin sont obligatoires pour la séquence ${i}.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      if (period.end_date <= period.start_date) {
        return HttpResponse.json(
          {
            detail: `La date de fin doit être postérieure à la date de début pour la séquence ${i}.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      if (period.start_date < year.start_date || period.end_date > year.end_date) {
        return HttpResponse.json(
          {
            detail: `La séquence ${i} doit être comprise dans les limites de l'année scolaire.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      const prev = validated[validated.length - 1]
      if (prev && period.start_date <= prev.end_date) {
        return HttpResponse.json(
          {
            detail: `La séquence ${i} doit commencer après la fin de la séquence ${i - 1}.`,
            sequence_number: i,
          },
          { status: 400 },
        )
      }
      validated.push({ number: i, start_date: period.start_date, end_date: period.end_date })
    }

    const now = new Date().toISOString()
    const created: SequenceDto[] = validated.map((item) => ({
      id: nextMockUuid('33333333'),
      school: auth.schoolId,
      academic_year: year.id,
      number: item.number,
      trimester: Math.floor((item.number + 1) / 2),
      start_date: item.start_date,
      end_date: item.end_date,
      created_at: now,
      updated_at: now,
    }))
    mockDb.sequences.push(...created)
    return HttpResponse.json(created, { status: 201 })
  }),

  // ---- Séquences ----
  http.get('/api/academics/sequences/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['number', 'start_date'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.sequences.filter((s) => s.school === auth.schoolId)
    const yearId = url.searchParams.get('academic_year')
    if (yearId) {
      items = items.filter((s) => s.academic_year === yearId)
    }
    const numberParam = url.searchParams.get('number')
    if (numberParam) {
      items = items.filter((s) => s.number === Number(numberParam))
    }

    items = applySort(items, orderingOrErr ?? 'number', {
      number: (s) => s.number,
      start_date: (s) => s.start_date,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.delete('/api/academics/sequences/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const seq = mockDb.sequences.find((s) => s.id === params.id && s.school === auth.schoolId)
    if (!seq) {
      return HttpResponse.json({ detail: 'Séquence introuvable.' }, { status: 404 })
    }
    const year = mockDb.years.find((y) => y.id === seq.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    if (mockDb.sequencesWithGrades.has(seq.id)) {
      return HttpResponse.json(
        {
          detail: 'Impossible de supprimer cette séquence car des notes y sont associées.',
          code: 'sequence_has_grades',
        },
        { status: 409 },
      )
    }
    mockDb.sequences = mockDb.sequences.filter((s) => s.id !== seq.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
