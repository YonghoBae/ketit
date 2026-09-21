import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalogApi, type SearchFilters } from '../api/catalog'
import type { ListingSummary, PerformanceDetail } from '../api/types'
import { StoreProvider } from '../data/store'
import LastcallPage from './LastcallPage'

vi.mock('../config/runtime', () => ({ USE_REAL_API: true, USE_MOCK_API: false }))

const performance = (id: number, title: string): PerformanceDetail => ({
  id, title, posterUrl: null, venueName: '테스트 공연장',
  genre: '연극', startsOn: '2027-01-01', endsOn: '2027-12-31', seatScale: 100,
  seatGradeParsed: true, seatGradePrices: { R석: 60_000 }, sessionCount: 1,
})

const listing = (listingId: number, performanceId: number, title: string, sessionStartsAt: string): ListingSummary => ({
  listingId, type: 'NORMAL', performanceId, performanceTitle: title, sessionId: listingId,
  sessionStartsAt, venueName: '테스트 공연장', seatType: 'RESERVED', seatGrade: 'R석',
  floor: 1, zone: 'A', rowNo: '1', quantity: 1, sellerAttestedAdjacent: false,
  delivery: ['PIN'], unitPrice: 50_000, faceValue: 60_000, negotiable: false,
  status: 'AVAILABLE', version: 0, createdAt: '2026-09-08T00:00:00+09:00',
} as ListingSummary)

function page(items: ListingSummary[], clearedSelections: { filter: string; value: unknown; reason: 'OPTION_DISAPPEARED' }[] = []) {
  return { items, nextCursor: null, hasNext: false, clearedSelections }
}

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>
}

function renderPage(path = '/lastcall?view=list&date=2027-01-01') {
  return render(<StoreProvider><MemoryRouter initialEntries={[path]}><LocationProbe /><LastcallPage /></MemoryRouter></StoreProvider>)
}

afterEach(() => vi.restoreAllMocks())

