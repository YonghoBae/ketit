import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
      ['홈', '/'], ['자동구매', '/agents'], ['판매', '/sell'],
      ['채팅', '/chat'], ['마이페이지', '/my'],
    ]
    for (const [label, href] of expected) {
      expect(within(nav).getByRole('link', { name: label })).toHaveAttribute('href', href)
    }
    expect(within(nav).queryByRole('link', { name: '임박 공연' })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: '챗봇' })).not.toBeInTheDocument()
  })

  // resizes-content라 키보드가 열리면 탭이 키보드 바로 위로 올라와 입력 화면을 72px 더 먹었다.
  it('hides while a text field has focus and comes back on blur', () => {
    renderAt('/')
    const field = document.createElement('input')
    document.body.append(field)

    act(() => field.focus())
    expect(screen.queryByRole('navigation', { name: '주요 화면' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'AI 티켓 챗봇 열기' })).not.toBeInTheDocument()

    act(() => field.blur())
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
    field.remove()
  })

  it('stays when focus lands on a control that opens no keyboard', () => {
    renderAt('/')
    const box = document.createElement('input')
    box.type = 'checkbox'
    document.body.append(box)

    act(() => box.focus())
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
    box.remove()
  })
})

describe('desktop header', () => {
  it.each(['/lastcall', '/lastcall?view=calendar', '/lastcall?view=list'])(
    'marks only the lastcall tab as current on %s',
    (path) => {
      renderAt(path)
      const nav = within(screen.getByRole('navigation', { name: '주요 메뉴' }))
      expect(nav.getByRole('link', { name: '임박 공연 달력' })).toHaveAttribute('aria-current', 'page')
      expect(nav.getByRole('link', { name: '마켓' })).not.toHaveAttribute('aria-current')
      expect(nav.getAllByRole('link', { current: 'page' })).toHaveLength(1)
    },
  )

  it('exposes every destination the mobile chrome has, with the right hrefs', () => {
    renderAt('/')
    const header = screen.getByRole('banner', { name: '데스크톱 헤더' })
    const expected = [
      ['KETIT', '/'],
      ['마켓', '/'],
      ['임박 공연 달력', '/lastcall?view=calendar'],
      ['티켓 검색', '/search'],
      ['자동구매', '/agents'],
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
  it('places the lastcall calendar at the far right of the quick menu', () => {
    renderAt('/')
    const header = screen.getByRole('banner', { name: '모바일 헤더' })
    expect(within(header).queryByRole('link', { name: '판매' })).not.toBeInTheDocument()

    const quickMenu = within(header).getByRole('navigation', { name: '모바일 빠른 메뉴' })
    const links = within(quickMenu).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      '알림', '임박 공연 달력',
    ])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/notifications', '/?lastcall=1&view=calendar#lastcall',
    ])
    for (const link of links) expect(link).toHaveClass('size-11')
    expect(within(header).getByRole('link', { name: '티켓 검색' })).toHaveAttribute('href', '/search')
  })

  it('keeps only the brand row pinned on short viewports so the search row scrolls away', () => {
    // jsdom은 미디어 쿼리를 평가하지 않는다. 실제 동작은 360×400에서 눈으로 확인했고,
    // 여기서는 그 높이에서만 헤더를 풀고 브랜드 줄만 sticky로 두는 규칙이 붙어 있는지 본다.
    renderAt('/')
    const header = screen.getByRole('banner', { name: '모바일 헤더' })
    const short = 'max-md:[@media(max-height:500px)]:'
    expect(header).toHaveClass('sticky', `${short}contents`)
    const brandRow = within(header).getByRole('navigation', { name: '모바일 빠른 메뉴' }).parentElement!
    expect(brandRow).toHaveClass(`${short}sticky`, `${short}top-0`)
    const searchRow = within(header).getByRole('link', { name: '티켓 검색' }).parentElement!
    expect(searchRow.className).not.toContain('sticky')
  })
})

