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

describe('MockPerformanceDetailPage', () => {
  it('opens the listings that belong to the performance', () => {
    renderAt('/performances/jekyll')
    expect(screen.getByRole('heading', { level: 2, name: '뮤지컬 지킬앤하이드' })).toBeInTheDocument()
    const listings = screen.getByRole('region', { name: '이 공연의 매물' })
    expect(within(listings).getByRole('link', { name: /뮤지컬 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/tickets/jekyll',
    )
    // 매물 단위 값(정가·할인율)은 공연 카드가 아니라 여기 매물 카드가 갖는다.
    expect(within(listings).getByText(/정가 160,000원/)).toBeInTheDocument()
  })

  it('redirects an unknown performance to the market', () => {
    renderAt('/performances/does-not-exist')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })
})