describe('LastcallPage API month navigation', () => {
  it('requests each month and renders only the response for that month', async () => {
    const january = listing(101, 201, '1월 공연', '2027-01-15T19:00:00+09:00')
    const february = listing(102, 202, '2월 공연', '2027-02-15T19:00:00+09:00')
    const search = vi.spyOn(catalogApi, 'search').mockImplementation(async (filters: SearchFilters = {}) => {
      if (filters.dateFrom === '2027-01-01') return page([january])
      if (filters.dateFrom === '2027-02-01') return page([february])
      return page([january, february], [
        { filter: 'dateFrom', value: filters.dateFrom, reason: 'OPTION_DISAPPEARED' },
        { filter: 'dateTo', value: filters.dateTo, reason: 'OPTION_DISAPPEARED' },
      ])
    })
    vi.spyOn(catalogApi, 'performance').mockImplementation(async (id) => performance(id, id === 201 ? '1월 공연' : '2월 공연'))
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('1월 공연')).toBeInTheDocument()
    expect(screen.queryByText('2월 공연')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(await screen.findByText('2월 공연')).toBeInTheDocument()
    expect(screen.queryByText('1월 공연')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(await screen.findByText('이달에는 임박 공연이 없어요')).toBeInTheDocument()
    expect(screen.queryByText('1월 공연')).not.toBeInTheDocument()
    expect(screen.queryByText('2월 공연')).not.toBeInTheDocument()

    await waitFor(() => expect(search).toHaveBeenCalledTimes(3))
    expect(search.mock.calls.map(([filters]) => filters)).toEqual([
      { dateFrom: '2027-01-01', dateTo: '2027-01-31', limit: 100 },
      { dateFrom: '2027-02-01', dateTo: '2027-02-28', limit: 100 },
      { dateFrom: '2027-03-01', dateTo: '2027-03-31', limit: 100 },
    ])
  })

  it('다시 들어오면 직전 결과를 먼저 그리고 뒤에서 다시 조회한다', async () => {
    const january = listing(101, 201, '1월 공연', '2027-01-15T19:00:00+09:00')
    const search = vi.spyOn(catalogApi, 'search').mockResolvedValue(page([january]))
    vi.spyOn(catalogApi, 'performance').mockImplementation(async (id) => performance(id, '1월 공연'))

    const first = renderPage()
    expect(await screen.findByText('1월 공연')).toBeInTheDocument()
    first.unmount()

    // 티켓을 눌렀다 뒤로 온 상황이다. 예전에는 여기서 250ms 디바운스와 두 번의 조회를
    // 기다리느라 화면이 0.5초쯤 비어 있었다 — 첫 프레임부터 직전 목록이 있어야 한다.
    renderPage()
    expect(screen.getByText('1월 공연')).toBeInTheDocument()
    expect(screen.queryByText('임박 공연을 불러오는 중이에요.')).not.toBeInTheDocument()

    // 그리는 것과 별개로 최신 값은 다시 받아 온다.
    await waitFor(() => expect(search).toHaveBeenCalledTimes(2))
  })

  it('keeps the selected month when switching calendar and list views', async () => {
    vi.spyOn(catalogApi, 'search').mockResolvedValue(page([]))
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-02-01')

    expect(await screen.findByText('2027년 2월')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '리스트 보기' }))
    expect(screen.getByText('2027년 2월')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('date=2027-02-01')
  })

  it('shows an error and retries the same month', async () => {
    const search = vi.spyOn(catalogApi, 'search')
      .mockRejectedValueOnce(new Error('조회 실패'))
      .mockResolvedValueOnce(page([]))
    const user = userEvent.setup()
    renderPage('/lastcall?view=list&date=2027-02-01')

    expect(await screen.findByText('임박 공연을 불러오지 못했어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('이달에는 임박 공연이 없어요')).toBeInTheDocument()
    expect(search.mock.calls.map(([filters]) => filters?.dateFrom)).toEqual(['2027-02-01', '2027-02-01'])
  })
})


describe('Lastcall mobile summary', () => {
  it('칸에는 건수만 싣고, 고른 날은 회차로 접어 시간순 구간으로 보여준다', async () => {
    const titles = ['나의 PS 파트너', '사춘기 메들리', '택시안에서 [부산]', '매우 긴 공연명으로 두 줄을 넘는 공연 제목 확인']
    const items = titles.map((title, i) => listing(301 + i, 401 + i, title, `2027-01-23T${14 + i}:30:00+09:00`))
    // 301번과 같은 공연·같은 회차에 매물 하나를 더 건다 — 그 회차만 한 장으로 접혀야 한다.
    vi.spyOn(catalogApi, 'search').mockResolvedValue(page([...items, { ...items[0], listingId: 399 }]))
    vi.spyOn(catalogApi, 'performance').mockImplementation(async id => performance(id, titles[id - 401]))
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-01-01')

    const day = await screen.findByRole('button', { name: /1월 23일, 임박 공연 4개/ })
    // 칸의 숫자는 매물 5건이 아니라 접힌 카드 4개다. 제목 칩은 넣지 않는다 — 9~11px로
    // 욱여넣으면 읽히지 않고 한글이 아무 데서나 끊긴다.
    expect(within(day).getByText('4개')).toBeInTheDocument()
    for (const title of titles) expect(within(day).queryByText(title)).not.toBeInTheDocument()

    await user.click(day)
    expect(day).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('location')).toHaveTextContent('date=2027-01-23')

    const selected = screen.getByRole('region', { name: /1월 23일 \(/ })
    // 시각 구간이 시간순으로 서고, 각 구간 제목이 시각을 한 번만 말한다.
    expect(within(selected).getAllByRole('region').map((group) => group.getAttribute('aria-label')))
      .toEqual(['14:30 시작', '15:30 시작', '16:30 시작', '17:30 시작'])
    // 매물 5건이 회차 4개로 접힌다 — 14:30 회차만 둘이라 `매물 보기`다.
    expect(within(selected).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(3)
    expect(within(selected).getAllByRole('link', { name: '매물 보기' })).toHaveLength(1)
    expect(within(selected).getByText('매물 2건')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '1월 24일' }))
    expect(screen.getByRole('region', { name: /1월 24일 \(/ })).toHaveTextContent('이 날짜에는 임박 공연이 없어요')
  })

  it('구간은 카드가 한 장이어도 같은 캐러셀에 들어간다', async () => {
    vi.spyOn(catalogApi, 'search').mockResolvedValue(page([
      listing(11, 11, '같은 시각 A', '2027-01-20T19:30:00+09:00'),
      listing(12, 12, '같은 시각 B', '2027-01-20T19:30:00+09:00'),
      listing(13, 13, '혼자 있는 회차', '2027-01-20T21:00:00+09:00'),
    ]))
    vi.spyOn(catalogApi, 'performance').mockImplementation(async id => performance(id, '공연'))
    renderPage('/lastcall?view=calendar&date=2027-01-20')

    const selected = await screen.findByRole('region', { name: /1월 20일 \(/ })
    // 카드 수와 무관하게 구간마다 캐러셀 하나다 — 한 장인 21:00도 같은 폭으로 선다.
    expect(within(selected).getAllByRole('list').map((list) => list.getAttribute('aria-label')))
      .toEqual(['19:30 시작 공연 2개', '21:00 시작 공연 1개'])
  })

  it('updates one/two performance summaries by keyboard and preserves view selection', async () => {
    vi.spyOn(catalogApi, 'search').mockResolvedValue(page([
      listing(1, 1, '자취', '2027-01-14T14:30:00+09:00'),
      listing(2, 2, '나의 PS 파트너', '2027-01-15T17:30:00+09:00'),
      listing(3, 3, '연극라면', '2027-01-15T19:30:00+09:00'),
    ]))
    vi.spyOn(catalogApi, 'performance').mockImplementation(async id => performance(id, '공연'))
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-01-14')
    expect(within(await screen.findByRole('region', { name: /1월 14일 \(/ })).getByText('자취')).toBeInTheDocument()
    const day = screen.getByRole('button', { name: /1월 15일, 임박 공연 2개/ })
    day.focus()
    await user.keyboard('{Enter}')
    // 15일은 서로 다른 회차 둘이라 접히지 않고 구간 둘로 선다.
    const selected = screen.getByRole('region', { name: /1월 15일 \(/ })
    expect(within(selected).getAllByRole('region').map((group) => group.getAttribute('aria-label')))
      .toEqual(['17:30 시작', '19:30 시작'])
    await user.click(screen.getByRole('button', { name: '리스트 보기' }))
    expect(screen.queryByRole('region', { name: /1월 15일 \(/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '티켓 보기' })).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    expect(screen.getByRole('region', { name: /1월 15일 \(/ })).toBeInTheDocument()
  })
})
