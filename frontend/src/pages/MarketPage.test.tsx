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

const cardCount = () => screen.getAllByRole('link', { name: /뮤지컬|DAY6|IU/ }).length

describe('MarketPage', () => {
  it('lists every ticket with price, list price and discount', () => {
    renderAt('/')
    expect(screen.getAllByRole('link', { name: /뮤지컬|DAY6|IU/ })).toHaveLength(5)
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(screen.getByText(/정가 160,000원/)).toBeInTheDocument()
    // 할인율은 정가·판매가에서 계산한다 (148,000 / 160,000 = 7.5%).
    expect(screen.getByText(/-7\.5%/)).toBeInTheDocument()
  })

  it('marks the urgent listing', () => {
    renderAt('/')
    // 마감임박 appears twice: the strip heading and the badge on the urgent card.
    expect(screen.getAllByText('마감임박')).toHaveLength(2)
  })

  it('renders the 마감임박 strip values', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: '마감임박' })).toBeInTheDocument()
    expect(screen.getByText('가격이 곧 움직여요')).toBeInTheDocument()
    expect(screen.getByText('8/25 12:00')).toBeInTheDocument()
    expect(screen.getByText('00:42:16')).toBeInTheDocument()
  })

  it('heads the listing section and shows the trust banner copy', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: '공연 임박 매물' })).toBeInTheDocument()
    expect(
      screen.getByText(
        '구입가격 증빙을 확인한 매물만 등록돼요. 결제 총액이 정가를 넘지 않아요.',
      ),
    ).toBeInTheDocument()
  })

  it('marks the dutch auction listing', () => {
    renderAt('/')
    expect(screen.getByText('실시간 인하 중')).toBeInTheDocument()
  })

  it('filters by the q search param', () => {
    renderAt('/?q=데스노트')
    expect(screen.getByText('뮤지컬 데스노트')).toBeInTheDocument()
    expect(screen.queryByText('DAY6 2026 WORLD TOUR')).not.toBeInTheDocument()
  })

  it('filters as the user types in the search box', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.type(screen.getByRole('searchbox', { name: '공연 검색' }), 'IU')
    expect(screen.getByText('IU THE GOLDEN HOUR')).toBeInTheDocument()
    expect(screen.queryByText('뮤지컬 지킬앤하이드')).not.toBeInTheDocument()
  })

  it('shows an empty state when nothing matches', () => {
    renderAt('/?q=없는공연')
    expect(screen.getByText('조건에 맞는 매물이 없어요.')).toBeInTheDocument()
  })

  it('filters the grid and the URL when a category chip is picked', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.click(screen.getByRole('button', { name: '콘서트' }))
    expect(cardCount()).toBe(2)
    expect(screen.getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
    expect(screen.queryByText('뮤지컬 지킬앤하이드')).not.toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent(
      `/?category=${encodeURIComponent('콘서트')}`,
    )
    expect(screen.getByRole('button', { name: '콘서트' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('filters by the category search param on load', () => {
    renderAt('/?category=콘서트')
    expect(cardCount()).toBe(2)
    expect(screen.getByText('IU THE GOLDEN HOUR')).toBeInTheDocument()
    expect(screen.queryByText('뮤지컬 데스노트')).not.toBeInTheDocument()
  })

  it('intersects a category with a query', () => {
    renderAt('/?q=지킬&category=뮤지컬')
    expect(cardCount()).toBe(1)
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
  })

  it('keeps the query when a category chip is picked', async () => {
    const user = userEvent.setup()
    renderAt('/?q=뮤지컬')
    await user.click(screen.getByRole('button', { name: '뮤지컬' }))
    expect(screen.getByTestId('url')).toHaveTextContent('q=%EB%AE%A4%EC%A7%80%EC%BB%AC')
    expect(cardCount()).toBe(3)
  })

  it('restores every ticket when 전체 is picked', async () => {
    const user = userEvent.setup()
    renderAt('/?category=콘서트')
    await user.click(screen.getByRole('button', { name: '전체' }))
    expect(cardCount()).toBe(5)
    expect(screen.getByTestId('url')).toHaveTextContent('/')
    expect(screen.getByTestId('url')).not.toHaveTextContent('category')
  })

  it('links a card to its detail route', () => {
    renderAt('/')
    expect(screen.getByRole('link', { name: /뮤지컬 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/tickets/jekyll',
    )
  })

  it('focuses the search field after navigating to /search via the 검색 tab', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const field = screen.getByRole('searchbox', { name: '공연 검색' })
    expect(field).not.toHaveFocus()
    // The 검색 tab keeps MarketPage mounted, so autoFocus would never re-fire.
    await user.click(screen.getAllByRole('link', { name: '검색' }).at(-1)!)
    expect(screen.getByTestId('url')).toHaveTextContent('/search')
    expect(field).toHaveFocus()
  })

  it('leaves the search field unfocused on the market home', () => {
    renderAt('/')
    expect(screen.getByRole('searchbox', { name: '공연 검색' })).not.toHaveFocus()
  })
})

describe('MarketPage on /search', () => {
  it('drops the promo blocks the market home keeps', () => {
    renderAt('/search')
    expect(screen.queryByRole('heading', { name: '마감임박' })).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        '구입가격 증빙을 확인한 매물만 등록돼요. 결제 총액이 정가를 넘지 않아요.',
      ),
    ).not.toBeInTheDocument()
  })

  it('heads the list with a result count instead of 공연 임박 매물', () => {
    renderAt('/search')
    expect(
      screen.queryByRole('heading', { name: '공연 임박 매물' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '검색 결과 5건' })).toBeInTheDocument()
  })

  it('counts the tickets left by the q and category filters', () => {
    renderAt('/search?q=뮤지컬')
    expect(screen.getByRole('heading', { name: '검색 결과 3건' })).toBeInTheDocument()
  })

  it('counts the intersection of a query and a category', () => {
    renderAt('/search?q=지킬&category=뮤지컬')
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
  })

  it('counts by category alone', () => {
    renderAt('/search?category=콘서트')
    expect(screen.getByRole('heading', { name: '검색 결과 2건' })).toBeInTheDocument()
  })

  it('names the query in the empty state', () => {
    renderAt('/search?q=없는공연')
    expect(screen.getByText("'없는공연' 검색 결과가 없어요.")).toBeInTheDocument()
  })

  it('falls back to the generic empty copy with no query', () => {
    renderAt('/search?category=콘서트&q=없는공연')
    expect(screen.getByText("'없는공연' 검색 결과가 없어요.")).toBeInTheDocument()
  })

  it('titles the page 검색', () => {
    renderAt('/search')
    expect(screen.getByRole('heading', { level: 1, name: '검색' })).toBeInTheDocument()
  })
})
