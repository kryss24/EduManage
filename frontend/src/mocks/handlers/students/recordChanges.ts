import { http, HttpResponse } from 'msw'
import type { StudentGender, GuardianInput } from '../../../api/types/students'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { SCHOOL_A_ID, type MockStudentRecord } from '../../seed'
import { validateGuardianInputs, upsertGuardianForSchool, serializeStudentDetail } from './helpers'

export const studentChangeHandlers = [
  http.post('/api/students/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      birth_date?: string
      gender?: StudentGender
      classroom?: string
      guardians?: GuardianInput[]
    }

    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const birthDate = (body.birth_date ?? '').trim()
    const gender = body.gender

    const fieldErrors: Record<string, string[]> = {}
    if (!firstName) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!lastName) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      fieldErrors.birth_date = ['Saisissez une date de naissance valide.']
    } else if (birthDate > new Date().toISOString().slice(0, 10)) {
      fieldErrors.birth_date = ['La date de naissance doit être dans le passé.']
    }
    if (gender !== 'M' && gender !== 'F') {
      fieldErrors.gender = ['Le sexe doit être Masculin (M) ou Féminin (F).']
    }

    const classroom = mockDb.classrooms.find(
      (c) => c.id === body.classroom && c.school === schoolId,
    )
    if (!classroom) {
      fieldErrors.classroom = ['Classe invalide pour cette école.']
    }

    const guardianValidation = validateGuardianInputs(body.guardians, schoolId)
    if (guardianValidation.error) {
      fieldErrors.guardians = [guardianValidation.error]
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const year = mockDb.years.find((y) => y.id === classroom!.academic_year)
    if (year?.is_archived) {
      return HttpResponse.json(
        {
          detail: "Impossible d'inscrire un élève dans une année scolaire archivée.",
          code: 'year_archived',
        },
        { status: 409 },
      )
    }

    const schoolCode = schoolId === SCHOOL_A_ID ? 'A' : 'B'
    const nextNum = (mockDb.studentMatriculeCounterBySchool[schoolId] ?? 0) + 1
    mockDb.studentMatriculeCounterBySchool[schoolId] = nextNum
    const matricule = `EDU-${schoolCode}-${String(nextNum).padStart(4, '0')}`

    const now = new Date().toISOString()
    const created: MockStudentRecord = {
      id: nextMockUuid('88888888'),
      school: schoolId,
      matricule,
      first_name: firstName,
      last_name: lastName,
      birth_date: birthDate,
      gender: gender!,
      photo_url: null,
      created_at: now,
      updated_at: now,
    }
    mockDb.students.push(created)

    mockDb.enrollments.push({
      id: nextMockUuid('77777777'),
      school: schoolId,
      student: created.id,
      classroom: classroom!.id,
      academic_year: classroom!.academic_year,
    })

    for (const gInput of guardianValidation.items) {
      const guardianId = upsertGuardianForSchool(schoolId, gInput)
      const alreadyLinked = mockDb.studentGuardians.some(
        (sg) => sg.student === created.id && sg.guardian === guardianId,
      )
      if (!alreadyLinked) {
        mockDb.studentGuardians.push({
          id: nextMockUuid('cccccccc'),
          school: schoolId,
          student: created.id,
          guardian: guardianId,
          relationship: gInput.relationship ?? 'TUTOR',
        })
      }
    }

    return HttpResponse.json(serializeStudentDetail(created), { status: 201 })
  }),

  http.patch('/api/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      birth_date?: string
      gender?: StudentGender
      classroom?: string
      guardians?: GuardianInput[]
    }

    const nextFirst = (body.first_name ?? student.first_name).trim()
    const nextLast = (body.last_name ?? student.last_name).trim()
    const nextBirth = (body.birth_date ?? student.birth_date).trim()
    const nextGender = body.gender ?? student.gender

    const fieldErrors: Record<string, string[]> = {}
    if (!nextFirst) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!nextLast) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (!nextBirth || !/^\d{4}-\d{2}-\d{2}$/.test(nextBirth)) {
      fieldErrors.birth_date = ['Date de naissance invalide.']
    }
    if (nextGender !== 'M' && nextGender !== 'F') {
      fieldErrors.gender = ['Sexe invalide.']
    }

    if (body.guardians !== undefined) {
      const guardianValidation = validateGuardianInputs(body.guardians, schoolId)
      if (guardianValidation.error) {
        fieldErrors.guardians = [guardianValidation.error]
      }
    }

    let nextClassroom = null
    if (body.classroom) {
      nextClassroom =
        mockDb.classrooms.find((c) => c.id === body.classroom && c.school === schoolId) ?? null
      if (!nextClassroom) {
        fieldErrors.classroom = ['Classe invalide pour cette école.']
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    if (nextClassroom) {
      const year = mockDb.years.find((y) => y.id === nextClassroom.academic_year)
      if (year?.is_archived) {
        return HttpResponse.json(
          {
            detail: "Impossible d'inscrire dans une année scolaire archivée.",
            code: 'year_archived',
          },
          { status: 409 },
        )
      }

      const existingEnrollment = mockDb.enrollments.find(
        (e) =>
          e.school === schoolId &&
          e.student === student.id &&
          e.academic_year === nextClassroom.academic_year,
      )
      if (existingEnrollment) {
        existingEnrollment.classroom = nextClassroom.id
      } else {
        mockDb.enrollments.push({
          id: nextMockUuid('77777777'),
          school: schoolId,
          student: student.id,
          classroom: nextClassroom.id,
          academic_year: nextClassroom.academic_year,
        })
      }
    }

    if (body.guardians !== undefined) {
      const guardianValidation = validateGuardianInputs(body.guardians, schoolId)
      mockDb.studentGuardians = mockDb.studentGuardians.filter(
        (sg) => !(sg.school === schoolId && sg.student === student.id),
      )
      for (const gInput of guardianValidation.items) {
        const guardianId = upsertGuardianForSchool(schoolId, gInput)
        if (
          !mockDb.studentGuardians.some(
            (sg) => sg.student === student.id && sg.guardian === guardianId,
          )
        ) {
          mockDb.studentGuardians.push({
            id: nextMockUuid('cccccccc'),
            school: schoolId,
            student: student.id,
            guardian: guardianId,
            relationship: gInput.relationship ?? 'TUTOR',
          })
        }
      }
    }

    student.first_name = nextFirst
    student.last_name = nextLast
    student.birth_date = nextBirth
    student.gender = nextGender
    student.updated_at = new Date().toISOString()

    return HttpResponse.json(serializeStudentDetail(student))
  }),

  http.delete('/api/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    if (mockDb.studentsWithDependencies.has(student.id)) {
      return HttpResponse.json(
        {
          detail: 'Impossible de supprimer cet élève car des notes ou paiements y sont associés.',
          code: 'student_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.students = mockDb.students.filter((s) => s.id !== student.id)
    mockDb.enrollments = mockDb.enrollments.filter((e) => e.student !== student.id)
    mockDb.studentGuardians = mockDb.studentGuardians.filter((sg) => sg.student !== student.id)

    return new HttpResponse(null, { status: 204 })
  }),
]
