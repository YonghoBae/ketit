import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { accountApi, type LoginResponse, type UserProfile } from '../../api'
import { AuthProvider } from '../../auth/AuthProvider'
import AuthPage from '../../pages/AuthPage'
import WishHeart from './WishHeart'

// 로그인 왕복을 실제 AuthProvider·AuthPage로 확인한다. 목업 모드는 토큰이 늘 있어 로그인 화면이 곧장 되돌린다.
vi.mock('../../config/runtime', () => ({ USE_MOCK_API: false, USE_REAL_API: true }))

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

function Url() {
  return <span data-testid="url">{useLocation().pathname}</span>
}

function renderHeart(signedIn: boolean, onToggle = vi.fn()) {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Url />
      <Routes>
        <Route path="/login" element={<p>로그인 화면</p>} />
        <Route
          path="/"
          element={<WishHeart performanceId={7} title="아이유 콘서트" signedIn={signedIn} wished={false} onToggle={onToggle} />}
        />
      </Routes>
    </MemoryRouter>,
  )
  return onToggle
}

it('비로그인에도 버튼이 보이고, 누르면 로그인으로 보낸다', async () => {
  const onToggle = renderHeart(false)
  const user = userEvent.setup()

  // 숨기면 기능이 있다는 사실 자체가 보이지 않는다.
  await user.click(screen.getByRole('button', { name: /아이유 콘서트 찜하기/ }))

  expect(screen.getByTestId('url')).toHaveTextContent('/login')
  expect(onToggle).not.toHaveBeenCalled()
})

it('비로그인으로 찜하려다 로그인하면 보던 화면으로 돌아온다', async () => {
  vi.spyOn(accountApi, 'login').mockResolvedValue({
    accessToken: 'access-token', refreshToken: 'refresh-token', tokenType: 'Bearer',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    userId: 1, role: 'USER',
  } satisfies LoginResponse)
  vi.spyOn(accountApi, 'me').mockResolvedValue({ id: 1, nickname: '케티', email: 'ketit@example.com' } as UserProfile)
  function Spy() {
    const location = useLocation()
    return <span data-testid="location">{JSON.stringify({ pathname: location.pathname, state: location.state })}</span>
  }
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/ranking?genre=CONCERT']}>
        <Spy />
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/" element={<h1>마켓 도착</h1>} />
          <Route
            path="/ranking"
            element={<><h1>순위 화면</h1><WishHeart performanceId={7} title="아이유 콘서트" signedIn={false} wished={false} onToggle={vi.fn()} /></>}
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: /아이유 콘서트 찜하기/ }))

  // RequireAuth와 같은 형식이다 — from이 없으면 AuthPage가 홈으로 보낸다.
  expect(JSON.parse(screen.getByTestId('location').textContent ?? '{}')).toMatchObject({ pathname: '/login', state: { from: '/ranking?genre=CONCERT' } })
  expect(screen.getByRole('status')).toHaveTextContent('로그인하면 공연을 찜할 수 있어요.')

  await user.type(screen.getByLabelText('이메일'), 'ketit@example.com')
  await user.type(screen.getByLabelText('비밀번호'), 'password123')
  await user.click(screen.getByRole('button', { name: '로그인' }))

  expect(await screen.findByRole('heading', { name: '순위 화면' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: '마켓 도착' })).not.toBeInTheDocument()
})

it('로그인 상태면 그 자리에서 토글한다', async () => {
  const onToggle = renderHeart(true)
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: /아이유 콘서트 찜하기/ }))

  expect(onToggle).toHaveBeenCalledWith(7)
  expect(screen.getByTestId('url')).toHaveTextContent('/')
})

it('포스터 위에서 읽히되 흰 동그라미를 깔지 않는다', () => {
  const { container } = render(
    <MemoryRouter><WishHeart performanceId={1} title="테스트 공연" signedIn wished={false} onToggle={() => {}} /></MemoryRouter>,
  )
  const wrapper = container.firstElementChild as HTMLElement
  // 아이콘 자체에 흰 테두리와 그림자를 줘서 배경과 무관하게 윤곽이 선다.
  expect(wrapper.className).toContain('stroke:white')
  expect(wrapper.className).toContain('drop-shadow')
  // 흰 원을 되살리면 포스터 위에 흰 덩어리가 생겨 순위 숫자와 눈을 다툰다.
  expect(wrapper.className).not.toContain('bg-surface')
})
