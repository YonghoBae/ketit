import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  // 2차 이관 표에 없는 화면만 StubPage로 남는다.
  it.each([['/notifications', '알림']])('renders %s with heading %s', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.getByText(/다음 단계/)).toBeInTheDocument()
  })
})

// 2차 이관 23화면의 라우트 골격. 웨이브가 각 페이지 본문을 채운다.
describe('2차 이관 라우트', () => {
  it.each([
    ['/checkout/jekyll', '안전결제'],
    ['/chat', '채팅'],
    ['/chat/thread-1', '채팅방'],
    ['/agents/new/chat', '예약구매 조건 대화'],
    ['/agents/agent-1/chat', '예약구매 조건 대화'],
    ['/agents/agent-1/match', '예약구매 매칭 완료'],
    ['/trade/order-1/dispute', '거래 문제 신고 (분쟁)'],
    ['/sell', '판매 등록'],
    ['/reverse/new', '자동구매 설정'],
    ['/reverse/rev-1', '역경매 목표가 예약'],
    ['/reverse/listings/rev-1', '역경매 티켓'],
    ['/my', 'MY'],
    ['/my/profile', '프로필 관리'],
    ['/my/wishlist', '관심 티켓'],
    ['/my/recent', '최근 본 티켓'],
    ['/my/reviews', '신뢰 등급 & 거래 후기'],
    ['/my/purchases', '구매 내역'],
    ['/my/sales', '판매 내역'],
    ['/my/addresses', '주소록 관리'],
    ['/my/payments', '결제 수단 & 정산 계좌'],
    ['/my/notifications', '알림 설정'],
    ['/my/support', '고객센터 & 1:1 문의'],
  ])('renders %s with heading %s', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  // 원본 각 화면의 `.backbar` / `.header` / `class="nav"` 유무 그대로.
  it.each([
    ['/chat', false, true],
    ['/my', false, true],
    ['/my/wishlist', true, true],
    ['/chat/thread-1', true, false],
    ['/checkout/jekyll', true, false],
    ['/sell', true, false],
    ['/reverse/new', true, false],
    ['/agents/agent-1/match', true, false],
    ['/my/support', true, false],
  ])('gives %s back=%s bottomNav=%s', (path, back, nav) => {
    renderAt(path)
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    const bar = within(screen.getByRole('banner', { name: '화면 헤더' }))
    expect(!!bar.queryByRole('button', { name: '뒤로' })).toBe(back)
    expect(!!screen.queryByRole('navigation', { name: '주요 화면' })).toBe(nav)
  })

  it('carries the original right-hand actions', () => {
    renderAt('/sell')
    expect(screen.getByRole('link', { name: '내 판매내역' })).toHaveAttribute('href', '/my/sales')
    renderAt('/my/sales')
    expect(screen.getByRole('link', { name: '+ 등록' })).toHaveAttribute('href', '/sell')
  })

  // 원본은 `편집` · `전체 삭제` · `+ 추가`를 백바 우측에 둔다. 링크가 아니라 상태를
  // 바꾸는 버튼이라, 표시는 라우트 맵이 정하고 핸들러는 그 화면이 실어 보낸다.
  it('fires the page handler from a back bar button action', async () => {
    const user = userEvent.setup()
    renderAt('/my/recent')
    const bar = within(screen.getByRole('banner', { name: '화면 헤더' }))
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
    await user.click(bar.getByRole('button', { name: '전체 삭제' }))
    expect(screen.queryAllByRole('article')).toHaveLength(0)
  })

  // 원본이 우측에 두는 공유·`···` 메뉴. 원본에서는 동작이 없어 스텁 화면으로 보낸다.
  it.each([
    ['/tickets/jekyll', '공유'],
    ['/agents/agent-1/chat', '더보기'],
    ['/chat/thread-jekyll', '더보기'],
    ['/reverse/target-1', '더보기'],
  ])('gives %s a named back bar action', (path, name) => {
    renderAt(path)
    const bar = within(screen.getByRole('banner', { name: '화면 헤더' }))
    expect(bar.getByRole('link', { name })).toHaveAttribute('href', '/more')
  })

  it('carries the peer rating in the chat room title, as the original does', () => {
    renderAt('/chat/thread-jekyll')
    const bar = within(screen.getByRole('banner', { name: '화면 헤더' }))
    expect(bar.getByText('제이엠 ★ 4.8')).toBeInTheDocument()
  })

  it('toggles 편집 from the wishlist back bar', async () => {
    const user = userEvent.setup()
    renderAt('/my/wishlist')
    const edit = within(screen.getByRole('banner', { name: '화면 헤더' })).getByRole('button', {
      name: '편집',
    })
    expect(edit).toHaveAttribute('aria-pressed', 'false')
    await user.click(edit)
    expect(edit).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('/search', () => {
  it('renders the dedicated search screen, not the market home', () => {
    renderAt('/search')
    expect(
      screen.getByRole('heading', { level: 1, name: '검색 · AI 필터' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'AI 변환 필터' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '공연 임박 매물' })).not.toBeInTheDocument()
  })
})

describe('route chrome', () => {
  it('keeps the global header and bottom nav on /', () => {
    renderAt('/')
    expect(screen.getByRole('banner', { name: '모바일 헤더' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
  })

  // 원본 search (4016)은 글로벌 헤더가 아니라 백바 + 하단 탭이다.
  it('gives /search a 검색 · AI 필터 back bar and keeps the bottom nav', () => {
    renderAt('/search')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    const backBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(backBar).getByText('검색 · AI 필터')).toBeInTheDocument()
    expect(within(backBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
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
    ['/chat', '채팅'],
    ['/my', 'MY'],
    ['/my/wishlist', 'MY'],
  ])('lights %s for %s', (path, label) => {
    renderAt(path)
    expectActiveTab(label)
  })
})
