import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import AgentEndedCard from './AgentEndedCard'

const agent: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 4000, quantity: 1,
  paymentMethodId: 7, expiresAt: '2026-09-22T23:00:00+09:00', status: 'DONE', version: 0,
  seatType: null, seatGrades: [], minFloor: null, maxFloor: null, zones: [], minRowNo: null, maxRowNo: null, minFrontNumber: null, maxFrontNumber: null, adjacentOnly: false,
  deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-22T20:00:00+09:00', orderId: 555, sourceAgentId: null, payment: { state: 'PAID' },
}
const wrap = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>)

describe('AgentEndedCard', () => {
  it('구매 완료는 주문으로 가는 길을 준다', () => {
    wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText('구매 완료')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '주문 보기' })).toHaveAttribute('href', '/trade/555')
  })

  // 만료 시각이 아니라 등록일이다. 끝난 건에 만료 예정 시각은 뜻이 없다.
  it('등록일을 보여준다', () => {
    wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText('2026. 9. 22.')).toBeInTheDocument()
  })

  // DONE은 AgentStatus.RECREATABLE에 없다. 주문이 아직 없으면 누를 것을 주지 않는다.
  it('구매 완료인데 주문이 아직 없으면 액션을 그리지 않는다', () => {
    wrap(<AgentEndedCard agent={{ ...agent, orderId: null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.queryByRole('link', { name: '주문 보기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '같은 조건으로 다시 등록' })).not.toBeInTheDocument()
  })

  it('결제 실패는 다시 등록하게 한다', () => {
    wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_FAILED', orderId: null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText('결제 실패')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '같은 조건으로 다시 등록' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '주문 보기' })).not.toBeInTheDocument()
  })

  it.each([
    ['DONE', '구매 완료', 'bg-green-soft'],
    ['PAYMENT_FAILED', '결제 실패', 'bg-red-50'],
    ['PAYMENT_METHOD_INVALID', '결제수단 오류', 'bg-red-50'],
    ['EXPIRED', '만료됨', 'bg-soft'],
    ['CANCELLED', '취소됨', 'bg-soft'],
  ] as const)('%s 배지는 %s이고 색이 갈린다', (status, label, tone) => {
    wrap(<AgentEndedCard agent={{ ...agent, status, orderId: status === 'DONE' ? 555 : null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText(label)).toHaveClass(tone)
  })

  it('결제 실패는 왜 끝났는지 말한다', () => {
    wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_FAILED', orderId: null, payment: { state: 'FAILED' } }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText(/결제가 승인되지 않아/)).toBeInTheDocument()
  })

  // 같은 PAYMENT_FAILED라도 승인 후 보상(AP-PAY-008)은 카드 탓이 아니다. 카드를 확인하라고
  // 하면 거짓이고, 사용자가 할 수 있는 일도 없다.
  it.each([['PAID'], ['OFFSET_BY_REFUND']])('승인 후 취소(%s)는 카드 탓을 하지 않는다', (state) => {
    wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_FAILED', orderId: null, payment: { state } }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByText(/주문을 만들지 못해 취소했어요/)).toBeInTheDocument()
    expect(screen.queryByText(/카드 상태를 확인/)).not.toBeInTheDocument()
  })

  it('결제수단 오류는 결제수단 관리로 가는 길을 준다', () => {
    // 이 상태에서 "다시 등록"은 409로 반드시 실패한다. 카드를 먼저 고쳐야 한다.
    wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_METHOD_INVALID', orderId: null }} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.getByRole('link', { name: '결제수단 관리' })).toHaveAttribute('href', '/my/payments')
    expect(screen.queryByRole('button', { name: '같은 조건으로 다시 등록' })).not.toBeInTheDocument()
  })

  it('이미 다시 등록한 건은 등록 버튼 대신 안내를 보여준다', () => {
    wrap(<AgentEndedCard agent={{ ...agent, status: 'PAYMENT_FAILED', orderId: null }} title="인사이드 미"
          busy={false} recreated onRecreate={vi.fn()} />)
    expect(screen.queryByRole('button', { name: '같은 조건으로 다시 등록' })).not.toBeInTheDocument()
    expect(screen.getByText('이미 다시 등록했어요')).toBeInTheDocument()
  })

  // 한 줄 truncate는 `[부산]`·`앵콜` 같은 공연명 꼬리를 지웠다. 다른 카드처럼 두 줄까지 보인다.
  it('공연명을 한 줄로 자르지 않고 두 줄까지 보인다', () => {
    wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    const title = screen.getByRole('heading', { level: 3, name: '인사이드 미' })
    expect(title).toHaveClass('line-clamp-2')
    expect(title).not.toHaveClass('truncate')
  })

  // 목록에서 지우기(AP-REG-011). 44px 터치 영역이고 누르면 목록이 확인을 받는다.
  it('지우기 버튼은 onHide를 줄 때만 그리고 누르면 부른다', async () => {
    const onHide = vi.fn()
    const { unmount } = wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} />)
    expect(screen.queryByRole('button', { name: '이 기록 삭제' })).not.toBeInTheDocument()
    unmount()

    wrap(<AgentEndedCard agent={agent} title="인사이드 미" busy={false} onRecreate={vi.fn()} onHide={onHide} />)
    const button = screen.getByRole('button', { name: '이 기록 삭제' })
    expect(button).toHaveClass('size-11')
    await userEvent.click(button)
    expect(onHide).toHaveBeenCalledOnce()
  })
})
