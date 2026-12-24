import { http, HttpResponse } from 'msw'
import type { TeacherDetailDto } from '../../../api/types/teachersSubjects'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess, validateOrdering, applySort, paginate } from '../../helpers'
import { serializeTeacher, serializeSubject } from './helpers'

export const teacherReadHandlers = [
  // ---- Enseignants ----
  http.get('/api/teachers/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['last_name', 'first_name', 'language_section'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let records = mockDb.teachers.filter((t) => t.school === schoolId)

    const classroomId = url.searchParams.get('classroom')
    if (classroomId) {
      const assignedTeacherIds = new Set(
        mockDb.classroomTeachers
          .filter((ct) => ct.school === schoolId && ct.classroom === classroomId)
          .map((ct) => ct.teacher),
      )
      records = records.filter((t) => assignedTeacherIds.has(t.id))
    }

    const section = url.searchParams.get('language_section')
    if (section === 'FR' || section === 'EN') {
      records = records.filter((t) => t.language_section === section)
    }

    const isActiveParam = url.searchParams.get('is_active')
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      records = records.filter((t) => t.is_active === (isActiveParam === 'true'))
    }

    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      records = records.filter(
        (t) =>
          t.first_name.toLowerCase().includes(search) ||
          t.last_name.toLowerCase().includes(search) ||
          `${t.first_name} ${t.last_name}`.toLowerCase().includes(search) ||
          t.email.toLowerCase().includes(search) ||
          t.phone.toLowerCase().includes(search),
      )
    }

    let items = records.map((t) => serializeTeacher(t, auth.user.role))
    items = applySort(items, orderingOrErr ?? 'last_name', {
      last_name: (t) => `${t.last_name} ${t.first_name}`.toLowerCase(),
      first_name: (t) => `${t.first_name} ${t.last_name}`.toLowerCase(),
      language_section: (t) => t.language_section,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.get('/api/teachers/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'L')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const teacher = mockDb.teachers.find((t) => t.id === params.id && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }

    const detail: TeacherDetailDto = {
      ...serializeTeacher(teacher, auth.user.role),
      subjects: mockDb.subjects
        .filter((s) => s.school === schoolId && s.teacher === teacher.id)
        .map(serializeSubject),
    }

    return HttpResponse.json(detail)
  }),
]
