import { apiFetch } from '../client'
import type {
  ParentConsentsDto,
  ParentConsentsInput,
  PublisherDto,
  PublisherInput,
} from '../types/legal'

/** Publique : lue aussi par un visiteur qui n'est pas connecté. */
export function getPublisher(): Promise<PublisherDto> {
  return apiFetch<PublisherDto>('/publisher/', { skipAuthRefresh: true })
}

export function updatePublisher(payload: PublisherInput): Promise<PublisherDto> {
  return apiFetch<PublisherDto>('/publisher/', { method: 'PATCH', body: payload })
}

export function getParentConsents(): Promise<ParentConsentsDto> {
  return apiFetch<ParentConsentsDto>('/parent/consents/')
}

export function updateParentConsents(payload: ParentConsentsInput): Promise<ParentConsentsDto> {
  return apiFetch<ParentConsentsDto>('/parent/consents/', { method: 'PATCH', body: payload })
}
