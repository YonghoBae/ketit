import { render, screen, waitFor } from '@testing-library/react'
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
