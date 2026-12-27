import { apiFetch } from '../client'
import type { SpacesResponseDto } from '../types/spaces'

/** Poste de direction ou de caisse proposé par une école. */
export function answerPostRequest(id: string, accept: boolean): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/post-requests/${id}/${accept ? 'accept' : 'refuse'}/`, {
    method: 'POST',
  })
}

export function getSpaces(): Promise<SpacesResponseDto> {
  return apiFetch<SpacesResponseDto>('/spaces/')
}
