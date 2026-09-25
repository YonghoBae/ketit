import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import HomeShelf from './HomeShelf'

describe('HomeShelf', () => {
  it('제목과 전체보기 링크를 그리고 카드를 트랙에 담는다', () => {
    render(
      <MemoryRouter>
        <HomeShelf title="인기 순위" to="/ranking" label="조회수 순 공연 목록">
          <li>카드</li>
        </HomeShelf>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: '인기 순위' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /전체보기/ })).toHaveAttribute('href', '/ranking')
    expect(screen.getByLabelText('조회수 순 공연 목록')).toBeInTheDocument()
  })

  it('to가 없으면 전체보기를 그리지 않는다', () => {
    render(<MemoryRouter><HomeShelf title="신규 티켓" label="목록"><li>카드</li></HomeShelf></MemoryRouter>)
    expect(screen.queryByRole('link', { name: /전체보기/ })).not.toBeInTheDocument()
  })

  it('전체보기는 글자가 작아도 44px 높이로 누를 수 있다', () => {
    render(<MemoryRouter><HomeShelf title="인기 순위" to="/ranking" label="목록"><li>카드</li></HomeShelf></MemoryRouter>)
    expect(screen.getByRole('link', { name: /전체보기/ })).toHaveClass('inline-flex', 'min-h-11')
  })
})
