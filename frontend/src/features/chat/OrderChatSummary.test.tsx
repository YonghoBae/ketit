import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { tradeApi, type Order } from '../../api/commerce'
import { catalogApi } from '../../api/catalog'
import OrderChatSummary from './OrderChatSummary'

vi.mock('../../config/runtime', () => ({ USE_MOCK_API: false }))
const auth = vi.hoisted(() => ({ token: 'access-token', user: null as { id: number } | null }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => auth }))

const order = {
  id: 9107,
  status: 'TICKET_SENT',
  version: 3,
  quantity: 1,
  totalAmount: 34000,
  allowedActions: ['CONFIRM'],
  listing: {
    performanceId: 781,
    sessionStartsAt: '2026-11-26T20:30:00+09:00',
    seatGrade: '전석',
    rowNo: '나 8',
  },
} as unknown as Order

afterEach(() => vi.restoreAllMocks())

beforeEach(() => {
  auth.user = null
  vi.spyOn(tradeApi, 'order').mockResolvedValue(order)
  vi.spyOn(tradeApi, 'confirmOrder').mockResolvedValue({ ...order, status: 'CONFIRMED', allowedActions: [] } as Order)
  vi.spyOn(tradeApi, 'markTicketReceived').mockResolvedValue({ ...order, status: 'TICKET_SENT', allowedActions: ['CONFIRM'] } as Order)
  vi.spyOn(catalogApi, 'performance').mockRejectedValue(new Error('제목 조회 생략'))
})

it('결제 후 전달 전 상태를 사용자의 다음 상황으로 안내한다', async () => {
  vi.mocked(tradeApi.order).mockResolvedValue({ ...order, status: 'PAID', allowedActions: ['MARK_TICKET_RECEIVED'] } as Order)
  render(<MemoryRouter><OrderChatSummary orderId={9107} /></MemoryRouter>)

  expect(await screen.findByText('티켓 전달을 기다리고 있어요')).toBeInTheDocument()
  expect(screen.queryByText('KETIT 안전거래')).not.toBeInTheDocument()
  expect(screen.queryByText(/현재 단계에 필요한 작업/)).not.toBeInTheDocument()
})

it('구매자가 수령 확인으로 판매자의 전달 완료 누락을 보완한다', async () => {
  const user = userEvent.setup()
  vi.mocked(tradeApi.order).mockResolvedValue({ ...order, status: 'PAID', allowedActions: ['MARK_TICKET_RECEIVED'] } as Order)
  render(<MemoryRouter><OrderChatSummary orderId={9107} /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: '티켓 수령 확인' }))
  const dialog = screen.getByRole('dialog', { name: '티켓을 수령했나요?' })
  await user.click(within(dialog).getByRole('button', { name: '수령 확인' }))
  expect(tradeApi.markTicketReceived).toHaveBeenCalledWith('access-token', 9107, 3)
})

it('수령을 기록하면 구매확정이 아니라는 것과 다음에 누를 버튼을 같은 자리에서 말한다', async () => {
  const user = userEvent.setup()
  vi.mocked(tradeApi.order)
    .mockResolvedValueOnce({ ...order, status: 'PAID', allowedActions: ['MARK_TICKET_RECEIVED'] } as Order)
    .mockResolvedValue({ ...order, status: 'TICKET_SENT', version: 4, allowedActions: ['CONFIRM', 'OPEN_DISPUTE'] } as Order)
  render(<MemoryRouter><OrderChatSummary orderId={9107} /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: '티켓 수령 확인' }))
  await user.click(within(screen.getByRole('dialog', { name: '티켓을 수령했나요?' })).getByRole('button', { name: '수령 확인' }))

  expect(await screen.findByRole('status')).toHaveTextContent('아직 구매확정은 아니에요')
  // 확정은 새로 받은 version으로 보낸다.
  await user.click(screen.getByRole('button', { name: '구매확정' }))
  await user.click(within(screen.getByRole('dialog', { name: '구매를 확정할까요?' })).getByRole('button', { name: '구매확정' }))
  expect(tradeApi.confirmOrder).toHaveBeenCalledWith('access-token', 9107, 4)
})

it('구매확정한 주문의 구매자에게만 리뷰 작성으로 가는 길을 준다', async () => {
  const confirmed = { ...order, status: 'CONFIRMED', buyerId: 7, sellerId: 8, allowedActions: ['OPEN_DISPUTE'] } as unknown as Order
  vi.mocked(tradeApi.order).mockResolvedValue(confirmed)
  auth.user = { id: 7 }
  const { unmount } = render(<MemoryRouter><OrderChatSummary orderId={9107} /></MemoryRouter>)
  expect(await screen.findByRole('link', { name: '리뷰 작성' })).toHaveAttribute('href', '/trade/9107/review')
  unmount()

  auth.user = { id: 8 }
  render(<MemoryRouter><OrderChatSummary orderId={9107} /></MemoryRouter>)
  await screen.findByText('주문번호 9107')
  expect(screen.queryByRole('link', { name: '리뷰 작성' })).not.toBeInTheDocument()
})

it('구매확정 전에 되돌릴 수 없는 정산 동작을 확인한다', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter><OrderChatSummary orderId={9107} /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: '구매확정' }))
  expect(tradeApi.confirmOrder).not.toHaveBeenCalled()

  const dialog = screen.getByRole('dialog', { name: '구매를 확정할까요?' })
  expect(within(dialog).getByText(/판매자에게 정산이 진행되며 되돌릴 수 없습니다/)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: '구매확정' }))

  expect(tradeApi.confirmOrder).toHaveBeenCalledWith('access-token', 9107, 3)
})
