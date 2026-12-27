import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { isPhotoRefused } from '../../legal'
import {
  extractMultipartFileBytes,
  MAX_PHOTO_BYTES,
  hasValidImageMagicBytes,
  buildReencodedAvatarSvg,
} from './photo'

export const studentPhotoHandlers = [
  http.post('/api/students/:id/photo/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    if (isPhotoRefused(student.id)) {
      return HttpResponse.json(
        { detail: 'Un parent a refusé la photo de cet élève.', code: 'photo_refused' },
        { status: 409 },
      )
    }

    const rawBuffer = await request.arrayBuffer()
    const rawBytes = new Uint8Array(rawBuffer)
    const fileBytes = extractMultipartFileBytes(rawBytes)
    if (!fileBytes || fileBytes.length === 0) {
      return HttpResponse.json(
        { photo: ['Aucun fichier image fourni.'], code: 'invalid_image_format' },
        { status: 400 },
      )
    }

    if (fileBytes.length > MAX_PHOTO_BYTES) {
      return HttpResponse.json(
        {
          photo: ['La photo dépasse la taille maximale autorisée de 2 Mo.'],
          code: 'file_too_large',
        },
        { status: 400 },
      )
    }

    if (!hasValidImageMagicBytes(fileBytes)) {
      return HttpResponse.json(
        {
          photo: ['Format non supporté. Utilisez un fichier PNG ou JPG valide.'],
          code: 'invalid_image_format',
        },
        { status: 400 },
      )
    }

    // Simulation du ré-encodage côté serveur
    student.photo_url = buildReencodedAvatarSvg(student)
    student.updated_at = new Date().toISOString()

    return HttpResponse.json({ photo_url: student.photo_url })
  }),

  http.delete('/api/students/:id/photo/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }
    student.photo_url = null
    student.updated_at = new Date().toISOString()
    return new HttpResponse(null, { status: 204 })
  }),
]
