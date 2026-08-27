import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from './App'
import { StoreProvider } from './data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('routes', () => {
  it.each([
    ['/', '마켓'],
    ['/tickets/jekyll', '티켓 상세'],
    ['/agents', '티켓 맞춤 예약구매'],
    ['/agents/new', '예약구매 조건 설정'],
    ['/trade/order-1', '거래 진행'],
  ])('renders %s with heading %s', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('redirects an unknown path to the market home', () => {
    renderAt('/nope/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('renders the global navigation', () => {
    renderAt('/')
    expect(screen.getAllByRole('link', { name: '예약구매' }).length).toBeGreaterThan(0)
  })
})