describe('floating buttons (AI chatbot + recent/wish shortcut)', () => {
  it.each(['/', '/search', '/agents', '/my', '/my/wishlist'])(
    'shows on the main mobile surface %s',
    async (path) => {
      renderAt(path)
      if (path === '/my') await screen.findByText('제이엠')
      expect(screen.getByRole('link', { name: 'AI 티켓 챗봇 열기' })).toHaveAttribute('href', '/search/chat')
      expect(screen.getByRole('link', { name: '최근 본·찜한 공연 보기' })).toHaveAttribute('href', '/my/wishlist?tab=viewed')
    },
  )

  it.each(['/search/chat', '/chat/thread-1', '/trade/order-1', '/sell', '/checkout/jekyll', '/agents/new'])(
    'stays out of focused task screen %s',
    async (path) => {
      renderAt(path)
      if (path === '/chat/thread-1') await screen.findByRole('alert')
      if (path === '/sell') await screen.findByLabelText('공연 검색')
      expect(screen.queryByRole('link', { name: 'AI 티켓 챗봇 열기' })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: '최근 본·찜한 공연 보기' })).not.toBeInTheDocument()
    },
  )

  // 목업은 스토어의 최근 본 첫 항목(`recentlyViewed`)을 썸네일로 쓴다.
  it('shows the latest viewed poster on the recent shortcut', () => {
    renderAt('/')
    const recent = screen.getByRole('link', { name: '최근 본·찜한 공연 보기' })
    expect(recent.querySelector('img')).not.toBeNull()
  })

  // 내리는 동안 카드 오른쪽(가격·하트·`나머지 N개 보기`)을 덮지 않게 접고, 올리면 되돌린다.
  it('folds away while scrolling down and returns on scroll up', () => {
    const scrollTo = (y: number) => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true, writable: true })
      fireEvent.scroll(window)
    }
    renderAt('/')
    const fab = () => screen.getByRole('link', { name: 'AI 티켓 챗봇 열기', hidden: true }).parentElement!

    expect(fab()).not.toHaveAttribute('data-collapsed')
    scrollTo(300)
    expect(fab()).toHaveAttribute('data-collapsed')
    expect(fab()).toHaveAttribute('inert')
    // 몇 px 흔들린 것은 방향으로 치지 않는다.
    scrollTo(297)
    expect(fab()).toHaveAttribute('data-collapsed')
    scrollTo(200)
    expect(fab()).not.toHaveAttribute('data-collapsed')
    expect(fab()).not.toHaveAttribute('inert')
    scrollTo(0)
  })
})

