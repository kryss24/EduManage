import { http, HttpResponse } from 'msw'
import type {
  CardsPrintInput,
  DocumentKind,
  DocumentTemplateDto,
  ZoneDto,
} from '../../api/types/documentTemplates'
import { REQUIRED_ZONES } from '../../config/documentZones'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import { paginate, requireFeatureAccess } from '../helpers'
import { buildMinimalPdfBytes } from '../pdfFixtures'
import { toDataUrl } from './students/photo'
import type { MockDocumentTemplateRecord } from '../seed/documentTemplates'

const MAX_TEMPLATES = 10
const PAPER = { report_card: [210, 297], student_card: [85.6, 54], honor_roll: [210, 297] } as const

/** La démonstration ne sait pas lire un PDF : une page neutre le remplace. */
const PDF_PAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1188" viewBox="0 0 210 297"><path d="M0 0h210v297H0z" fill="#fff"/><text x="105" y="20" font-family="sans-serif" font-size="5" text-anchor="middle" fill="#5b6472">Démonstration : le contenu du PDF n’est pas affiché</text></svg>',
)}`

const toDto = (record: MockDocumentTemplateRecord): DocumentTemplateDto => {
  const { school: _school, used, ...template } = record
  void _school
  return {
    ...template,
    missing_zones: REQUIRED_ZONES[record.kind].filter(
      (key) => !record.zones.some((zone) => zone.key === key),
    ),
    has_unused_changes:
      record.is_used && JSON.stringify(used) !== JSON.stringify(record.zones),
  }
}

const pdf = (name: string, lines: string[]) =>
  new HttpResponse(buildMinimalPdfBytes(lines).buffer as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${name}.pdf"`,
    },
  })

async function authorize(request: Request, id?: unknown) {
  const sim = await applySimulation()
  if (sim) return { error: sim }
  const auth = requireFeatureAccess(request, 'school_settings', 'A')
  if ('error' in auth) return { error: auth.error }
  const template = mockDb.documentTemplates.find(
    (item) => item.id === id && item.school === auth.schoolId,
  )
  if (id !== undefined && !template) {
    return { error: HttpResponse.json({ detail: 'Introuvable.' }, { status: 404 }) }
  }
  return { schoolId: auth.schoolId, template: template! }
}

/** Un seul modèle utilisé par type de document. */
function stopUsing(schoolId: string, kind: DocumentKind) {
  for (const item of mockDb.documentTemplates) {
    if (item.school === schoolId && item.kind === kind) item.is_used = false
  }
}

async function isLandscape(file: File): Promise<boolean | null> {
  if (typeof createImageBitmap === 'undefined' || file.type === 'application/pdf') return null
  const image = await createImageBitmap(file).catch(() => null)
  return image && image.width > image.height
}

async function importTemplate(schoolId: string, body: FormData) {
  const kind = body.get('kind') as DocumentKind
  const files = [body.get('file'), body.get('back')].filter(
    (file) => file !== null && typeof file !== 'string',
  )
  if (!files[0]) {
    return HttpResponse.json(
      { file: ['Aucun fichier fourni.'], code: 'missing_file' },
      { status: 400 },
    )
  }
  const kept = mockDb.documentTemplates.filter(
    (item) => item.school === schoolId && item.kind === kind,
  )
  if (kept.length >= MAX_TEMPLATES) {
    return HttpResponse.json(
      { detail: `Une école garde ${MAX_TEMPLATES} modèles au plus.`, code: 'template_limit' },
      { status: 409 },
    )
  }
  const [short, long] = [...PAPER[kind]].sort((a, b) => a - b) as [number, number]
  const landscape = (await isLandscape(files[0])) ?? kind !== 'report_card'
  const pages = await Promise.all(
    files.map(async (file, index) => ({
      side: index === 0 ? ('front' as const) : ('back' as const),
      url: file.type === 'application/pdf' ? PDF_PAGE : toDataUrl(new Uint8Array(await file.arrayBuffer())),
    })),
  )
  const record: MockDocumentTemplateRecord = {
    id: nextMockUuid('d0c00002'),
    school: schoolId,
    kind,
    name: files[0].name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Modèle',
    width: landscape ? long : short,
    height: landscape ? short : long,
    pages,
    zones: [],
    used: null,
    is_used: false,
    created_at: new Date().toISOString(),
  }
  mockDb.documentTemplates.push(record)
  return HttpResponse.json(toDto(record), { status: 201 })
}

export const documentTemplatesHandlers = [
  http.get('/api/document-templates/', async ({ request }) => {
    const auth = await authorize(request)
    if (auth.error) return auth.error
    const own = mockDb.documentTemplates.filter((item) => item.school === auth.schoolId)
    return HttpResponse.json(paginate(own.map(toDto), new URL(request.url)))
  }),

  http.post('/api/document-templates/', async ({ request }) => {
    const auth = await authorize(request)
    return auth.error ?? importTemplate(auth.schoolId, await request.formData())
  }),

  http.post('/api/document-templates/use-standard/', async ({ request }) => {
    const auth = await authorize(request)
    if (auth.error) return auth.error
    stopUsing(auth.schoolId, ((await request.json()) as { kind: DocumentKind }).kind)
    return new HttpResponse(null, { status: 204 })
  }),

  http.patch('/api/document-templates/:id/', async ({ request, params }) => {
    const auth = await authorize(request, params.id)
    if (auth.error) return auth.error
    const { name, zones } = (await request.json()) as { name?: string; zones?: ZoneDto[] }
    if (name !== undefined) auth.template.name = name
    if (zones !== undefined) auth.template.zones = zones
    return HttpResponse.json(toDto(auth.template))
  }),

  http.delete('/api/document-templates/:id/', async ({ request, params }) => {
    const auth = await authorize(request, params.id)
    if (auth.error) return auth.error
    mockDb.documentTemplates.splice(mockDb.documentTemplates.indexOf(auth.template), 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/document-templates/:id/use/', async ({ request, params }) => {
    const auth = await authorize(request, params.id)
    if (auth.error) return auth.error
    const { missing_zones } = toDto(auth.template)
    if (missing_zones.length > 0) {
      return HttpResponse.json(
        {
          detail: 'Placez toutes les informations obligatoires avant d’utiliser ce modèle.',
          code: 'template_incomplete',
          missing: missing_zones,
        },
        { status: 409 },
      )
    }
    stopUsing(auth.schoolId, auth.template.kind)
    Object.assign(auth.template, { is_used: true, used: auth.template.zones })
    return HttpResponse.json(toDto(auth.template))
  }),

  http.get('/api/document-templates/:id/example/', async ({ request, params }) => {
    const auth = await authorize(request, params.id)
    return auth.error ?? pdf('exemple', [auth.template.name, 'Awa EXEMPLE', '(Exemple mock)'])
  }),

  http.post('/api/student-cards/print/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const input = (await request.json()) as CardsPrintInput
    const classroom = mockDb.classrooms.find(
      (item) => item.id === input.classroom && item.school === auth.schoolId,
    )
    if (!classroom) return HttpResponse.json({ detail: 'Introuvable.' }, { status: 404 })
    const names = mockDb.enrollments
      .filter((item) => item.classroom === classroom.id)
      .filter((item) => !input.students || input.students.includes(item.student))
      .map((item) => mockDb.students.find((student) => student.id === item.student)!)
      .map((student) => `${student.matricule} ${student.first_name} ${student.last_name}`)
    return pdf(`cartes-${classroom.name}`, [`Cartes ${classroom.name}`, ...names])
  }),
]
