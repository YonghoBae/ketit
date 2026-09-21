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
    render(<MemoryRouter><HomeShelf title="방금 올라온 매물" label="목록"><li>카드</li></HomeShelf></MemoryRouter>)
    expect(screen.queryByRole('link', { name: /전체보기/ })).not.toBeInTheDocument()
  })
})
