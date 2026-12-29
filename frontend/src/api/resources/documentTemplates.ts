import { apiDownload, apiFetch } from '../client'
import type { PaginatedResponse } from '../pagination'
import type {
  CardsPrintInput,
  DocumentKind,
  DocumentTemplateDto,
  ZoneDto,
} from '../types/documentTemplates'

const BASE = '/document-templates/'

export function listTemplates(): Promise<DocumentTemplateDto[]> {
  return apiFetch<PaginatedResponse<DocumentTemplateDto>>(`${BASE}?page_size=100`).then(
    (page) => page.results,
  )
}

export function getTemplate(id: string): Promise<DocumentTemplateDto> {
  return apiFetch<DocumentTemplateDto>(`${BASE}${id}/`)
}

/** `files` : le document, et pour une carte son verso s'il est dans un second fichier. */
export function importTemplate(kind: DocumentKind, files: File[]): Promise<DocumentTemplateDto> {
  const body = new FormData()
  body.append('kind', kind)
  body.append('file', files[0]!)
  if (files[1]) body.append('back', files[1])
  return apiFetch<DocumentTemplateDto>(BASE, { method: 'POST', body })
}

export function updateTemplate(
  id: string,
  payload: { name?: string; zones?: ZoneDto[] },
): Promise<DocumentTemplateDto> {
  return apiFetch<DocumentTemplateDto>(`${BASE}${id}/`, { method: 'PATCH', body: payload })
}

export function deleteTemplate(id: string): Promise<void> {
  return apiFetch<void>(`${BASE}${id}/`, { method: 'DELETE' })
}

export function activateTemplate(id: string): Promise<DocumentTemplateDto> {
  return apiFetch<DocumentTemplateDto>(`${BASE}${id}/use/`, { method: 'POST' })
}

export function activateStandard(kind: DocumentKind): Promise<void> {
  return apiFetch<void>(`${BASE}use-standard/`, { method: 'POST', body: { kind } })
}

export function downloadTemplateExample(id: string): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(`${BASE}${id}/example/`)
}

export function printStudentCards(
  input: CardsPrintInput,
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload('/student-cards/print/', { method: 'POST', body: input })
}
