import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, accountApi, type PhoneVerificationIssued } from '../api'
import PasswordResetPage from './PasswordResetPage'

vi.mock('../config/runtime', () => ({ USE_MOCK_API: false, USE_REAL_API: true }))
const auth = vi.hoisted(() => ({ token: null as string | null, user: null as { email: string } | null, logout: vi.fn(async () => undefined) }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => auth }))

const issued: PhoneVerificationIssued = {
  id: 91,
  code: 'GETIT 482913',
  sendTo: '1666-3538',
  smsUri: 'sms:1666-3538?body=GETIT%20482913',
  qrCode: null,
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
}

/** 인증 패널을 통과시킨다. 패널은 스스로 아무것도 부르지 않으므로 버튼을 눌러야 진행된다. */
async function passPhoneVerification(user: ReturnType<typeof userEvent.setup>) {
  vi.spyOn(accountApi, 'requestPhoneVerification').mockResolvedValue(issued)
  vi.spyOn(accountApi, 'checkPhoneVerification').mockResolvedValue({ verified: true, expiresAt: issued.expiresAt })
  await user.type(screen.getByLabelText('휴대전화번호'), '01012345678')
  await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
  await user.click(screen.getByRole('button', { name: '인증 확인' }))
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/password-reset']}>
      <Routes>
        <Route path="/password-reset" element={<PasswordResetPage />} />
        <Route path="/login" element={<h1>로그인 도착</h1>} />
        <Route path="/signup" element={<h1>가입 도착</h1>} />
        <Route path="/" element={<h1>마켓 도착</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  auth.token = null
  auth.user = null
  auth.logout.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PasswordResetPage', () => {
  it('shows only the phone panel before the number is proven', () => {
    renderPage()

    expect(screen.getByLabelText('휴대전화번호')).toBeInTheDocument()
    expect(screen.queryByLabelText('새 비밀번호')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('새 비밀번호 확인')).not.toBeInTheDocument()
  })

  it('reveals both password fields once the number is proven', async () => {
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)

    expect(await screen.findByLabelText('새 비밀번호')).toBeInTheDocument()
    expect(screen.getByLabelText('새 비밀번호 확인')).toBeInTheDocument()
  })

  it('refuses to submit when the two passwords differ', async () => {
    vi.spyOn(accountApi, 'resetPassword').mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password124')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByText('비밀번호가 일치하지 않습니다.')).toBeInTheDocument()
    expect(accountApi.resetPassword).not.toHaveBeenCalled()
  })

  it('rejects a too-short password before asking the server', async () => {
    vi.spyOn(accountApi, 'resetPassword').mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'short')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'short')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByText('비밀번호는 8자 이상이어야 합니다.')).toBeInTheDocument()
    expect(screen.getByLabelText('새 비밀번호')).toHaveFocus()
    expect(accountApi.resetPassword).not.toHaveBeenCalled()
  })

  it('lets the new password be revealed', async () => {
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.click(screen.getByRole('button', { name: '새 비밀번호 보기' }))

    expect(screen.getByLabelText('새 비밀번호')).toHaveAttribute('type', 'text')
  })

  it('carries no account name or logout notice when the visitor is signed out', async () => {
    const user = userEvent.setup()
    const { container } = renderPage()

    await passPhoneVerification(user)
    await screen.findByLabelText('새 비밀번호')

    expect(container.querySelector('input[autocomplete="username"]')).toBeNull()
    expect(screen.queryByText(/다시 로그인해야 해요/)).not.toBeInTheDocument()
  })

  it('names the account and warns about signing out everywhere in change mode', async () => {
    auth.token = 'access-token'
    auth.user = { email: 'ketit@example.com' }
    const user = userEvent.setup()
    const { container } = render(
      <MemoryRouter initialEntries={['/password-reset?mode=change']}>
        <Routes>
          <Route path="/password-reset" element={<PasswordResetPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await passPhoneVerification(user)
    await screen.findByLabelText('새 비밀번호')

    const username = container.querySelector('input[autocomplete="username"]')
    expect(username).toHaveValue('ketit@example.com')
    expect(username?.closest('form')).toBe(screen.getByLabelText('새 비밀번호').closest('form'))
    expect(screen.getByText('변경하면 이 기기에서 로그아웃되고, 다른 기기에서도 다시 로그인해야 해요.')).toBeInTheDocument()
  })

  it('sends the ticket pair and the new password, then moves to login', async () => {
    vi.spyOn(accountApi, 'resetPassword').mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password123')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByRole('heading', { name: '로그인 도착' })).toBeInTheDocument()
    expect(accountApi.resetPassword).toHaveBeenCalledWith({
      phoneVerificationId: issued.id, code: issued.code, newPassword: 'password123',
    })
  })

  it('clears the signed-in session after changing the password from My', async () => {
    auth.token = 'access-token'
    vi.spyOn(accountApi, 'resetPassword').mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/password-reset?mode=change']}>
        <Routes>
          <Route path="/password-reset" element={<PasswordResetPage />} />
          <Route path="/login" element={<h1>로그인 도착</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('계정 보안')).toBeInTheDocument()
    expect(screen.getByText('가입할 때 인증한 휴대전화번호로 본인을 확인한 뒤 비밀번호를 변경합니다.')).toBeInTheDocument()
    expect(screen.queryByText('비밀번호가 기억났나요?')).not.toBeInTheDocument()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password123')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByRole('heading', { name: '로그인 도착' })).toBeInTheDocument()
    expect(auth.logout).toHaveBeenCalledOnce()
  })

  it('offers signup when the proven number has no account', async () => {
    vi.spyOn(accountApi, 'resetPassword').mockRejectedValue(new ApiError(404, 'ACCOUNT_NOT_FOUND', 'no account'))
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password123')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByText('이 번호로 가입한 계정이 없습니다. 회원가입을 진행해주세요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '회원가입 하러 가기' })).toHaveAttribute('href', '/signup')
    // 가입 안내와 비밀번호 폼은 서로 배타적인 행동이다. 둘을 같이 내밀지 않는다.
    expect(screen.queryByLabelText('새 비밀번호')).not.toBeInTheDocument()
  })

  it('recovers when a different number is verified after ACCOUNT_NOT_FOUND', async () => {
    vi.spyOn(accountApi, 'resetPassword').mockRejectedValue(new ApiError(404, 'ACCOUNT_NOT_FOUND', 'no account'))
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password123')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))
    expect(await screen.findByText('이 번호로 가입한 계정이 없습니다. 회원가입을 진행해주세요.')).toBeInTheDocument()

    // 안내가 부른 행동 그대로 — 다른 번호로 다시 인증한다.
    await user.clear(screen.getByLabelText('새 휴대전화번호'))
    await user.type(screen.getByLabelText('새 휴대전화번호'), '01087654321')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
    await user.click(screen.getByRole('button', { name: '인증 확인' }))

    expect(await screen.findByLabelText('새 비밀번호')).toBeInTheDocument()
    expect(screen.queryByText('이 번호로 가입한 계정이 없습니다. 회원가입을 진행해주세요.')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '회원가입 하러 가기' })).not.toBeInTheDocument()
  })

  it('treats a 200 with an empty body as success (the real client path)', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), init })
      // 재설정은 이 앱에서 유일한 200-empty 응답이다. 204가 아니다.
      return new Response(null, { status: 200 })
    }))
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password123')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByRole('heading', { name: '로그인 도착' })).toBeInTheDocument()
    const sent = requests.find(({ url }) => url.includes('/api/auth/password-reset'))
    expect(sent?.init?.method).toBe('POST')
    expect(JSON.parse(String(sent?.init?.body))).toEqual({
      phoneVerificationId: issued.id, code: issued.code, newPassword: 'password123',
    })
  })

  it('drops a ticket the server rejected and asks for verification again', async () => {
    vi.spyOn(accountApi, 'resetPassword').mockRejectedValue(new ApiError(409, 'PHONE_CODE_EXPIRED', 'expired'))
    const user = userEvent.setup()
    renderPage()

    await passPhoneVerification(user)
    await user.type(await screen.findByLabelText('새 비밀번호'), 'password123')
    await user.type(screen.getByLabelText('새 비밀번호 확인'), 'password123')
    await user.click(screen.getByRole('button', { name: '비밀번호 변경' }))

    expect(await screen.findByText('휴대전화 인증이 만료되었습니다. 새 코드를 요청해주세요.')).toBeInTheDocument()
    expect(screen.queryByLabelText('새 비밀번호')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '인증 코드 받기' })).toBeInTheDocument()
  })

  it('goes back to the previous screen', async () => {
    const user = userEvent.setup()
    // 직전 화면을 홈이 아닌 것으로 둔다 — 홈이면 폴백이 잘못 타도 같은 화면이라 통과한다.
    render(
      <MemoryRouter initialEntries={['/login', '/password-reset']} initialIndex={1}>
        <Routes>
          <Route path="/password-reset" element={<PasswordResetPage />} />
          <Route path="/login" element={<h1>로그인 도착</h1>} />
          <Route path="/" element={<h1>마켓 도착</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: '뒤로' }))
    expect(await screen.findByRole('heading', { name: '로그인 도착' })).toBeInTheDocument()
  })

  it('goes home when it is the first entry in history', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '뒤로' }))
    expect(await screen.findByRole('heading', { name: '마켓 도착' })).toBeInTheDocument()
  })
})
