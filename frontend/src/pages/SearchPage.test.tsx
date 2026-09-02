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

/** 조건 칩은 기본 OFF다 — 8/25 회차만 보려면 직접 켠다. */
const onlyThatSession = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: '8/25(월) 19:30 (4)' }))

describe('SearchPage', () => {
  it('opens on the full result set — no filter chip hides a listing on load', () => {
    renderAt('/search')
    expect(
      screen.getByRole('heading', { level: 1, name: '검색 · AI 필터' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '검색 결과 2건' })).toBeInTheDocument()
    expect(screen.getByText('홍광호 · 선민 · 윤공주')).toBeInTheDocument()
    expect(screen.getByText('신성록 · 아이비')).toBeInTheDocument()
    expect(screen.getByText('148,000원')).toBeInTheDocument()
    expect(cards()).toHaveLength(2)
  })

  it('filters on the 회차 chip — turning it on hides the other 회차 매물', async () => {
    const user = userEvent.setup()
    renderAt('/search')
    expect(screen.getByText('신성록 · 아이비')).toBeInTheDocument()
    await onlyThatSession(user)
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
    expect(screen.queryByText('신성록 · 아이비')).not.toBeInTheDocument()
    expect(cards()).toHaveLength(1)
  })

  it('shows the five AI filter chips with only the sort chip on', () => {
    renderAt('/search')
    const group = screen.getByRole('group', { name: 'AI 변환 필터' })
    expect(screen.getByRole('button', { name: '낮은가격순 정렬' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const off = ['8/25(월) 19:30 (4)', '지정석 R석 (3)', '2매 연석 보증 (2)', '모바일 공식양도 (5)']
    for (const label of off) {
      expect(screen.getByRole('button', { name: label })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    }
    expect(group).toBeInTheDocument()
    expect(screen.getByText('✓ 낮은가격순 (정가 대비 할인순)')).toBeInTheDocument()
  })

  it('applies a chip that has data behind it', async () => {
    const user = userEvent.setup()
    renderAt('/search')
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
    expect(screen.getByRole('heading', { name: '검색 결과 1건' })).toBeInTheDocument()
  })

  it('names the query in the empty state', () => {
    renderAt('/search?q=없는공연')
    expect(screen.getByText("'없는공연' 검색 결과가 없어요.")).toBeInTheDocument()
  })

  // 원본 search(4016)에는 카테고리 세그먼트도 추천 검색어 pill도 없다. 둘 다
  // 우리가 발명한 것이라 지웠고, 그것을 단언하던 테스트도 함께 지웠다.
  it('carries neither the invented category segment nor the 추천 검색어 pill', () => {
    renderAt('/search')
    for (const name of ['콘서트', '뮤지컬', /추천 검색어/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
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

  it('links the dutch result card to its reverse listing', () => {
    renderAt('/search')
    const dutch = cards().find((c) => c.textContent?.includes('신성록'))!
    expect(dutch).toHaveAttribute('href', '/reverse/listings/rv-jekyll')
  })
})
