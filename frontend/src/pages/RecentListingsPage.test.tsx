import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/recentListings'
import RecentListingsPage from './RecentListingsPage'

const item = (listingId: number) => ({
  listingId, performanceId: 300 + listingId, performanceTitle: `공연 ${listingId}`,
  posterUrl: null, sessionId: 400 + listingId, sessionStartsAt: '2026-09-30T12:00:00Z',
  type: 'NORMAL' as const, seatType: 'RESERVED' as const, seatGrade: 'VIP', floor: 1, zone: null, rowNo: '2',
  quantity: 2, faceValue: 132000, currentUnitPrice: 80000, discountRate: 39, status: 'AVAILABLE' as const,
  createdAt: '2026-09-21T11:56:00Z', dutch: null,
})
const pricedAt = '2026-09-21T12:00:00Z'
const show = () => render(<MemoryRouter><RecentListingsPage /></MemoryRouter>)

afterEach(() => vi.restoreAllMocks())

describe('신규 티켓 전체보기', () => {
  it('첫 페이지를 그리고 더 보기로 다음 페이지를 이어 붙인다', async () => {
    const load = vi.spyOn(api, 'loadRecentListings')
      .mockResolvedValueOnce({ items: [item(1), item(2)], pricedAt, nextCursor: 'c1', hasNext: true })
      .mockResolvedValueOnce({ items: [item(3)], pricedAt, nextCursor: null, hasNext: false })
    const user = userEvent.setup()
    show()

    expect(await screen.findByText('공연 1')).toBeInTheDocument()
    // 서버 상한과 같은 100건씩 받는다.
    expect(load.mock.calls[0]![0]).toBe(100)
    expect(load.mock.calls[0]![2]).toBeUndefined()
    // 로그인 토큰을 넘겨야 서버가 본인 매물을 뺀다. 테스트의 AuthContext 기본값은 목업 토큰이다.
    expect(load.mock.calls[0]![3]).toBe('mock-token')

    await user.click(screen.getByRole('button', { name: '매물 더 보기' }))
    expect(await screen.findByText('공연 3')).toBeInTheDocument()
    expect(screen.getByText('공연 1')).toBeInTheDocument()
    expect(load.mock.calls[1]![2]).toBe('c1')
    // 커서가 마르면 버튼이 사라진다 — 눌러도 같은 페이지가 다시 오면 안 된다.
    expect(screen.queryByRole('button', { name: '매물 더 보기' })).not.toBeInTheDocument()
  })

  it('다음 페이지가 실패해도 이미 받은 것은 남는다', async () => {
    vi.spyOn(api, 'loadRecentListings')
      .mockResolvedValueOnce({ items: [item(1)], pricedAt, nextCursor: 'c1', hasNext: true })
      .mockRejectedValueOnce(new Error('조회 실패'))
    const user = userEvent.setup()
    show()

    await user.click(await screen.findByRole('button', { name: '매물 더 보기' }))
    expect(await screen.findByText('다음 페이지를 불러오지 못했어요.')).toBeInTheDocument()
    expect(screen.getByText('공연 1')).toBeInTheDocument()
    // 1페이지가 살아 있으므로 페이지 전체가 오류 화면이 되지 않는다.
    expect(screen.queryByText('신규 티켓을 불러오지 못했어요.')).not.toBeInTheDocument()
  })

  it('첫 페이지가 실패하면 페이지 전체가 오류다', async () => {
    vi.spyOn(api, 'loadRecentListings').mockRejectedValue(new Error('조회 실패'))
    show()

    expect(await screen.findByText('신규 티켓을 불러오지 못했어요.')).toBeInTheDocument()
  })

  it('비어 있으면 검색으로 나갈 길을 준다', async () => {
    vi.spyOn(api, 'loadRecentListings').mockResolvedValue({ items: [], pricedAt, nextCursor: null, hasNext: false })
    show()

    expect(await screen.findByText('아직 올라온 매물이 없어요')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('link', { name: '티켓 검색' })).toHaveAttribute('href', '/search'))
  })
})
