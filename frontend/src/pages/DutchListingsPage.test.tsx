import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api/homeDutch'
import DutchListingsPage from './DutchListingsPage'

/** `nextDropAt`을 지금으로부터 `inSeconds` 뒤로 둔다. 음수면 이미 지난 것이다. */
const item = (listingId: number, inSeconds = 600) => ({
  listingId, performanceId: 300 + listingId, performanceTitle: `공연 ${listingId}`,
  posterUrl: null, sessionId: 400 + listingId, sessionStartsAt: '2026-09-30T12:00:00Z',
  type: 'DUTCH' as const, seatType: 'RESERVED' as const, seatGrade: 'VIP', floor: 1, zone: null, rowNo: '2',
  quantity: 2, faceValue: 132000, currentUnitPrice: 80000, discountRate: 39, status: 'AVAILABLE' as const,
  dutch: {
    floorPrice: 60000, nextUnitPrice: 70000,
    nextDropAt: new Date(Date.now() + inSeconds * 1000).toISOString(),
  },
})
const page = (items: ReturnType<typeof item>[], nextCursor: string | null) =>
  ({ items, pricedAt: new Date().toISOString(), nextCursor, hasNext: nextCursor !== null })
const show = () => render(<MemoryRouter><DutchListingsPage /></MemoryRouter>)

afterEach(() => vi.restoreAllMocks())

describe('자동인하 티켓 전체보기', () => {
  it('첫 페이지를 그리고 더 보기로 다음 페이지를 이어 붙인다', async () => {
    const list = vi.spyOn(api.homeDutchApi, 'list')
      .mockResolvedValueOnce(page([item(1), item(2)], 'c1'))
      .mockResolvedValueOnce(page([item(3)], null))
    const user = userEvent.setup()
    show()

    expect(await screen.findByText('공연 1')).toBeInTheDocument()
    // 서버 상한과 같은 100건씩, 첫 페이지는 커서 없이.
    expect(list.mock.calls[0]![1]).toBe(100)
    // 로그인 토큰을 넘겨야 서버가 본인 매물을 뺀다. 테스트의 AuthContext 기본값은 목업 토큰이다.
    expect(list.mock.calls[0]![3]).toBe('mock-token')
    expect(list.mock.calls[0]![2]).toBeUndefined()

    await user.click(screen.getByRole('button', { name: '매물 더 보기' }))
    expect(await screen.findByText('공연 3')).toBeInTheDocument()
    expect(list.mock.calls[1]![2]).toBe('c1')
    expect(screen.queryByRole('button', { name: '매물 더 보기' })).not.toBeInTheDocument()
  })

  it('하락 시각이 지난 카드가 있으면 새로고침을 권하고, 없으면 권하지 않는다', async () => {
    vi.spyOn(api.homeDutchApi, 'list').mockResolvedValue(page([item(1, 600)], null))
    const { unmount } = show()
    expect(await screen.findByText('공연 1')).toBeInTheDocument()
    // 아직 남은 시간이 있으면 배너를 띄우지 않는다 — 늘 떠 있으면 누를 이유가 없는 버튼이 된다.
    expect(screen.queryByRole('button', { name: '가격 새로고침' })).not.toBeInTheDocument()
    unmount()

    vi.spyOn(api.homeDutchApi, 'list').mockResolvedValue(page([item(2, -5)], null))
    show()
    expect(await screen.findByText('공연 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '가격 새로고침' })).toBeInTheDocument()
  })

  it('새로고침은 처음부터 다시 받는다', async () => {
    const list = vi.spyOn(api.homeDutchApi, 'list')
      .mockResolvedValueOnce(page([item(1, -5)], 'c1'))
      .mockResolvedValueOnce(page([item(9, 600)], null))
    const user = userEvent.setup()
    show()

    await user.click(await screen.findByRole('button', { name: '가격 새로고침' }))
    expect(await screen.findByText('공연 9')).toBeInTheDocument()
    expect(screen.queryByText('공연 1')).not.toBeInTheDocument()
    // 이어받기가 아니라 처음부터다 — 두 번째 호출에도 커서를 싣지 않는다.
    expect(list.mock.calls[1]![2]).toBeUndefined()
  })

  it('첫 페이지가 실패하면 페이지 전체가 오류다', async () => {
    vi.spyOn(api.homeDutchApi, 'list').mockRejectedValue(new Error('조회 실패'))
    show()

    expect(await screen.findByText('자동인하 티켓을 불러오지 못했어요.')).toBeInTheDocument()
  })
})
