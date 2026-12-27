import { apiFetch } from '../client'
import type { SpacesResponseDto } from '../types/spaces'

export function getSpaces(): Promise<SpacesResponseDto> {
  return apiFetch<SpacesResponseDto>('/spaces/')
}
