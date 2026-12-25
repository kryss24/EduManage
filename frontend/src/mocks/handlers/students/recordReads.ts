import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess, validateOrdering, applySort, paginate } from '../../helpers'
import { visibleStudentIdsForUser, serializeStudent, serializeStudentDetail } from './helpers'

export const studentReadHandlers = [
  http.get('/api/students/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, [
      'last_name',
      'first_name',
      'matricule',
      'created_at',
    ])
    if (orderingOrErr instanceof Response) return orderingOrErr

    const yearId = url.searchParams.get('academic_year')
    const classroomId = url.searchParams.get('classroom')
    const gender = url.searchParams.get('gender')
    const search = url.searchParams.get('search')?.trim().toLowerCase()

    const visibleIds = visibleStudentIdsForUser(auth.user.id, auth.user.role, schoolId)

    let records = mockDb.students.filter((s) => s.school === schoolId)
    if (visibleIds) {
      records = records.filter((s) => visibleIds.has(s.id))
    }

    if (classroomId) {
      const enrolledInClass = new Set(
        mockDb.enrollments
          .filter((e) => e.school === schoolId && e.classroom === classroomId)
          .map((e) => e.student),
      )
      records = records.filter((s) => enrolledInClass.has(s.id))
    }

    if (yearId) {
      const enrolledInYear = new Set(
        mockDb.enrollments
          .filter((e) => e.school === schoolId && e.academic_year === yearId)
          .map((e) => e.student),
      )
      records = records.filter((s) => enrolledInYear.has(s.id))
    }

    if (gender === 'M' || gender === 'F') {
      records = records.filter((s) => s.gender === gender)
    }

    let items = records.map((s) => serializeStudent(s, yearId))

    if (search) {
      items = items.filter((s) => {
        const matchIdentity =
          s.first_name.toLowerCase().includes(search) ||
          s.last_name.toLowerCase().includes(search) ||
          `${s.first_name} ${s.last_name}`.toLowerCase().includes(search) ||
          s.matricule.toLowerCase().includes(search)
        const matchGuardian = s.guardians.some(
          (g) =>
            g.first_name.toLowerCase().includes(search) ||
            g.last_name.toLowerCase().includes(search) ||
            g.phone.toLowerCase().includes(search),
        )
        return matchIdentity || matchGuardian
      })
    }

    items = applySort(items, orderingOrErr ?? 'last_name', {
      last_name: (s) => `${s.last_name} ${s.first_name}`.toLowerCase(),
      first_name: (s) => `${s.first_name} ${s.last_name}`.toLowerCase(),
      matricule: (s) => s.matricule.toLowerCase(),
      created_at: (s) => s.created_at,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.get('/api/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const visibleIds = visibleStudentIdsForUser(auth.user.id, auth.user.role, schoolId)
    if (visibleIds && !visibleIds.has(student.id)) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    return HttpResponse.json(serializeStudentDetail(student))
  }),
]
