import { http, HttpResponse } from 'msw'
import type { ContractType, LanguageSection } from '../../../api/types/teachersSubjects'
import { openTeacherAccount } from '../../accountInvitations'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess, isValidEmail, isValidPhone } from '../../helpers'
import type { MockTeacherRecord } from '../../seed'
import {
  validateClassroomAssignments,
  serializeTeacher,
  syncTeacherUserClassroomIds,
} from './helpers'
import { setRolesActive } from '../schoolsUsers/members'

export const teacherChangeHandlers = [
  http.post('/api/teachers/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      email?: string
      phone?: string
      language_section?: LanguageSection
      monthly_salary?: number | null
      classroom_ids?: string[]
      is_active?: boolean
      create_account?: boolean
    }

    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const email = (body.email ?? '').trim().toLowerCase()
    const phone = (body.phone ?? '').trim()
    const section = body.language_section
    const classroomIds = Array.isArray(body.classroom_ids)
      ? Array.from(new Set(body.classroom_ids))
      : []

    const fieldErrors: Record<string, string[]> = {}
    if (!firstName) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!lastName) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!email || !isValidEmail(email)) {
      fieldErrors.email = ['Saisissez une adresse e-mail valide.']
    } else if (
      mockDb.teachers.some((t) => t.school === schoolId && t.email.toLowerCase() === email)
    ) {
      fieldErrors.email = ['Un enseignant avec cette adresse e-mail existe déjà dans cette école.']
    }
    if (phone && !isValidPhone(phone)) {
      fieldErrors.phone = [
        'Le numéro de téléphone doit contenir entre 8 et 15 chiffres (« + » optionnel).',
      ]
    }
    if (section !== 'FR' && section !== 'EN') {
      fieldErrors.language_section = ['La section linguistique doit être FR ou EN.']
    }
    if (
      body.monthly_salary !== undefined &&
      body.monthly_salary !== null &&
      (!Number.isInteger(body.monthly_salary) || body.monthly_salary < 0)
    ) {
      fieldErrors.monthly_salary = ['Le salaire mensuel doit être un entier positif en FCFA.']
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const assignConflict = validateClassroomAssignments(schoolId, null, section!, classroomIds)
    if (assignConflict) return assignConflict

    const now = new Date().toISOString()
    const created: MockTeacherRecord = {
      id: nextMockUuid('99999999'),
      school: schoolId,
      user: null,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      language_section: section!,
      is_active: body.is_active ?? true,
      monthly_salary: body.monthly_salary ?? null,
      created_at: now,
      updated_at: now,
    }
    const refusal = body.create_account ? openTeacherAccount(created) : null
    if (refusal) return HttpResponse.json({ email: [refusal] }, { status: 400 })
    mockDb.teachers.push(created)

    for (const classroomId of classroomIds) {
      mockDb.classroomTeachers.push({
        id: nextMockUuid('aaaaaaaa'),
        school: schoolId,
        classroom: classroomId,
        teacher: created.id,
        section: created.language_section,
      })
    }

    return HttpResponse.json(serializeTeacher(created, auth.user.role), { status: 201 })
  }),

  http.patch('/api/teachers/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const teacher = mockDb.teachers.find((t) => t.id === params.id && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      email?: string
      phone?: string
      language_section?: LanguageSection
      monthly_salary?: number | null
      contract_type?: ContractType
      hourly_rate?: number | null
      classroom_ids?: string[]
      is_active?: boolean
      deactivate_account?: boolean
      create_account?: boolean
    }

    const nextFirst = (body.first_name ?? teacher.first_name).trim()
    const nextLast = (body.last_name ?? teacher.last_name).trim()
    const nextEmail = (body.email ?? teacher.email).trim().toLowerCase()
    const nextPhone = (body.phone ?? teacher.phone).trim()
    const nextSection = body.language_section ?? teacher.language_section

    const fieldErrors: Record<string, string[]> = {}
    if (!nextFirst) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!nextLast) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!nextEmail || !isValidEmail(nextEmail)) {
      fieldErrors.email = ['Saisissez une adresse e-mail valide.']
    } else if (
      mockDb.teachers.some(
        (t) => t.id !== teacher.id && t.school === schoolId && t.email.toLowerCase() === nextEmail,
      )
    ) {
      fieldErrors.email = ['Un enseignant avec cette adresse e-mail existe déjà dans cette école.']
    }
    if (nextPhone && !isValidPhone(nextPhone)) {
      fieldErrors.phone = ['Numéro de téléphone invalide.']
    }
    if (nextSection !== 'FR' && nextSection !== 'EN') {
      fieldErrors.language_section = ['Section linguistique invalide.']
    }
    if (
      body.monthly_salary !== undefined &&
      body.monthly_salary !== null &&
      (!Number.isInteger(body.monthly_salary) || body.monthly_salary < 0)
    ) {
      fieldErrors.monthly_salary = ['Le salaire mensuel doit être un entier positif en FCFA.']
    }
    const nextContract = body.contract_type ?? teacher.contract_type
    const nextRate = body.hourly_rate === undefined ? teacher.hourly_rate : body.hourly_rate
    if (nextContract === 'HOURLY' && !nextRate) {
      fieldErrors.hourly_rate = ["Indiquez le taux horaire d'un vacataire."]
    }
    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const existingAssignments = mockDb.classroomTeachers.filter(
      (ct) => ct.school === schoolId && ct.teacher === teacher.id,
    )
    if (nextSection !== teacher.language_section && existingAssignments.length > 0) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de changer la section linguistique tant que cet enseignant est affecté à des classes.',
          code: 'teacher_has_assignments',
        },
        { status: 409 },
      )
    }

    if (body.classroom_ids !== undefined) {
      const nextIds = Array.from(new Set(body.classroom_ids))
      const assignConflict = validateClassroomAssignments(
        schoolId,
        teacher.id,
        nextSection,
        nextIds,
      )
      if (assignConflict) return assignConflict

      for (const ct of existingAssignments) {
        if (!nextIds.includes(ct.classroom)) {
          const carriesSubject = mockDb.subjects.some(
            (s) => s.classroom === ct.classroom && s.teacher === teacher.id,
          )
          if (carriesSubject) {
            return HttpResponse.json(
              {
                detail:
                  'Impossible de retirer une classe où cet enseignant est titulaire de matières.',
                code: 'teacher_has_subjects_in_classroom',
              },
              { status: 409 },
            )
          }
        }
      }

      mockDb.classroomTeachers = mockDb.classroomTeachers.filter(
        (ct) => !(ct.school === schoolId && ct.teacher === teacher.id),
      )
      for (const classroomId of nextIds) {
        mockDb.classroomTeachers.push({
          id: nextMockUuid('aaaaaaaa'),
          school: schoolId,
          classroom: classroomId,
          teacher: teacher.id,
          section: nextSection,
        })
      }
    }

    teacher.first_name = nextFirst
    teacher.last_name = nextLast
    teacher.email = nextEmail
    teacher.phone = nextPhone
    teacher.language_section = nextSection
    teacher.contract_type = nextContract
    teacher.hourly_rate = nextRate
    if (body.monthly_salary !== undefined) {
      teacher.monthly_salary = body.monthly_salary
    }
    if (typeof body.is_active === 'boolean') {
      teacher.is_active = body.is_active
    }
    if (body.create_account) {
      if (!teacher.is_active) {
        return HttpResponse.json(
          { create_account: ["Cet enseignant est désactivé : réactivez-le d'abord."] },
          { status: 400 },
        )
      }
      const refusal = openTeacherAccount(teacher)
      if (refusal) return HttpResponse.json({ email: [refusal] }, { status: 400 })
    }
    const account = mockDb.users.find((u) => u.id === teacher.user)
    if (body.deactivate_account && account) {
      setRolesActive(account, schoolId, false, ['TEACHER'])
    }
    teacher.updated_at = new Date().toISOString()
    syncTeacherUserClassroomIds(teacher)

    return HttpResponse.json(serializeTeacher(teacher, auth.user.role))
  }),

  http.delete('/api/teachers/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'teachers', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const teacher = mockDb.teachers.find((t) => t.id === params.id && t.school === schoolId)
    if (!teacher) {
      return HttpResponse.json({ detail: 'Enseignant introuvable.' }, { status: 404 })
    }

    const hasDeps =
      mockDb.classroomTeachers.some((ct) => ct.teacher === teacher.id) ||
      mockDb.subjects.some((s) => s.teacher === teacher.id)
    if (hasDeps) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de supprimer cet enseignant car il est affecté à des classes ou des matières.',
          code: 'teacher_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.teachers = mockDb.teachers.filter((t) => t.id !== teacher.id)
    mockDb.teacherLinkRequests = mockDb.teacherLinkRequests.filter((r) => r.teacher !== teacher.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
