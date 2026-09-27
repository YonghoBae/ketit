import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, accountApi, refreshAuthSession, type LoginResponse, type UserProfile } from '../api'
import { AuthProvider, useAuth } from './AuthProvider'

function LogoutButton() {
  const { logout } = useAuth()
  return <button type="button" onClick={() => void logout()}>로그아웃</button>
}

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
  profileImageUrl: null,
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
  it('exposes the login session ADMIN role without adding role to profile responses', async () => {
    localStorage.setItem('ketit.auth', JSON.stringify({ ...session, role: 'ADMIN' }))
    function Role() { return <p>{useAuth().role}</p> }
    render(<AuthProvider><Role /></AuthProvider>)
    expect(await screen.findByText('ADMIN')).toBeInTheDocument()
  })
  it('clears the local session and revokes the refresh token on logout', async () => {
    const logout = vi.spyOn(accountApi, 'logout').mockResolvedValue({ loggedOut: true })
    render(<AuthProvider><LogoutButton /></AuthProvider>)

    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

    expect(localStorage.getItem('ketit.auth')).toBeNull()
    expect(logout).toHaveBeenCalledWith('old-refresh')
  })

  it('discards a stored session whose refresh token has expired', async () => {
    localStorage.setItem('ketit.auth', JSON.stringify({
      ...session,
      refreshTokenExpiresAt: new Date(Date.now() - 1_000).toISOString(),
    }))

    render(<AuthProvider><span>app</span></AuthProvider>)

    expect(localStorage.getItem('ketit.auth')).toBeNull()
    expect(accountApi.me).not.toHaveBeenCalled()
  })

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
