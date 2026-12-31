import { apiFetch } from '../client'
import type { FindingDetailDto, FindingFilters, FindingPageDto } from '../types/checks'

export const FINDINGS_PER_PAGE = 20

export function listFindings({ closed, subject, page }: FindingFilters) {
  const params = new URLSearchParams({ closed: String(closed), page: String(page) })
  if (subject) params.set('subject', subject)
  return apiFetch<FindingPageDto>(`/checks/?${params}`)
}

const path = (id: string) => `/checks/${encodeURIComponent(id)}/`

export const getFinding = (id: string) => apiFetch<FindingDetailDto>(path(id))

export const closeFinding = ({ id, comment }: { id: string; comment: string }) =>
  apiFetch<FindingDetailDto>(`${path(id)}close/`, { method: 'POST', body: { comment } })

export const reopenFinding = ({ id }: { id: string }) =>
  apiFetch<FindingDetailDto>(`${path(id)}reopen/`, { method: 'POST' })
