import { apiFetch } from '../client'
import type {
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  MeResponse,
  RefreshResponse,
} from '../generated/schema'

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
