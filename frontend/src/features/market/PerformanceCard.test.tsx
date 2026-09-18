import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import PerformanceCard from './PerformanceCard'

it('공연장은 별도 줄에 남기고 제목 끝의 중복만 숨긴다', () => {
  const item = Object.freeze({
    id: 1, title: '한뼘사이 [라온아트홀]', venueName: '라온아트홀',
    genre: null, posterUrl: null, periodLabel: '3. 19. ~ 9. 30.',
    availableListingCount: 1, lowestNormalPrice: 20000, dutchListingCount: 0,
  })
  render(<MemoryRouter><PerformanceCard item={item} to="/performances/1" /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: '한뼘사이' })).toBeInTheDocument()
  expect(screen.getByText('라온아트홀 · 3. 19. ~ 9. 30.')).toBeInTheDocument()
  expect(item.title).toBe('한뼘사이 [라온아트홀]')
})
