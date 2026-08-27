import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('mobile bottom nav', () => {
  it('renders the five tabs with their hrefs', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: '주요 화면' })
    const expected = [
      ['홈', '/'],
      ['검색', '/search'],
      ['예약구매', '/agents'],
      ['채팅', '/chat'],
      ['MY', '/my'],
    ]
    for (const [label, href] of expected) {
      expect(within(nav).getByRole('link', { name: label })).toHaveAttribute('href', href)
    }
  })
})

describe('mobile header', () => {
  it('exposes the sell pill and the two icon buttons by accessible name', () => {
    renderAt('/')
    const header = screen.getByRole('banner', { name: '모바일 헤더' })
    expect(within(header).getByRole('link', { name: '판매' })).toHaveAttribute('href', '/sell')
    expect(within(header).getByRole('link', { name: '검색' })).toHaveAttribute('href', '/search')
    expect(within(header).getByRole('link', { name: '알림' })).toHaveAttribute(
      'href',
      '/notifications',
    )
  })
})

describe('stub routes', () => {
  it.each([
    ['/chat', '채팅'],
    ['/my', 'MY'],
    ['/sell', '판매 등록'],
    ['/notifications', '알림'],
  ])('renders %s with heading %s', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.getByText(/다음 단계/)).toBeInTheDocument()
  })
})

describe('/search', () => {
  it('renders the market listing', () => {
    renderAt('/search')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
  })
})
