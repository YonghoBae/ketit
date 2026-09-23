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
    ['/agents', '자동구매 등록'],
    ['/agents/new', '자동구매 등록'],
    ['/trade/order-1', '거래 진행'],
  ])('renders %s with heading %s', async (path, heading) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  it('shows a not-found screen for an unknown path instead of silently redirecting', async () => {
    renderAt('/nope/nope')
    expect(await screen.findByRole('heading', { level: 1, name: '페이지를 찾을 수 없어요' })).toBeInTheDocument()
    expect(screen.getByText(/\/nope\/nope/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '마켓 홈으로' })).toHaveAttribute('href', '/')
  })

  it('renders the global navigation', async () => {
    renderAt('/')
    expect((await screen.findAllByRole('link', { name: '자동구매' })).length).toBeGreaterThan(0)
  })

  it('blocks a non-admin before mounting the performance sync screen', async () => {
    renderAt('/admin/performance-sync-runs')
    expect(await screen.findByRole('alert')).toHaveTextContent('이 작업을 수행할 권한이 없습니다.')
    expect(screen.queryByRole('heading', { name: '공연 적재 이력' })).not.toBeInTheDocument()
  })
})
