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

export type NotificationItem = {
  id: number
  type: string
  refId: number | null
  title: string
  body: string
  createdAt: string
  readAt: string | null
}

export type NotificationPage = Page<NotificationItem> & { unreadCount: number }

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
  notifications: (token: string, options: { unreadOnly?: boolean; cursor?: string; limit?: number } = {}) =>
    apiRequest<NotificationPage>(
      `/api/notifications${toQuery(options)}`, { token },
    ),
  readNotification: (token: string, id: number) =>
    apiRequest<{ id: number; readAt: string; unreadCount: number }>(`/api/notifications/${id}/read`, { method: 'POST', token }),
}
