import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import AgentConditionSheet from './AgentConditionSheet'

const agent: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: '2026-09-23T03:00:00+09:00', status: 'ACTIVE', version: 0,
  seatType: 'RESERVED', seatGrades: ['VIP'], minFloor: null, maxFloor: null, zones: [], minRowNo: null, maxRowNo: null, minFrontNumber: null, maxFrontNumber: null,
  adjacentOnly: false, deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-23T00:00:00+09:00', orderId: null, sourceAgentId: null, payment: null,
}

describe('AgentConditionSheet', () => {
  it('조건 전체와 만료 시각을 함께 보여준다', () => {
    render(<AgentConditionSheet open agent={agent} title="인사이드 미" expiresLabel="2026. 9. 23. 오전 3:00" onClose={vi.fn()} />)
    expect(screen.getByText('인사이드 미')).toBeInTheDocument()
    expect(screen.getByText('120,000원')).toBeInTheDocument()
    expect(screen.getByText('지정석')).toBeInTheDocument()
    // 고르지 않은 조건도 남는다 — 층·앞번호·거래방식·평점 넷이 제한 없음이다.
    // 구역과 열이 조건이 되면서 두 줄 늘었다(AP-REG-001).
    expect(screen.getAllByText('제한 없음')).toHaveLength(6)
    expect(screen.getByText('2026. 9. 23. 오전 3:00')).toBeInTheDocument()
  })

  it('닫혀 있으면 아무것도 그리지 않는다', () => {
    render(<AgentConditionSheet open={false} agent={agent} title="인사이드 미" expiresLabel="x" onClose={vi.fn()} />)
    expect(screen.queryByText('120,000원')).not.toBeInTheDocument()
  })
})
