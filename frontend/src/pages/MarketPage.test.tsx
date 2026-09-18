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

// 목록의 단위는 매물이 아니라 공연이다(PERF-BROWSE-001).
const listings = () => screen.getByRole('region', { name: '지금 거래 가능한 공연' })
const cardCount = () => within(listings()).getAllByRole('link', { name: /뮤지컬|DAY6|IU/ }).length

describe('MarketPage', () => {
  it('shows up to five imminent performances in a swipeable hero', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const hero = screen.getByRole('region', { name: '마감 임박 공연' })
    expect(within(hero).getAllByRole('link')).toHaveLength(5)
    expect(hero).toHaveTextContent('뮤지컬 지킬앤하이드')
    expect(hero).toHaveTextContent('공연 일시가 가까운 순서예요.')
    expect(within(hero).getByRole('link', { name: '1번째 뮤지컬 지킬앤하이드 상세 보기' })).toHaveAttribute('href', '/performances/jekyll')
    expect(within(hero).getByLabelText('5개 중 1번째 공연')).toBeInTheDocument()
    await user.click(within(hero).getByRole('button', { name: '2번째 라스트콜 공연 보기' }))
    expect(within(hero).getByRole('button', { name: '2번째 라스트콜 공연 보기' })).toHaveAttribute('aria-current', 'true')
  })

  it('lists one card per performance with its listing count and lowest normal price', () => {
    renderAt('/')
    expect(within(listings()).getAllByRole('link', { name: /뮤지컬|DAY6|IU/ })).toHaveLength(5)
    // 카드가 말하는 값은 매물 하나의 가격이 아니라 그 공연의 최저가다.
    expect(within(listings()).getByText('148,000원')).toBeInTheDocument()
    expect(within(listings()).getAllByText('부터').length).toBeGreaterThan(0)
    expect(within(listings()).getAllByText(/매물 \d+건/).length).toBe(5)
    // 정가·할인율은 매물 단위 값이라 공연 카드에는 없다. 공연 상세의 매물 카드가 갖는다.
    expect(within(listings()).queryByText(/정가 160,000원/)).not.toBeInTheDocument()
  })

  it('shows the dutch count as a badge instead of a shifting price', () => {
    renderAt('/')
    // 더치 현재가는 조회 시각의 함수라(SRCH-FLT-003) 목록에 금액으로 싣지 않는다. 건수만 싣는다.
    expect(within(listings()).getByText(/자동인하 1건/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '마감임박' })).not.toBeInTheDocument()
    expect(within(listings()).queryByText('자동인하 중')).not.toBeInTheDocument()
  })

  it('names the section by its unit and keeps every performance in it', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: '지금 거래 가능한 공연' })).toBeInTheDocument()
    for (const title of ['뮤지컬 지킬앤하이드', '뮤지컬 웃는 남자', '뮤지컬 데스노트']) {
      expect(within(listings()).getByText(title)).toBeInTheDocument()
    }
  })

  it('states the 정가 상한 promise in one line', () => {
    renderAt('/')
    expect(screen.getByText('모든 매물이 정가 이하 · 중개 수수료 0원')).toBeInTheDocument()
    // LIST-PRICE-004는 사전 검증 장치를 만들지 않는다고 못박는다. 증빙 확인은
    // 하지 않는 일이라 배너가 약속하면 안 된다.
    expect(screen.queryByText(/증빙 확인/)).not.toBeInTheDocument()
  })

  it('integrates an ordered lastcall preview below the popular chart', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const lastcall = screen.getByRole('region', { name: '라스트콜' })
    expect(within(lastcall).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(2)
    expect(within(lastcall).getByRole('heading', { name: '09. 02. (수)' })).toBeInTheDocument()
    expect(within(lastcall).getByRole('button', { name: '3개 더 보기' })).toBeInTheDocument()
    await user.click(within(lastcall).getByRole('button', { name: '3개 더 보기' }))
    expect(within(lastcall).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(5)
  })

  it('keeps ticket search in the global header and removes the market search field', async () => {
    renderAt('/')
    expect(within(screen.getByRole('main')).queryByRole('searchbox')).not.toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: '검색' })) {
      expect(link).toHaveAttribute('href', '/search')
    }
    await screen.findByRole('region', { name: '가격이 내려가는 티켓' })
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

  it('restores every ticket when 전체 is picked', async () => {
    const user = userEvent.setup()
    renderAt('/?category=콘서트')
    await user.click(screen.getByRole('button', { name: '전체' }))
    expect(cardCount()).toBe(5)
    expect(screen.getByTestId('url')).toHaveTextContent('/')
    expect(screen.getByTestId('url')).not.toHaveTextContent('category')
  })

  it('links a card to the performance, not to one listing', () => {
    renderAt('/')
    expect(within(listings()).getByRole('link', { name: /뮤지컬 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/performances/jekyll',
    )
  })
})
