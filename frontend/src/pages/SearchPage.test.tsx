import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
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

/** 회차 칩(8/25)이 기본 ON이라 8/24 회차 매물은 처음엔 걸러져 있다. */
const showEverySession = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: '8/25(월) 19:30 (4)' }))

describe('SearchPage', () => {
  it('renders the dedicated search screen with the 8/25 회차 result', () => {
    renderAt('/search')
    expect(
      screen.getByRole('heading', { level: 1, name: '검색 · AI 필터' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
    expect(screen.getByText('홍광호 · 선민 · 윤공주')).toBeInTheDocument()
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(cards()).toHaveLength(1)
  })

  it('filters on the 회차 chip — turning it off reveals the 8/24 회차 매물', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    expect(screen.queryByText('신성록 · 아이비')).not.toBeInTheDocument()
    await showEverySession(user)
    expect(screen.getByRole('heading', { name: '검색 결과 2건' })).toBeInTheDocument()
    expect(screen.getByText('신성록 · 아이비')).toBeInTheDocument()
    expect(screen.getByText('현재 152,000원')).toBeInTheDocument()
    expect(cards()).toHaveLength(2)
  })

  it('shows the five AI filter chips with the original on/off state', () => {
    renderAt('/search')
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
    renderAt('/search')
    await showEverySession(user)
    await user.click(screen.getByRole('button', { name: '모바일 공식양도 (5)' }))
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
    expect(screen.getByText('모바일 · 가격제안 가능')).toBeInTheDocument()
    expect(screen.queryByText('신성록 · 아이비')).not.toBeInTheDocument()
  })

  it('drops the sort note when the 낮은가격순 chip is turned off', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    await user.click(screen.getByRole('button', { name: '낮은가격순 정렬' }))
    expect(screen.queryByText('✓ 낮은가격순 (정가 대비 할인순)')).not.toBeInTheDocument()
  })

  it('filters by the q param and writes typed queries back to the URL', async () => {
    const user = userEvent.setup()
    renderAt('/search?q=홍광호')
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox', { name: '공연 검색' }))
    await user.type(screen.getByRole('searchbox', { name: '공연 검색' }), '신성록')
    expect(screen.getByTestId('url')).toHaveTextContent(
      `/search?q=${encodeURIComponent('신성록')}`,
    )
    // 신성록 매물은 8/24 회차라 켜져 있는 회차 칩이 걸러낸다.
    expect(screen.getByRole('heading', { name: '검색 결과 0건' })).toBeInTheDocument()
  })

  it('filters by category the way the market home does', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    await user.click(screen.getByRole('button', { name: '콘서트' }))
    expect(screen.getByRole('heading', { name: '검색 결과 0건' })).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('category')
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
  })

  it('names the query in the empty state', () => {
    renderAt('/search?q=없는공연')
    expect(screen.getByText("'없는공연' 검색 결과가 없어요.")).toBeInTheDocument()
  })

  it('offers the original suggested query and applies it to the URL', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    await user.click(
      screen.getByRole('button', { name: '추천 검색어 · 뮤지컬 지킬앤하이드 R석 2연석' }),
    )
    expect(screen.getByTestId('url')).toHaveTextContent('q=')
  })

  it('offers the 예약구매 shortcut from the original screen', () => {
    renderAt('/search')
    expect(screen.getByText('원하는 조건의 매물이 없으신가요?')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: '현재 조건으로 예약구매 걸기' }),
    ).toHaveAttribute('href', '/agents/new')
  })

  it('links a plain result card to its performance detail', () => {
    renderAt('/search')
    expect(cards()[0]).toHaveAttribute('href', '/tickets/jekyll')
  })

  it('links the dutch result card to its reverse listing', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    await showEverySession(user)
    const dutch = cards().find((c) => c.textContent?.includes('신성록'))!
    expect(dutch).toHaveAttribute('href', '/reverse/listings/rv-jekyll')
  })
})
