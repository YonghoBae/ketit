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
const page = (items: DutchItem[] = [item], at = pricedAt) => ({ items, pricedAt: at, nextCursor: null, hasNext: false })
const show = (load: DutchLoader) => render(<MemoryRouter><HomeDutchSection load={load} /></MemoryRouter>)

afterEach(() => vi.restoreAllMocks())

describe('홈 Dutch', () => {
  it('서버가 준 값만 표시한다 — 포스터·공연·좌석·수량·정가·현재가·할인율과 다음 인하', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(pricedAt))
    const { container } = show(async () => page())

    expect(await screen.findByText(item.performanceTitle)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: `${item.performanceTitle} 포스터` })).toHaveAttribute(
      'src',
      expect.stringContaining('/api/poster-images?'),
    )
    expect(screen.getByText('VIP · 1층 · 2열 · 2매')).toBeInTheDocument()
    expect(screen.getByText('80,000원')).toBeInTheDocument()
    expect(screen.getByText('정가 132,000원')).toBeInTheDocument()
    expect(screen.getByText('39% 인하')).toBeInTheDocument()
    // 이 구획의 본문. 다음 가격은 서버의 nextUnitPrice 그대로이며 프론트가 계산하지 않는다.
    expect(screen.getByText('다음 70,000원 · 00:00:02')).toBeInTheDocument()
    // 바닥까지의 거리를 드러내는 표시를 두지 않는다(2026-09-23). floorPrice는 금액으로도
    // 막대로도 나오지 않는다 — 자동인하는 기다림에 위험이 있어야 성립하는데, 남은 인하 폭을
    // 알려 주면 최저가까지 기다리는 것이 답이 된다.
    expect(container.querySelector('[style*="width"]')).toBeNull()
    expect(screen.queryByText('최저가 60,000원')).not.toBeInTheDocument()
    // 머리글의 `전체보기`가 생겨 링크가 둘이다 — 머리글이 먼저, 카드가 그다음이다.
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/dutch', '/tickets/93'])
  })

  it('로딩과 빈 목록을 구분한다 — 빈 목록은 구획째 사라진다', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void
    const { container } = show(() => new Promise((done) => { resolve = done }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(async () => resolve(page([])))
    expect(screen.queryByRole('heading', { name: '자동인하 티켓' })).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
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

  it('브라우저 시각이 14년 어긋나도 pricedAt offset으로 카운트다운을 센다', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2040-01-01T00:00:00Z'))
    show(async () => page())
    await screen.findByText(item.performanceTitle)
    expect(screen.getByText('다음 70,000원 · 00:00:02')).toBeInTheDocument()
    expect(presentation(item.dutch, Date.parse(pricedAt) + 1000).remaining).toBe(1)
    expect(item.currentUnitPrice).toBe(80000)
  })

  it('최저가에 닿으면 countdown 대신 `최저가` 배지다 — 상태를 숨기지는 않는다', async () => {
    const floor = { ...item, currentUnitPrice: 60000, discountRate: 54, dutch: { floorPrice: 60000, nextDropAt: null, nextUnitPrice: null } }
    const view = show(async () => page([floor]))
    // 숨기면 가격만 덩그러니 남아 오지 않을 인하를 기다리게 된다. `도달`을 뗀 것은
    // 완료형이 "끝났다"로 읽혀서다 — 사는 쪽에서 이 상태의 뜻은 "여기가 바닥값"이다.
    expect(await screen.findByText('최저가')).toBeInTheDocument()
    expect(screen.queryByText('최저가 도달')).not.toBeInTheDocument()
    expect(screen.queryByText(/^다음 /)).not.toBeInTheDocument()
    expect(view.container.querySelector('[style*="width"]')).toBeNull()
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

  it('재조회(창 포커스·탭 복귀·0초)가 도는 동안 보이던 카드를 지우지 않는다', async () => {
    const load = vi.fn<DutchLoader>().mockResolvedValueOnce(page()).mockReturnValueOnce(new Promise(() => {}))
    show(load)
    await screen.findByText('80,000원')
    fireEvent(window, new Event('focus'))
    expect(load).toHaveBeenCalledTimes(2)
    // 예전에는 재조회마다 카드 셋을 숨기고 `티켓 가격을 확인하고 있어요.`만 그렸다.
    expect(screen.getByText('80,000원')).toBeInTheDocument()
    expect(screen.queryByText('티켓 가격을 확인하고 있어요.')).not.toBeInTheDocument()
  })

  it('빈 목록을 받은 뒤의 재조회는 구획을 다시 세우지 않는다', async () => {
    const load = vi.fn<DutchLoader>().mockResolvedValueOnce(page([])).mockReturnValueOnce(new Promise(() => {}))
    const { container } = show(load)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    fireEvent(window, new Event('focus'))
    expect(load).toHaveBeenCalledTimes(2)
    expect(container).toBeEmptyDOMElement()
  })

  it('실패 뒤 다시 시도는 첫 로드처럼 로딩을 보이고 낡은 카드를 되살리지 않는다', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void
    const load = vi.fn<DutchLoader>()
      .mockResolvedValueOnce(page())
      .mockRejectedValueOnce(new Error('재조회 실패'))
      .mockReturnValueOnce(new Promise((done) => { resolve = done }))
    show(load)
    await screen.findByText('80,000원')
    fireEvent(window, new Event('focus'))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(screen.getByText('티켓 가격을 확인하고 있어요.')).toBeInTheDocument()
    expect(screen.queryByText('80,000원')).not.toBeInTheDocument()
    await act(async () => resolve(page()))
    expect(screen.getByText('80,000원')).toBeInTheDocument()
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
