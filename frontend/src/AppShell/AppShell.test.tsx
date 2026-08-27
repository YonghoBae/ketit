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

describe('desktop header', () => {
  it('exposes every destination the mobile chrome has, with the right hrefs', () => {
    renderAt('/')
    const header = screen.getByRole('banner', { name: '데스크톱 헤더' })
    const expected = [
      ['GETIT', '/'],
      ['마켓', '/'],
      ['검색', '/search'],
      ['예약구매', '/agents'],
      ['채팅', '/chat'],
      ['판매', '/sell'],
      ['알림', '/notifications'],
      ['MY', '/my'],
    ]
    for (const [name, href] of expected) {
      expect(within(header).getByRole('link', { name })).toHaveAttribute('href', href)
    }
  })

  it('marks MY — not 마켓 — as current on /trade/order-1', () => {
    renderAt('/trade/order-1')
    const header = screen.getByRole('banner', { name: '데스크톱 헤더' })
    expect(within(header).getByRole('link', { name: 'MY' })).toHaveAttribute('aria-current', 'page')
    expect(within(header).getByRole('link', { name: '마켓' })).not.toHaveAttribute('aria-current')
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
    expect(screen.getByRole('heading', { level: 1, name: '검색' })).toBeInTheDocument()
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
  })
})

describe('route chrome', () => {
  it.each([['/'], ['/search']])('keeps the global header and bottom nav on %s', (path) => {
    renderAt(path)
    expect(screen.getByRole('banner', { name: '모바일 헤더' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
  })

  it('gives /agents a 예약 구매 title bar with a bell, no back button, and the bottom nav', () => {
    renderAt('/agents')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    const titleBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(titleBar).getByText('예약 구매')).toBeInTheDocument()
    expect(within(titleBar).queryByRole('button', { name: '뒤로' })).not.toBeInTheDocument()
    expect(within(titleBar).getByRole('link', { name: '알림' })).toHaveAttribute(
      'href',
      '/notifications',
    )
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
  })

  it.each([
    ['/tickets/jekyll', '티켓 상세'],
    ['/agents/new', '예약구매 조건 설정'],
  ])('shows a back bar and no bottom nav on %s', (path, title) => {
    renderAt(path)
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: '주요 화면' })).not.toBeInTheDocument()
    const backBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(backBar).getByText(title)).toBeInTheDocument()
    expect(within(backBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
  })

  it('shows both a back bar and the bottom nav on /trade/:orderId', () => {
    renderAt('/trade/order-1')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
    const backBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(backBar).getByText('거래 진행')).toBeInTheDocument()
    expect(within(backBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
    expect(within(backBar).getByRole('link', { name: '판매자와 채팅' })).toHaveAttribute(
      'href',
      '/chat',
    )
  })
})

describe('bottom nav active tab', () => {
  function expectActiveTab(label: string) {
    const nav = screen.getByRole('navigation', { name: '주요 화면' })
    const active = within(nav)
      .getAllByRole('link')
      .filter((el) => el.getAttribute('aria-current') === 'page')
    expect(active).toHaveLength(1)
    expect(active[0]).toHaveAccessibleName(label)
  }

  // 원본 updateNavActive는 trade를 계정 화면 묶음(MY)으로 본다.
  it('lights MY on /trade/:orderId', () => {
    renderAt('/trade/order-1')
    expectActiveTab('MY')
  })

  it.each([
    ['/', '홈'],
    ['/search', '검색'],
    ['/agents', '예약구매'],
  ])('lights %s for %s', (path, label) => {
    renderAt(path)
    expectActiveTab(label)
  })
})
