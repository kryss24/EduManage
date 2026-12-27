import type { Post, SpaceRole } from '../../types/auth'
import { apiFetch } from '../client'
import type {
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  MeResponse,
  RefreshResponse,
} from '../generated/schema'
import type {
  MessageDetailResponse,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
} from '../types/schoolsUsers'

interface AccountSpaces {
  spaces?: SpaceRole[]
  pending_spaces?: SpaceRole[]
  posts?: Post[]
}

export function login(payload: LoginRequest): Promise<LoginResponse & AccountSpaces> {
  return apiFetch<LoginResponse & AccountSpaces>('/auth/login/', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  })
}

export function refresh(): Promise<RefreshResponse> {
  return apiFetch<RefreshResponse>('/auth/refresh/', {
    method: 'POST',
    skipAuthRefresh: true,
  })
}

export function logout(accessToken?: string | null): Promise<void> {
  return apiFetch<void>('/auth/logout/', {
    method: 'POST',
    accessToken,
    skipAuthRefresh: true,
  })
}

/** `space` et `schoolId` : poste demandé, à la place de celui qui est ouvert. */
export function getMe(
  accessToken?: string | null,
  space?: SpaceRole,
  schoolId?: string | null,
): Promise<MeResponse & AccountSpaces> {
  return apiFetch<MeResponse & AccountSpaces>('/auth/me/', {
    method: 'GET',
    accessToken,
    schoolId,
    headers: space ? { 'X-Space': space } : undefined,
  })
}

export function changePassword(payload: ChangePasswordRequest): Promise<void> {
  return apiFetch<void>('/auth/change-password/', {
    method: 'POST',
    body: payload,
  })
}

export function requestPasswordReset(
  payload: PasswordResetRequestInput,
): Promise<MessageDetailResponse> {
  return apiFetch<MessageDetailResponse>('/auth/password-reset/', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  })
}

export function confirmPasswordReset(
  payload: PasswordResetConfirmInput,
): Promise<MessageDetailResponse> {
  return apiFetch<MessageDetailResponse>('/auth/password-reset/confirm/', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  })
}
