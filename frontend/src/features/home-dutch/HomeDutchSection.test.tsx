import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomeDutchSection from './HomeDutchSection'
import { presentation, type DutchItem, type DutchLoader } from './model'
import { createPreviewLoader } from './preview'

const pricedAt = '2026-09-03T12:00:00Z'
const item: DutchItem = {
  listingId: 93,
  performanceId: 301,
  performanceTitle: '아주 긴 테스트 공연 제목',
  posterUrl: 'https://example.com/poster.jpg',
  sessionId: 401,
  sessionStartsAt: '2026-09-20T12:00:00Z',
  type: 'DUTCH',
  seatType: 'RESERVED',
  seatGrade: 'VIP',
  floor: 1,
  zone: null,
  rowNo: '2',
  quantity: 2,
  faceValue: 132000,
  currentUnitPrice: 80000,
  discountRate: 39,
  status: 'AVAILABLE',
  dutch: { floorPrice: 60000, nextUnitPrice: 70000, nextDropAt: '2026-09-03T12:00:02Z' },
}
const page = (items: DutchItem[] = [item], at = pricedAt) => ({ items, pricedAt: at })
const show = (load: DutchLoader) => render(<MemoryRouter><HomeDutchSection load={load} /></MemoryRouter>)

afterEach(() => vi.restoreAllMocks())

describe('홈 Dutch', () => {
  it('실제 응답의 포스터·공연·좌석·수량·정가·현재가·할인율만 표시한다', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(pricedAt))
    show(async () => page())

    expect(await screen.findByText(item.performanceTitle)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: `${item.performanceTitle} 포스터` })).toHaveAttribute('src', item.posterUrl)
    expect(screen.getByText('VIP · 1층 · 2열 · 2매')).toBeInTheDocument()
    expect(screen.getByText('80,000원')).toBeInTheDocument()
    expect(screen.getByText('정가 132,000원')).toBeInTheDocument()
    expect(screen.getByText('39% 할인')).toBeInTheDocument()
    expect(screen.queryByText('70,000원')).not.toBeInTheDocument()
    expect(screen.queryByText('최저가 60,000원')).not.toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/tickets/93')
    expect(screen.queryByText('00:00:02')).not.toBeInTheDocument()
  })

  it('로딩과 빈 목록을 구분한다', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void
    show(() => new Promise((done) => { resolve = done }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(async () => resolve(page([])))
    expect(screen.getByText('지금은 가격이 내려가는 티켓이 없어요.')).toBeInTheDocument()
  })

  it('선택된 카테고리의 공연명 집합에 포함된 티켓만 표시한다', async () => {
    const other = { ...item, listingId: 94, performanceId: 302, performanceTitle: '다른 장르 공연' }
    render(<MemoryRouter><HomeDutchSection load={async () => page([item, other])} performanceTitles={new Set([item.performanceTitle])} /></MemoryRouter>)
    expect(await screen.findByText(item.performanceTitle)).toBeInTheDocument()
    expect(screen.queryByText(other.performanceTitle)).not.toBeInTheDocument()
  })

  it('오류 후에만 수동 재시도한다', async () => {
    const load = vi.fn<DutchLoader>().mockRejectedValueOnce(new Error('조회 실패')).mockResolvedValue(page())
    show(load)
    expect(await screen.findByRole('alert')).toHaveTextContent('조회 실패')
    fireEvent(window, new Event('focus'))
    expect(load).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText(item.performanceTitle)).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('브라우저 시각과 pricedAt의 offset으로 다음 갱신 시점을 계산하되 카드에는 노출하지 않는다', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2040-01-01T00:00:00Z'))
    show(async () => page())
    await screen.findByText(item.performanceTitle)
    expect(screen.queryByText('00:00:02')).not.toBeInTheDocument()
    expect(presentation(item, Date.parse(pricedAt) + 1000).remaining).toBe(1)
    expect(item.currentUnitPrice).toBe(80000)
  })

  it('서버 최저가 응답에서는 countdown을 만들지 않는다', async () => {
    const floor = { ...item, currentUnitPrice: 60000, discountRate: 54, dutch: { floorPrice: 60000, nextDropAt: null, nextUnitPrice: null } }
    show(async () => page([floor]))
    expect(await screen.findByText('최저가 도달')).toBeInTheDocument()
    expect(screen.queryByText(/다음 인하까지/)).not.toBeInTheDocument()
  })

  it('0초에 목록 전체를 재조회하고 서버가 준 새 가격으로 교체한다', async () => {
    let now = Date.parse(pricedAt)
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    const next = { ...item, currentUnitPrice: 70000, discountRate: 46, dutch: { ...item.dutch, nextUnitPrice: 60000, nextDropAt: '2026-09-03T12:10:00Z' } }
    const load = vi.fn<DutchLoader>().mockResolvedValueOnce(page()).mockResolvedValue(page([next], '2026-09-03T12:00:03Z'))
    show(load)
    await screen.findByText('80,000원')
    now += 3000
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2), { timeout: 2500 })
    expect(await screen.findByText('70,000원')).toBeInTheDocument()
  })

  it('가격 갱신 실패 시 프론트에서 가격을 낮추거나 오래된 카드를 표시하지 않는다', async () => {
    const load = vi.fn<DutchLoader>().mockResolvedValueOnce(page()).mockRejectedValue(new Error('재조회 실패'))
    show(load)
    await screen.findByText('80,000원')
    fireEvent(window, new Event('focus'))
    expect(await screen.findByRole('alert')).toHaveTextContent('재조회 실패')
    expect(screen.queryByText('70,000원')).not.toBeInTheDocument()
    expect(screen.queryByText('80,000원')).not.toBeInTheDocument()
  })

  it('pending 중 요청을 합치고 unmount에서 요청과 interval을 정리한다', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void
    let signal!: AbortSignal
    const interval = vi.spyOn(window, 'setInterval')
    const clear = vi.spyOn(window, 'clearInterval')
    const load = vi.fn<DutchLoader>((currentSignal) => {
      signal = currentSignal
      return new Promise((done) => { resolve = done })
    })
    const view = show(load)
    fireEvent(window, new Event('focus'))
    expect(load).toHaveBeenCalledTimes(1)
    await act(async () => resolve(page([])))
    expect(interval).toHaveBeenCalledTimes(1)
    view.rerender(<MemoryRouter><HomeDutchSection load={load} /></MemoryRouter>)
    expect(interval).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(signal.aborted).toBe(true)
    expect(clear).toHaveBeenCalled()
  })

  it('preview 오류 시나리오는 HTTP fallback 없이 다음 예시 스냅샷을 제공한다', async () => {
    const load = createPreviewLoader('error')
    const signal = new AbortController().signal
    await expect(load(signal)).rejects.toThrow()
    expect((await load(signal)).items).toHaveLength(3)
  })
})
