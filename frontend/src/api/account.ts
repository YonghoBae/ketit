import { apiRequest, toQuery, type Page } from './client'
import type { UserProfile } from './types'

export type LoginResponse = {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresAt: string
  refreshTokenExpiresAt: string
  userId: number
  role: 'USER' | 'ADMIN'
}

export type LogoutResponse = { loggedOut: true }

export type PhoneVerificationRequest = {
  id: number
  phoneNumber: string
  expiresAt: string
  remainingAttempts: number
}

export type PhoneVerificationResult = {
  phoneNumber: string
  phoneVerified: true
  phoneVerifiedAt: string
}

export const accountApi = {
  signup: (body: { email: string; password: string; nickname: string }) =>
    apiRequest<UserProfile>('/api/auth/signup', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    apiRequest<LoginResponse>('/api/auth/login', { method: 'POST', body }),
  refresh: (refreshToken: string) =>
    apiRequest<LoginResponse>('/api/auth/refresh', { method: 'POST', body: { refreshToken }, skipAuthRefresh: true }),
  logout: (refreshToken: string) =>
    apiRequest<LogoutResponse>('/api/auth/logout', { method: 'POST', body: { refreshToken }, skipAuthRefresh: true }),
  me: (token: string) => apiRequest<UserProfile>('/api/users/me', { token }),
  updateMe: (token: string, body: { version: number; nickname: string }) =>
    apiRequest<UserProfile>('/api/users/me', { method: 'PATCH', token, body }),
  requestPhoneVerification: (token: string, phoneNumber: string) =>
    apiRequest<PhoneVerificationRequest>(
      '/api/phone-verifications', { method: 'POST', token, body: { phoneNumber } },
    ),
  verifyPhone: (token: string, id: number, code: string) =>
    apiRequest<PhoneVerificationResult>(
      `/api/phone-verifications/${id}/verify`, { method: 'POST', token, body: { code } },
    ),
  notifications: (token: string, cursor?: string) =>
    apiRequest<Page<{ id: number; type: string; title: string; body: string; createdAt: string; readAt: string | null }> & { unreadCount: number }>(
      `/api/notifications${toQuery({ cursor })}`, { token },
    ),
  readNotification: (token: string, id: number) =>
    apiRequest<{ id: number; readAt: string }>(`/api/notifications/${id}/read`, { method: 'POST', token }),
}
