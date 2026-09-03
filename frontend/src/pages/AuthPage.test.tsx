import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, accountApi, type LoginResponse, type UserProfile } from '../api'
import { AuthProvider } from '../auth/AuthProvider'
import RequireAuth from '../auth/RequireAuth'
import AuthPage from './AuthPage'

vi.mock('../config/runtime', () => ({ USE_MOCK_API: false, USE_REAL_API: true }))

const session: LoginResponse = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  tokenType: 'Bearer',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  userId: 1,
  role: 'USER',
}

const profile: UserProfile = {
  id: 1,
  nickname: '케티',
  email: 'ketit@example.com',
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

function renderAuth(path: string, state?: { from: string }) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route path="/agents" element={<h1>예약구매 도착</h1>} />
          <Route path="/" element={<h1>마켓 도착</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

function renderProtected(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route element={<RequireAuth />}>
            <Route path="/agents" element={<h1>예약구매 도착</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('AuthPage', () => {
  it('sends a signed-out visitor from a protected screen to login', async () => {
    renderProtected('/agents?status=active')

    expect(await screen.findByRole('heading', { name: '다시 만나서 반가워요' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '예약구매 도착' })).not.toBeInTheDocument()
  })

  it('logs in and returns to the protected destination', async () => {
    vi.spyOn(accountApi, 'login').mockResolvedValue(session)
    vi.spyOn(accountApi, 'me').mockResolvedValue(profile)
    const user = userEvent.setup()
    renderAuth('/login', { from: '/agents' })

    await user.type(screen.getByLabelText('이메일'), 'ketit@example.com')
    await user.type(screen.getByLabelText('비밀번호'), 'password123')
    await user.click(screen.getByRole('button', { name: '로그인' }))

    expect(await screen.findByRole('heading', { name: '예약구매 도착' })).toBeInTheDocument()
    expect(accountApi.login).toHaveBeenCalledWith({ email: 'ketit@example.com', password: 'password123' })
    expect(JSON.parse(localStorage.getItem('ketit.auth') ?? '{}')).toMatchObject({ accessToken: 'access-token' })
  })

  it('creates an account, then logs in through the canonical login endpoint', async () => {
    vi.spyOn(accountApi, 'signup').mockResolvedValue(profile)
    vi.spyOn(accountApi, 'login').mockResolvedValue(session)
    vi.spyOn(accountApi, 'me').mockResolvedValue(profile)
    const user = userEvent.setup()
    renderAuth('/signup')

    await user.type(screen.getByLabelText('닉네임'), '케티')
    await user.type(screen.getByLabelText('이메일'), 'ketit@example.com')
    await user.type(screen.getByLabelText('비밀번호'), 'password123')
    await user.click(screen.getByRole('button', { name: '가입하고 로그인' }))

    expect(await screen.findByRole('heading', { name: '마켓 도착' })).toBeInTheDocument()
    expect(accountApi.signup).toHaveBeenCalledBefore(vi.mocked(accountApi.login))
  })

  it('shows duplicate and field validation errors without losing entered values', async () => {
    vi.spyOn(accountApi, 'signup').mockRejectedValue(new ApiError(
      409,
      'EMAIL_DUPLICATE',
      '이미 사용 중인 이메일입니다.',
      [{ field: 'email', code: 'EMAIL_DUPLICATE', message: '다른 이메일을 입력해주세요.' }],
    ))
    const user = userEvent.setup()
    renderAuth('/signup')

    await user.type(screen.getByLabelText('닉네임'), '케티')
    await user.type(screen.getByLabelText('이메일'), 'used@example.com')
    await user.type(screen.getByLabelText('비밀번호'), 'password123')
    await user.click(screen.getByRole('button', { name: '가입하고 로그인' }))

    expect(await screen.findByText('이미 사용 중인 이메일입니다.')).toBeInTheDocument()
    expect(screen.getByLabelText('이메일')).toHaveAccessibleDescription('다른 이메일을 입력해주세요.')
    expect(screen.getByLabelText('이메일')).toHaveValue('used@example.com')
  })

  it('keeps the original destination when moving between login and signup', async () => {
    const user = userEvent.setup()
    renderAuth('/login', { from: '/agents' })
    await user.click(screen.getByRole('link', { name: '회원가입' }))
    expect(screen.getByRole('heading', { name: 'KETIT 계정 만들기' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: '로그인' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: '다시 만나서 반가워요' })).toBeInTheDocument())
  })
})
