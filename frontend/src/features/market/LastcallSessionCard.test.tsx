import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { LastcallItem } from '../../api/lastcall'
import LastcallSessionCard from './LastcallSessionCard'

const base: LastcallItem = {
  performanceId: 3228,
  sessionId: 8801,
  sessionStartsAt: '2026-10-07T14:00:00+09:00',
  title: '위켄드 (The Weeknd) [고양종합운동장]',
  genre: '대중음악',
  venueName: '고양종합운동장',
  posterUrl: 'https://example.com/p.jpg',
  listingCount: 3,
  dutchListingCount: 1,
  lowestNormalPrice: 97000,
  lowestUnitPrice: 97000,
  maxDiscountRate: 0,
  viewerCount: 0,
}

const show = (item: LastcallItem) =>
  render(<MemoryRouter><LastcallSessionCard item={item} /></MemoryRouter>)

describe('LastcallSessionCard', () => {
  it('매물이 1건이어도 공연 상세로 보낸다 — 카드는 한 모양이다', () => {
    show({ ...base, listingCount: 1, dutchListingCount: 0 })
    expect(screen.getByRole('link')).toHaveAttribute('href', '/performances/3228')
  })

  it('매물이 여러 건이어도 같은 곳으로 보낸다', () => {
    show(base)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/performances/3228')
  })

  it('최저가와 매물 건수를 싣는다', () => {
    show(base)
    expect(screen.getByText(/97,000원/)).toBeInTheDocument()
    expect(screen.getByText('매물 3건')).toBeInTheDocument()
  })

  it('더치만 있어도 가격 변동 중이 아니라 지금 최저가와 최대 할인율을 적는다', () => {
    show({ ...base, lowestNormalPrice: null, lowestUnitPrice: 64000, maxDiscountRate: 34, listingCount: 2, dutchListingCount: 2 })
    expect(screen.queryByText('가격 변동 중')).not.toBeInTheDocument()
    expect(screen.getByText(/64,000원/)).toBeInTheDocument()
    expect(screen.getByText('정가보다 최대 34% 낮음')).toBeInTheDocument()
  })

  it('자동인하 매물이 있으면 배지를 단다', () => {
    show(base)
    expect(screen.getByText('자동인하')).toBeInTheDocument()
  })

  it('자동인하 매물이 없으면 배지가 없다', () => {
    show({ ...base, dutchListingCount: 0 })
    expect(screen.queryByText('자동인하')).not.toBeInTheDocument()
  })

  it('공연명 끝의 공연장 중복은 지운다', () => {
    show(base)
    expect(screen.getByRole('heading')).toHaveTextContent('위켄드 (The Weeknd)')
  })

  it('절취선을 남긴다 — 라스트콜은 티켓 카드 화면이다', () => {
    // 세로 절취선은 border가 아니라 repeating-linear-gradient 배경이다
    // (`TicketTear.tsx`의 DOTS_Y). border-dashed로 찾으면 안 잡힌다.
    const { container } = show(base)
    expect(container.querySelector('[class*="repeating-linear-gradient"]')).toBeInTheDocument()
  })

  // 한 줄 truncate는 `[부산]`·`앵콜` 같은 공연명 꼬리를 지웠다. 다른 카드처럼 두 줄까지 보인다.
  it('공연명을 한 줄로 자르지 않고 두 줄까지 보인다', () => {
    show(base)
    const title = screen.getByRole('heading', { level: 3 })
    expect(title).toHaveClass('line-clamp-2')
    expect(title).not.toHaveClass('truncate')
  })
})
