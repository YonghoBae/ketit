import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserProfile } from '../../api'
import * as auth from '../../auth/AuthProvider'
import SupportCenterPage from './SupportCenterPage'

function signedIn(user: Partial<UserProfile>) {
  vi.spyOn(auth, 'useAuth').mockReturnValue({
    token: 'token', loading: false, user: user as UserProfile,
    login: async () => undefined, signup: async () => undefined,
    logout: async () => undefined, refreshUser: async () => undefined,
  })
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('고객센터 이메일 문의', () => {
  it('주소가 설정되지 않은 빌드에서는 문의 버튼을 그리지 않는다', () => {
    vi.stubEnv('VITE_SUPPORT_EMAIL', '')
    render(<MemoryRouter><SupportCenterPage /></MemoryRouter>)

    expect(screen.getByRole('link', { name: '분쟁 심사 내역 보기' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '이메일로 문의하기' })).not.toBeInTheDocument()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
  })

  it('설정된 주소로 회원 번호만 담은 메일 초안을 연다 — 이메일·전화번호는 넣지 않는다', () => {
    vi.stubEnv('VITE_SUPPORT_EMAIL', ' help@example.test ')
    signedIn({ id: 42, email: 'buyer@example.test', phoneNumber: '01012345678', nickname: '구매자' })
    render(<MemoryRouter><SupportCenterPage /></MemoryRouter>)

    const href = screen.getByRole('link', { name: '이메일로 문의하기' }).getAttribute('href')!
    const url = new URL(href)
    expect(url.protocol).toBe('mailto:')
    expect(url.pathname).toBe('help@example.test')
    expect(url.searchParams.get('subject')).toBe('[KETIT 문의] ')
    const body = url.searchParams.get('body')!
    expect(body).toContain('회원 번호: 42')
    expect(body).toContain(`접속 주소: ${window.location.origin}`)
    expect(href).not.toContain('buyer')
    expect(href).not.toContain('01012345678')
    expect(body).not.toMatch(/buyer|01012345678|구매자/)
    // encodeURIComponent: 공백이 '+'가 아니라 %20이어야 메일 앱이 그대로 보여 준다.
    expect(href).not.toContain('+')
  })

  it('사용자 정보가 없으면 회원 번호 자리에 로그인 전이라고 적는다', () => {
    vi.stubEnv('VITE_SUPPORT_EMAIL', 'help@example.test')
    render(<MemoryRouter><SupportCenterPage /></MemoryRouter>)

    const body = new URL(screen.getByRole('link', { name: '이메일로 문의하기' }).getAttribute('href')!).searchParams.get('body')
    expect(body).toContain('회원 번호: 로그인 전')
  })
})
