import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, accountApi, refreshAuthSession, type LoginResponse, type UserProfile } from '../api'
import { AuthProvider } from './AuthProvider'

vi.mock('../config/runtime', () => ({ USE_MOCK_API: false, USE_REAL_API: true }))

const session: LoginResponse = {
  accessToken: 'old-access',
  refreshToken: 'old-refresh',
  tokenType: 'Bearer',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  userId: 1,
  role: 'USER',
}

const profile: UserProfile = {
  id: 1,
  nickname: '테스터',
  email: 'test@example.com',
  phoneNumber: null,
  phoneVerified: false,
  reviewScore: null,
  encoreVibeScore: 50,
  pointBalance: 0,
  sellerStatus: 'ACTIVE',
  sellSuspendedUntil: null,
  sellerCancelledOrderCount: 0,
  reactivationPendingListingCount: 0,
  version: 0,
}

beforeEach(() => {
  localStorage.setItem('ketit.auth', JSON.stringify(session))
  vi.spyOn(accountApi, 'me').mockResolvedValue(profile)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('AuthProvider refresh policy', () => {
  it('keeps the session on a transient network failure', async () => {
    vi.spyOn(accountApi, 'refresh').mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', '연결 실패'))
    render(<AuthProvider><span>app</span></AuthProvider>)

    await act(async () => {
      await expect(refreshAuthSession()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    })
    expect(localStorage.getItem('ketit.auth')).not.toBeNull()
  })

  it.each(['REFRESH_TOKEN_NOT_FOUND', 'REFRESH_TOKEN_EXPIRED', 'REFRESH_TOKEN_REVOKED'])(
    'clears the session for %s',
    async (code) => {
      vi.spyOn(accountApi, 'refresh').mockRejectedValue(new ApiError(409, code, '세션 종료'))
      render(<AuthProvider><span>app</span></AuthProvider>)

      await act(async () => {
        await expect(refreshAuthSession()).resolves.toBeNull()
      })
      expect(localStorage.getItem('ketit.auth')).toBeNull()
    },
  )
})
