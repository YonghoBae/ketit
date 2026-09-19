import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function ShowUrl() {
  const { pathname, search } = useLocation()
  return <p data-testid="url">{pathname + search}</p>
}

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <ShowUrl />
      </MemoryRouter>
    </StoreProvider>,
  )
}

const cards = () => screen.getAllByRole('link', { name: /뮤지컬 지킬앤하이드/ })

/** SRCH-BOT-009: 칩과 결과는 챗봇 응답이라 검색어 없이는 그리지 않는다.
 *  결과를 보는 테스트는 검색어를 들고 진입한다. */
const HOT = '/search?q=지킬앤하이드'

/** 회차 칩(8/25)이 기본 ON이라 8/24 회차 매물은 처음엔 걸러져 있다. */
const showEverySession = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: '8/25(월) 19:30 (4)' }))

describe('SearchPage', () => {
  it('renders the dedicated search screen with the 8/25 회차 result', () => {
    renderAt(HOT)
    expect(
      screen.getByRole('heading', { level: 1, name: '티켓 검색' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
    expect(screen.getByText('홍광호 · 선민 · 윤공주')).toBeInTheDocument()
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(cards()).toHaveLength(1)
  })

  it('filters on the 회차 chip — turning it off reveals the 8/24 회차 매물', async () => {
    const user = userEvent.setup()
    renderAt(HOT)
    expect(screen.queryByText('신성록 · 아이비')).not.toBeInTheDocument()
    await showEverySession(user)
    expect(screen.getByRole('heading', { name: '검색 결과 2건' })).toBeInTheDocument()
    expect(screen.getByText('신성록 · 아이비')).toBeInTheDocument()
    expect(screen.getByText('현재 152,000원')).toBeInTheDocument()
    expect(cards()).toHaveLength(2)
  })

  it('shows the five AI filter chips with the original on/off state', () => {
    renderAt(HOT)
    const group = screen.getByRole('group', { name: 'AI 변환 필터' })
    const chips = ['낮은가격순 정렬', '8/25(월) 19:30 (4)', '지정석 R석 (3)', '2매 연석 보증 (2)']
    for (const label of chips) {
      expect(screen.getByRole('button', { name: label })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    }
    expect(screen.getByRole('button', { name: '모바일 공식양도 (5)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(group).toBeInTheDocument()
    expect(screen.getByText('✓ 낮은가격순 (정가 대비 할인순)')).toBeInTheDocument()
  })

  it('applies a chip that has data behind it', async () => {
    const user = userEvent.setup()
    renderAt(HOT)
    await showEverySession(user)
    await user.click(screen.getByRole('button', { name: '모바일 공식양도 (5)' }))
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
    expect(screen.getByText('모바일 · 가격제안 가능')).toBeInTheDocument()
    expect(screen.queryByText('신성록 · 아이비')).not.toBeInTheDocument()
  })

  it('drops the sort note when the 낮은가격순 chip is turned off', async () => {
    const user = userEvent.setup()
    renderAt(HOT)
    await user.click(screen.getByRole('button', { name: '낮은가격순 정렬' }))
    expect(screen.queryByText('✓ 낮은가격순 (정가 대비 할인순)')).not.toBeInTheDocument()
  })

  it('filters by the q param and writes a submitted query back to the URL', async () => {
    const user = userEvent.setup()
    renderAt('/search?q=홍광호')
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox', { name: '공연 검색' }))
    await user.type(screen.getByRole('searchbox', { name: '공연 검색' }), '신성록')
    await user.click(screen.getByRole('button', { name: '검색 실행' }))
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(
      `/search?q=${encodeURIComponent('신성록')}`,
    ))
    // 신성록 매물은 8/24 회차라 켜져 있는 회차 칩이 걸러낸다.
    expect(screen.getByRole('heading', { name: '검색 결과 0건' })).toBeInTheDocument()
  })

  it('does not write an unfinished Korean composition to the URL', () => {
    renderAt('/search')
    const input = screen.getByRole('searchbox', { name: '공연 검색' })
    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: 'ㅂ' } })
    fireEvent.change(input, { target: { value: '빅뱅 콘' } })
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(screen.getByTestId('url')).toHaveTextContent('/search')
    expect(screen.getByTestId('url')).not.toHaveTextContent('q=')

    fireEvent.compositionEnd(input, { data: '빅뱅 콘서트', target: { value: '빅뱅 콘서트' } })
    expect(screen.getByTestId('url')).toHaveTextContent('/search')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getByTestId('url')).toHaveTextContent(
      `/search?${new URLSearchParams({ q: '빅뱅 콘서트' })}`,
    )
  })

  it('restores the draft from browser back and forward query changes', async () => {
    function HistoryControls() {
      const navigate = useNavigate()
      return <><button onClick={() => navigate(-1)}>이전 검색</button><button onClick={() => navigate(1)}>다음 검색</button></>
    }
    const user = userEvent.setup()
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/search?q=데이식스', '/search?q=웃는+남자']} initialIndex={1}>
          <App />
          <HistoryControls />
        </MemoryRouter>
      </StoreProvider>,
    )
    expect(screen.getByRole('searchbox', { name: '공연 검색' })).toHaveValue('웃는 남자')
    await user.click(screen.getByRole('button', { name: '이전 검색' }))
    expect(screen.getByRole('searchbox', { name: '공연 검색' })).toHaveValue('데이식스')
    await user.click(screen.getByRole('button', { name: '다음 검색' }))
    expect(screen.getByRole('searchbox', { name: '공연 검색' })).toHaveValue('웃는 남자')
  })

  it('filters by category the way the market home does', async () => {
    const user = userEvent.setup()
    renderAt(HOT)
    await user.click(screen.getByRole('button', { name: '콘서트' }))
    expect(screen.getByRole('heading', { name: '검색 결과 0건' })).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('category')
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
  })

  it('names the query in the empty state', () => {
    renderAt('/search?q=없는공연')
    expect(screen.getByText("'없는공연' 검색 결과가 없어요")).toBeInTheDocument()
  })

  it('draws neither chips nor results before a query, then both after one', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    // SRCH-BOT-009 — 칩과 결과는 챗봇 응답이다. 응답 전에 응답 상태를 그리지 않는다.
    expect(screen.getByRole('heading', { name: '많이 본 공연' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /검색 결과/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '지정석 R석 (3)' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /지킬앤하이드/ }))

    expect(screen.getByTestId('url')).toHaveTextContent('q=')
    expect(screen.getByRole('button', { name: '지정석 R석 (3)' })).toBeInTheDocument()
    // 앱 자신의 추천 검색어가 0건을 내면 안 된다 — 문장 전체 부분일치로는
    // 어떤 필드에도 걸리지 않아 실제로 0건이었다.
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
  })

  it('shows discovery content without category chips or result cards before a search', () => {
    renderAt('/search')
    expect(screen.getByRole('heading', { name: '많이 본 공연' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '빠르게 둘러보기' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '카테고리' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /검색 결과/ })).not.toBeInTheDocument()
  })

  it('offers the 자동구매 shortcut from the original screen', () => {
    renderAt(HOT)
    expect(screen.getByText('원하는 조건의 매물이 없으신가요?')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: '현재 조건으로 자동구매 걸기' }),
    ).toHaveAttribute('href', '/agents/new')
  })

  it('links a plain result card to its performance detail', () => {
    renderAt(HOT)
    expect(cards()[0]).toHaveAttribute('href', '/tickets/jekyll')
  })

  it('links the dutch result card to its reverse listing', async () => {
    const user = userEvent.setup()
    renderAt(HOT)
    await showEverySession(user)
    const dutch = cards().find((c) => c.textContent?.includes('신성록'))!
    expect(dutch).toHaveAttribute('href', '/reverse/listings/rv-jekyll')
  })
})
