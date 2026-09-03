import { render, screen, within } from '@testing-library/react'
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

const listings = () => screen.getByRole('region', { name: '지금 거래 가능한 매물' })
const cardCount = () => within(listings()).getAllByRole('link', { name: /뮤지컬|DAY6|IU/ }).length

describe('MarketPage', () => {
  it('shows the realtime popular chart and filters it by genre', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const chart = screen.getByRole('region', { name: '실시간 인기차트' })
    expect(chart).toHaveTextContent('뮤지컬 지킬앤하이드')
    expect(chart).toHaveTextContent('DAY6 2026 WORLD TOUR')
    expect(chart).toHaveTextContent('2계단 상승')

    await user.click(within(chart).getByRole('button', { name: '인기차트 콘서트' }))
    expect(chart).toHaveTextContent('DAY6 2026 WORLD TOUR')
    expect(chart).toHaveTextContent('IU THE GOLDEN HOUR')
    expect(chart).not.toHaveTextContent('뮤지컬 지킬앤하이드')
  })

  it('lists every ticket with price, list price and discount', () => {
    renderAt('/')
    expect(within(listings()).getAllByRole('link', { name: /뮤지컬|DAY6|IU/ })).toHaveLength(5)
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(screen.getByText(/정가 160,000원/)).toBeInTheDocument()
    // 할인율은 정가·판매가에서 계산한다 (148,000 / 160,000 = 7.5%).
    expect(screen.getByText(/-7\.5%/)).toBeInTheDocument()
  })

  it('carries the 마감·인하 시각 on the card badge, not a separate strip', () => {
    renderAt('/')
    // 별도 `마감임박` 섹션은 아래 목록과 이름이 겹쳐 없앴다.
    expect(screen.queryByRole('heading', { name: '마감임박' })).not.toBeInTheDocument()
    expect(screen.getByText('마감 8/25 12:00')).toBeInTheDocument()
    expect(screen.getByText('인하까지 00:42:16')).toBeInTheDocument()
    // 값이 배지를 대신하므로 뭉뚱그린 문구는 더 이상 그리지 않는다.
    expect(screen.queryByText('마감임박')).not.toBeInTheDocument()
    expect(screen.queryByText('실시간 인하 중')).not.toBeInTheDocument()
  })

  it('sorts the 마감·인하 listings to the top of the single section', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: '지금 거래 가능한 매물' })).toBeInTheDocument()
    const titles = screen
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent)
    expect(titles.slice(0, 2)).toEqual(['뮤지컬 지킬앤하이드', '뮤지컬 웃는 남자'])
  })

  it('states the 정가 상한 promise in one line', () => {
    renderAt('/')
    expect(screen.getByText('모든 매물이 정가 이하 · 중개 수수료 0원')).toBeInTheDocument()
    // LIST-PRICE-004는 사전 검증 장치를 만들지 않는다고 못박는다. 증빙 확인은
    // 하지 않는 일이라 배너가 약속하면 안 된다.
    expect(screen.queryByText(/증빙 확인/)).not.toBeInTheDocument()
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
    expect(screen.getByText('조건에 맞는 매물이 없어요')).toBeInTheDocument()
    // 막다른 길이 아니어야 한다 — 조건을 걸어두는 쪽으로 내보낸다.
    expect(screen.getByRole('link', { name: '예약구매 걸기' })).toHaveAttribute(
      'href',
      '/agents/new',
    )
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
    expect(within(listings()).getByRole('link', { name: /뮤지컬 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/tickets/jekyll',
    )
  })
})