// 2차 이관 23화면의 라우트 골격. 웨이브가 각 페이지 본문을 채운다.
describe('2차 이관 라우트', () => {
  it.each([
    ['/checkout/jekyll', '안전결제'],
    ['/chat', '주문 채팅'],
    ['/chat/thread-1', '주문 채팅'],
    ['/agents/new/chat', '자동구매 조건 대화'],
    ['/agents/agent-1/chat', '자동구매 조건 대화'],
    ['/agents/agent-1/match', '자동구매 매칭 완료'],
    ['/trade/order-1/dispute', '거래 문제 신고 (분쟁)'],
    ['/sell', '판매 등록'],
    ['/reverse/new', '자동구매 설정'],
    ['/reverse/rev-1', '자동구매'],
    ['/reverse/listings/rev-1', '자동인하 티켓'],
    ['/my', 'MY'],
    ['/my/profile', '프로필 관리'],
    ['/my/wishlist', '찜한 공연'],
    ['/my/recent', '최근 본 티켓'],
    ['/my/reviews', '받은 거래 리뷰'],
    ['/my/purchases', '구매 관리'],
    ['/my/listings', '판매 관리'],
    ['/my/payments', '등록 카드'],
    ['/my/notifications', '알림 설정'],
    ['/my/support', '고객센터'],
    ['/my/disputes', '분쟁 심사 내역'],
  ])('renders %s with heading %s', async (path, heading) => {
    renderAt(path)
    if (path === '/chat') await screen.findByRole('link', { name: /티켓요정/ })
    if (path === '/chat/thread-1') await screen.findByRole('alert')
    if (path === '/my/reviews') await screen.findByText('첫 거래 리뷰를 기다리고 있어요.')
    if (path === '/my') await screen.findByText('제이엠')
    if (path === '/my/profile') await screen.findByLabelText('닉네임')
    if (path === '/my/disputes') await screen.findByText('접수한 문제 신고가 없어요')
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  // 원본 각 화면의 `.backbar` / `.header` / `class="nav"` 유무 그대로.
  // `/sell`은 이 표에 없다 — 백바가 있는 화면이 아니라 시트이고, 제목·닫기는 시트가
  // 그린다. 계약은 `SellCreatePage.test.tsx`의 `판매 등록 시트`가 지킨다.
  it.each([
    ['/chat', false, true],
    ['/my', false, true],
    ['/my/wishlist', true, true],
    ['/chat/thread-1', true, false],
    ['/performances/jekyll', true, true],
    ['/tickets/jekyll', true, false],
    ['/checkout/jekyll', true, false],
    ['/reverse/new', true, false],
    ['/agents/agent-1/match', true, false],
    ['/my/support', true, false],
  ])('gives %s back=%s bottomNav=%s', async (path, back, nav) => {
    renderAt(path)
    if (path === '/chat') await screen.findByRole('link', { name: /티켓요정/ })
    if (path === '/chat/thread-1') await screen.findByRole('alert')
    if (path === '/my/reviews') await screen.findByText('첫 거래 리뷰를 기다리고 있어요.')
    if (path === '/my') await screen.findByText('제이엠')
    if (path === '/my/profile') await screen.findByLabelText('닉네임')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    const bar = within(screen.getByRole('banner', { name: '화면 헤더' }))
    expect(!!bar.queryByRole('button', { name: '뒤로' })).toBe(back)
    expect(!!screen.queryByRole('navigation', { name: '주요 화면' })).toBe(nav)
  })

  it('carries the original right-hand actions', () => {
    // `/sell`은 시트라 이 자리가 없다 — 머리에 있는 것은 제목과 닫기뿐이다.
    renderAt('/my/listings')
    expect(screen.getAllByRole('link', { name: '판매 등록' })[0]).toHaveAttribute('href', '/sell')
  })
})

describe('/search', () => {
  it('renders the dedicated search screen, not the market home', () => {
    renderAt('/search')
    expect(
      screen.getByRole('heading', { level: 1, name: '티켓 검색' }),
    ).toBeInTheDocument()
    // 장르와 결과는 검색 후에만 그린다. 검색 전에는 탐색 콘텐츠를 보여준다.
    expect(screen.getByRole('heading', { name: '많이 본 공연' })).toBeInTheDocument()
    // 섹션 이름이 `공연 임박 매물`에서 바뀌어 기존 단언은 늘 통과했다.
    expect(
      screen.queryByRole('heading', { name: '지금 거래 가능한 매물' }),
    ).not.toBeInTheDocument()
  })
})

describe('route chrome', () => {
  it('홈도 다른 화면과 같은 스크롤 껍데기를 쓴다', () => {
    const { container } = renderAt('/')
    const shell = container.querySelector('div.flex.flex-col')
    // `.toContain`은 부분 문자열도 잡아 'min-h-dvh'가 'h-dvh' 검사를 오탐시킨다 —
    // 클래스 토큰 단위로 쪼개 비교한다.
    const classes = shell?.className.split(' ') ?? []
    expect(classes).toContain('min-h-dvh')
    expect(classes).not.toContain('h-dvh')
    expect(classes).not.toContain('overflow-hidden')
  })

  it('keeps the global header and bottom nav on /', () => {
    renderAt('/')
    expect(screen.getByRole('banner', { name: '모바일 헤더' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
  })

  // 원본 search (4016)은 글로벌 헤더가 아니라 백바 + 하단 탭이다.
  it('gives /search a 티켓 검색 back bar and keeps the bottom nav', () => {
    renderAt('/search')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    const backBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(backBar).getByText('티켓 검색')).toBeInTheDocument()
    expect(within(backBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
  })

  it('gives /agents a 자동구매 등록 back bar and keeps the bottom nav', () => {
    renderAt('/agents')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    const titleBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(titleBar).getByText('자동구매')).toBeInTheDocument()
    expect(within(titleBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
  })

  it.each([
    ['/tickets/jekyll', '티켓 상세'],
  ])('shows a back bar and no bottom nav on %s', (path, title) => {
    renderAt(path)
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: '주요 화면' })).not.toBeInTheDocument()
    const backBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(backBar).getByText(title)).toBeInTheDocument()
    expect(within(backBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
  })

  it.each(['/tickets/jekyll', '/performances/jekyll'])(
    'provides ticket search from the detail header on %s',
    (path) => {
      renderAt(path)
      const backBar = within(screen.getByRole('banner', { name: '화면 헤더' }))
      expect(backBar.getByRole('link', { name: '티켓 검색' })).toHaveAttribute('href', '/search')
    },
  )

  it('shows both a back bar and the bottom nav on /trade/:orderId', () => {
    renderAt('/trade/order-1')
    expect(screen.queryByRole('banner', { name: '모바일 헤더' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주요 화면' })).toBeInTheDocument()
    const backBar = screen.getByRole('banner', { name: '화면 헤더' })
    expect(within(backBar).getByText('거래 진행')).toBeInTheDocument()
    expect(within(backBar).getByRole('button', { name: '뒤로' })).toBeInTheDocument()
    // 역할을 모르는 크롬이 판매자에게도 `판매자와 채팅`을 띄웠다. 채팅 진입은 본문이 맡는다.
    expect(within(backBar).queryByRole('link', { name: /채팅/ })).not.toBeInTheDocument()
  })
})

describe('bottom nav active tab', () => {
  function expectActiveTab(label: string) {
    // 시트가 열린 화면(`/sell`)에서는 뒤쪽 전체에 `aria-hidden`이 붙는다. 탭이 사라진 것이
    // 아니라 보조기술에서만 감춰진 것이므로 `hidden`으로 찾는다.
    const nav = screen.getByRole('navigation', { name: '주요 화면', hidden: true })
    const active = within(nav)
      .getAllByRole('link', { hidden: true })
      .filter((el) => el.getAttribute('aria-current') === 'page')
    expect(active).toHaveLength(1)
    expect(active[0]).toHaveAccessibleName(label)
  }

  // 원본 updateNavActive는 trade를 계정 화면 묶음(MY)으로 본다.
  it('lights MY on /trade/:orderId', () => {
    renderAt('/trade/order-1')
    expectActiveTab('마이페이지')
  })

  it.each([
    ['/', '홈'],
    ['/lastcall', '홈'],
    ['/agents', '자동구매'],
    ['/sell', '판매'],
    ['/chat', '채팅'],
    ['/my', '마이페이지'],
    ['/my/wishlist', '마이페이지'],
  ])('lights %s for %s', async (path, label) => {
    renderAt(path)
    if (path === '/chat') await screen.findByRole('link', { name: /티켓요정/ })
    if (path === '/sell') await screen.findByLabelText('공연 검색')
    if (path === '/my') await screen.findByText('제이엠')
    expectActiveTab(label)
  })
})

describe('자동구매 목록과 등록 진입', () => {
  it('자동구매 탭에서 목록과 등록 링크를 제공한다', () => {
    renderAt('/agents')
    expect(screen.getByRole('button', { name: '진행 중' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '이전 기록' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+ 자동구매' })).toHaveAttribute('href', '/agents/new')
  })

  it('/agents/new에서 등록 폼을 연다', () => {
    renderAt('/agents/new')
    expect(screen.getByRole('heading', { name: '자동구매 등록' })).toBeInTheDocument()
  })

  // 탭 자체가 등록이므로 FAB에 등록 버튼을 또 두지 않는다.
  it('자동구매 화면에 + 자동구매 FAB이 없다', () => {
    renderAt('/agents')
    expect(screen.queryByRole('link', { name: '자동구매 등록' })).not.toBeInTheDocument()
  })
})

it('기존 티켓 자동구매 링크의 조건을 등록 화면까지 유지한다', () => {
  renderAt('/agents?listing=42')
  expect(screen.getByRole('heading', { name: '자동구매 등록' })).toBeInTheDocument()
})
