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
    expect(await screen.findByText('이달에는 라스트콜 티켓이 없어요')).toBeInTheDocument()
    expect(screen.queryByText('1월 공연')).not.toBeInTheDocument()
    expect(screen.queryByText('2월 공연')).not.toBeInTheDocument()

    await waitFor(() => expect(search).toHaveBeenCalledTimes(3))
    expect(search.mock.calls.map(([filters]) => filters)).toEqual([
      { dateFrom: '2027-01-01', dateTo: '2027-01-31', limit: 100 },
      { dateFrom: '2027-02-01', dateTo: '2027-02-28', limit: 100 },
      { dateFrom: '2027-03-01', dateTo: '2027-03-31', limit: 100 },
    ])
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

    expect(await screen.findByText('라스트콜 티켓을 불러오지 못했어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('이달에는 라스트콜 티켓이 없어요')).toBeInTheDocument()
    expect(search.mock.calls.map(([filters]) => filters?.dateFrom)).toEqual(['2027-02-01', '2027-02-01'])
  })
})


describe('Lastcall mobile summary', () => {
  it('keeps two compact titles and expands all performances via +N without duplicating listings', async () => {
    const titles = ['나의 PS 파트너', '사춘기 메들리', '택시안에서 [부산]', '매우 긴 공연명으로 두 줄을 넘는 공연 제목 확인']
    const items = titles.map((title, i) => listing(301 + i, 401 + i, title, `2027-01-23T${14 + i}:30:00+09:00`))
    vi.spyOn(catalogApi, 'search').mockResolvedValue(page([...items, { ...items[0], listingId: 399 }]))
    vi.spyOn(catalogApi, 'performance').mockImplementation(async id => performance(id, titles[id - 401]))
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-01-01')
    const day = await screen.findByRole('button', { name: /1월 23일, 라스트콜 5건/ })
    expect(within(day).getByText(titles[0])).toHaveClass('line-clamp-2', 'h-7', 'md:truncate')
    expect(within(day).getByText(titles[1])).toBeInTheDocument()
    expect(within(day).queryByText(titles[2])).not.toBeInTheDocument()
    await user.click(within(day).getByText('+2건'))
    expect(day).toHaveAttribute('aria-pressed', 'true')
    expect(day.querySelector('button')).toBeNull()
    expect(day).toHaveClass('md:px-1.5')
    const summary = screen.getByRole('region', { name: '1월 23일 공연 4건' })
    expect(summary).toHaveClass('md:hidden')
    expect(within(summary).getAllByRole('listitem')).toHaveLength(4)
    for (const title of titles) expect(within(summary).getByText(title)).toBeInTheDocument()
    expect(within(summary).getByText('14:30')).toHaveAttribute('datetime', '2027-01-23T05:30:00.000Z')
    expect(within(screen.getByRole('region', { name: '1월 23일 라스트콜' })).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(5)
    expect(screen.getByTestId('location')).toHaveTextContent('date=2027-01-23')
    await user.click(screen.getByRole('button', { name: '1월 24일' }))
    expect(screen.getByRole('region', { name: '1월 24일 공연 0건' })).toHaveTextContent('이 날짜에 표시할 공연이 없어요.')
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
    expect(within(await screen.findByRole('region', { name: '1월 14일 공연 1건' })).getByText('자취')).toBeInTheDocument()
    const day = screen.getByRole('button', { name: /1월 15일, 라스트콜 2건/ })
    day.focus()
    await user.keyboard('{Enter}')
    expect(within(screen.getByRole('region', { name: '1월 15일 공연 2건' })).getAllByRole('listitem')).toHaveLength(2)
    expect(within(day).queryByText(/\+\d+건/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '리스트 보기' }))
    expect(screen.queryByRole('region', { name: '1월 15일 공연 2건' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '티켓 보기' })).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    expect(screen.getByRole('region', { name: '1월 15일 공연 2건' })).toBeInTheDocument()
  })
})
