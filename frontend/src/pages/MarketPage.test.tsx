import { render, screen } from '@testing-library/react'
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

describe('MarketPage', () => {
  it('lists every ticket with price, list price and discount', () => {
    renderAt('/')
    expect(screen.getAllByRole('link', { name: /뮤지컬|DAY6|IU/ })).toHaveLength(5)
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(screen.getByText(/정가 160,000원/)).toBeInTheDocument()
    expect(screen.getAllByText(/-8%/).length).toBe(2)
  })

  it('marks the urgent listing', () => {
    renderAt('/')
    expect(screen.getByText('마감임박')).toBeInTheDocument()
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

  it('links a card to its detail route', () => {
    renderAt('/')
    expect(screen.getByRole('link', { name: /뮤지컬 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/tickets/jekyll',
    )
  })
})
