import { http, HttpResponse } from 'msw'
import type { SchoolImageKind, SchoolImagesDto } from '../../api/types/schoolSettings'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import {
  extractMultipartFileBytes,
  hasValidImageMagicBytes,
  MAX_PHOTO_BYTES,
} from './students/photo'

const KINDS: readonly string[] = ['logo', 'stamp', 'signature']

/** Garde l'image envoyée, sous la forme d'une adresse `data:`. */
function toDataUrl(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `data:image/${bytes[0] === 0x89 ? 'png' : 'jpeg'};base64,${btoa(binary)}`
}

const allowsLogo = (schoolId: string) =>
  mockDb.schools.find((s) => s.id === schoolId)!.plan !== 'STARTER'

function serialize(schoolId: string): SchoolImagesDto {
  const url = (kind: SchoolImageKind) => mockDb.schoolImages.get(`${schoolId}:${kind}`) ?? null
  return {
    logo_url: url('logo'),
    stamp_url: url('stamp'),
    signature_url: url('signature'),
    logo_allowed: allowsLogo(schoolId),
  }
}

async function authorize(request: Request, kind?: string) {
  const sim = await applySimulation()
  if (sim) return { error: sim }
  const auth = requireFeatureAccess(request, 'school_settings', 'A')
  if ('error' in auth) return auth
  if (kind !== undefined && !KINDS.includes(kind)) {
    return { error: HttpResponse.json({ detail: 'Introuvable.' }, { status: 404 }) }
  }
  return auth
}

const refuse = (message: string, code: string) =>
  HttpResponse.json({ image: [message], code }, { status: 400 })

export const schoolImagesHandlers = [
  http.get('/api/school-settings/images/', async ({ request }) => {
    const auth = await authorize(request)
    return 'error' in auth ? auth.error : HttpResponse.json(serialize(auth.schoolId))
  }),

  http.post('/api/school-settings/images/:kind/', async ({ request, params }) => {
    const kind = String(params.kind)
    const auth = await authorize(request, kind)
    if ('error' in auth) return auth.error
    if (kind === 'logo' && !allowsLogo(auth.schoolId)) {
      return HttpResponse.json(
        { detail: "L'offre de l'école ne comprend pas le logo.", code: 'plan_feature_unavailable' },
        { status: 403 },
      )
    }
    const bytes = extractMultipartFileBytes(new Uint8Array(await request.arrayBuffer()))
    if (!bytes?.length || !hasValidImageMagicBytes(bytes)) {
      return refuse('Format non supporté. Utilisez une image PNG ou JPEG.', 'invalid_image_format')
    }
    if (bytes.length > MAX_PHOTO_BYTES) {
      return refuse("L'image dépasse la taille maximale de 2 Mo.", 'file_too_large')
    }
    mockDb.schoolImages.set(`${auth.schoolId}:${kind}`, toDataUrl(bytes))
    return HttpResponse.json(serialize(auth.schoolId))
  }),

  http.delete('/api/school-settings/images/:kind/', async ({ request, params }) => {
    const kind = String(params.kind)
    const auth = await authorize(request, kind)
    if ('error' in auth) return auth.error
    mockDb.schoolImages.delete(`${auth.schoolId}:${kind}`)
    return new HttpResponse(null, { status: 204 })
  }),
]
