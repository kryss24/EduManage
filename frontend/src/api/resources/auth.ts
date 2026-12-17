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

export function login(payload: LoginRequest): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/auth/login/', {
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

export function getMe(accessToken?: string | null): Promise<MeResponse> {
  return apiFetch<MeResponse>('/auth/me/', {
    method: 'GET',
    accessToken,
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
