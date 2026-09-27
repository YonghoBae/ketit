import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import PerformanceCard from './PerformanceCard'

it('공연장을 표시하는 줄이 없어, 제목의 [지역] 접미사를 지우지 않는다', () => {
  // performanceTitle()을 쓰면 '택시안에서 [부산]'에서 '[부산]'이 조용히 사라진다 — 카드에
  // 공연장 줄이 없으니 그 접미사가 유일한 지역 단서다. 원문 제목이 그대로 나와야 한다.
  const item = Object.freeze({
    id: 1, title: '택시안에서 [부산]', venueName: '부산문화회관',
    genre: null, posterUrl: null, periodLabel: '3. 19. ~ 9. 30.',
    availableListingCount: 1, lowestUnitPrice: 20000, dutchListingCount: 0,
  })
  render(<MemoryRouter><PerformanceCard item={item} to="/performances/1" /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: '택시안에서 [부산]' })).toBeInTheDocument()
  expect(screen.queryByText('부산문화회관')).not.toBeInTheDocument()
})

it('가격이 카드에서 가장 큰 글자다', () => {
  // Tailwind는 빌드 타임에 CSS를 만들어서 jsdom의 getComputedStyle로는 실제 픽셀 크기를
  // 잴 수 없다. 대신 소스가 매기는 글자 크기 클래스를 직접 비교한다 — 19px/13px 대소가
  // 뒤집히면 이 비교가 그대로 깨진다.
  const item = Object.freeze({
    id: 1, title: '한뼘사이', venueName: '라온아트홀',
    genre: null, posterUrl: null, periodLabel: '3. 19. ~ 9. 30.',
    availableListingCount: 1, lowestUnitPrice: 20000, dutchListingCount: 0,
  })
  render(<MemoryRouter><PerformanceCard item={item} to="/performances/1" /></MemoryRouter>)
  const title = screen.getByRole('heading', { name: '한뼘사이' })
  const price = screen.getByText('20,000').closest('p')
  expect(price).not.toBeNull()
  const sizeOf = (el: Element) => {
    const match = /text-\[([\d.]+)px\]/.exec(el.className)
    return match ? parseFloat(match[1]) : NaN
  }
  expect(sizeOf(price as Element)).toBeGreaterThan(sizeOf(title))
})

it('NORMAL 매물이 없으면 0을 찍지 않고 상태 문구를 보여준다', () => {
  const item = Object.freeze({
    id: 1, title: '한뼘사이', venueName: '라온아트홀',
    genre: null, posterUrl: null, periodLabel: null,
    availableListingCount: 0, lowestUnitPrice: null, dutchListingCount: 0,
  })
  render(<MemoryRouter><PerformanceCard item={item} to="/performances/1" /></MemoryRouter>)
  expect(screen.getByText('판매 중인 매물 없음')).toBeInTheDocument()
  expect(screen.queryByText('0')).not.toBeInTheDocument()
})

it('자동인하 매물이 있으면 매물 건수 뒤에 자동인하 건수를 붙인다', () => {
  const item = Object.freeze({
    id: 1, title: '한뼘사이', venueName: '라온아트홀',
    genre: null, posterUrl: null, periodLabel: null,
    availableListingCount: 3, lowestUnitPrice: 20000, dutchListingCount: 1,
  })
  render(<MemoryRouter><PerformanceCard item={item} to="/performances/1" /></MemoryRouter>)
  expect(screen.getByText('매물 3건')).toBeInTheDocument()
  expect(screen.getByText('자동인하 1건')).toBeInTheDocument()
})

it('더치 매물만 있어도 가격 변동 중이 아니라 지금 최저가를 적는다', () => {
  const item = Object.freeze({
    id: 1, title: '한뼘사이', venueName: '라온아트홀',
    genre: null, posterUrl: null, periodLabel: null,
    availableListingCount: 2, lowestUnitPrice: 18500, dutchListingCount: 2,
  })
  render(<MemoryRouter><PerformanceCard item={item} to="/performances/1" /></MemoryRouter>)
  expect(screen.queryByText('가격 변동 중')).not.toBeInTheDocument()
  expect(screen.getByText('18,500')).toBeInTheDocument()
})
