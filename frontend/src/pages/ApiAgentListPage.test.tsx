import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { catalogApi } from '../api/catalog'
import { tradeApi, type AutomaticPurchase } from '../api/commerce'
import ApiAgentListPage from './ApiAgentListPage'

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ token: 'access-token' }) }))

const agent: AutomaticPurchase = {
  id: 41, performanceId: 214, sessionId: null, maxUnitPrice: 90000, quantity: 1, paymentMethodId: 9,
  expiresAt: '2026-09-30T20:00:00+09:00', status: 'ACTIVE', version: 0, seatType: null, seatGrades: [],
  floors: [], maxFrontNumber: null, adjacentOnly: false, deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-20T10:00:00+09:00', orderId: null,
}

async function renderWith(status: AutomaticPurchase['status'], payment?: AutomaticPurchase['payment']) {
  vi.spyOn(tradeApi, 'automaticPurchases').mockResolvedValue({ items: [{ ...agent, status, payment }], nextCursor: null, hasNext: false })
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 214, title: '레미제라블 내한공연' } as Awaited<ReturnType<typeof catalogApi.performance>>)
  render(<MemoryRouter><ApiAgentListPage /></MemoryRouter>)
  return screen.findByText('레미제라블 내한공연')
}

afterEach(() => vi.restoreAllMocks())

describe('ApiAgentListPage 종결 상태 안내', () => {
  it('결제 실패는 왜 끝났는지 말한다', async () => {
    await renderWith('PAYMENT_FAILED', { state: 'FAILED' })
    expect(screen.getByText(/결제가 승인되지 않아/)).toBeInTheDocument()
  })

  // 같은 PAYMENT_FAILED라도 승인 후 보상(AP-PAY-008)은 카드 탓이 아니다. 카드를 확인하라고
  // 하면 거짓이고, 사용자가 할 수 있는 일도 없다.
  it.each([['PAID'], ['OFFSET_BY_REFUND']])('승인 후 취소(%s)는 카드 탓을 하지 않는다', async (state) => {
    await renderWith('PAYMENT_FAILED', { state })
    expect(screen.getByText(/주문을 만들지 못해 취소했어요/)).toBeInTheDocument()
    expect(screen.queryByText(/카드 상태를 확인/)).not.toBeInTheDocument()
  })

  it('결제수단 오류는 결제수단 관리로 가는 길을 준다', async () => {
    // 이 상태에서 "다시 등록"은 409로 반드시 실패한다. 카드를 먼저 고쳐야 한다.
    await renderWith('PAYMENT_METHOD_INVALID')
    expect(screen.getByRole('link', { name: '결제수단 관리' })).toHaveAttribute('href', '/my/payments')
  })

  it('재등록이 결제수단 때문에 거절되면 이유와 갈 곳을 보여준다', async () => {
    vi.spyOn(tradeApi, 'recreateAutomaticPurchase')
      .mockRejectedValue(new ApiError(409, 'PAYMENT_METHOD_INVALID', 'nope'))
    await renderWith('PAYMENT_FAILED')
    await userEvent.click(screen.getByRole('button', { name: '같은 조건으로 다시 등록' }))

    expect(await screen.findByText(/결제수단을 등록하거나 교체한 뒤/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '결제수단 관리로 가기' })).toHaveAttribute('href', '/my/payments')
  })
})
