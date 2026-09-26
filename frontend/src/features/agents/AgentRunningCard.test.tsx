import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import AgentRunningCard from './AgentRunningCard'

const NOW = Date.parse('2026-09-23T00:00:00+09:00')
const agent: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: new Date(NOW + 192 * 60_000).toISOString(),
  status: 'ACTIVE', version: 0, seatType: null, seatGrades: [], minFloor: null, maxFloor: null, zones: [], minRowNo: null, maxRowNo: null, minFrontNumber: null,
  maxFrontNumber: null, adjacentOnly: false, deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-23T00:00:00+09:00', orderId: null, sourceAgentId: null, payment: null,
}
const props = { agent, title: '인사이드 미', posterUrl: null, now: NOW, busy: false }

describe('AgentRunningCard', () => {
  it('제목·상태·조건 칩·남은 시간을 보여준다', () => {
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('인사이드 미')).toBeInTheDocument()
    expect(screen.getByText('매칭 대기')).toBeInTheDocument()
    expect(screen.getByText('120,000원 이하')).toBeInTheDocument()
    expect(screen.getByText('3시간 12분 남음')).toBeInTheDocument()
  })

  it('카드 본문을 누르면 조건 시트가 열린다', async () => {
    const user = userEvent.setup()
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /인사이드 미 자동구매 조건/ }))
    expect(await screen.findByText('자동구매 조건')).toBeInTheDocument()
  })

  // 액션은 본문 버튼 안이 아니라 옆에 있어야 한다. 중첩이면 브라우저가 렌더를 고쳐 버린다.
  // 취소는 되돌릴 수 없다. 색으로도 구분한다 — 앱의 danger 변형이 text-red-800이다.
  // 접근 가능한 이름은 `${title} 자동구매 취소`다. 카드가 여럿이면 화면판독기 사용자가
  // 어느 공연을 취소하는지 구분해야 한다 — 화면에 보이는 글자는 그대로 '자동구매 취소'다.
  it('취소는 danger 변형이다', () => {
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByRole('button', { name: '인사이드 미 자동구매 취소' })).toHaveClass('text-red-800')
  })

  it('연장과 취소는 따로 눌린다', async () => {
    const onExtend = vi.fn(); const onCancel = vi.fn()
    const user = userEvent.setup()
    render(<AgentRunningCard {...props} onExtend={onExtend} onCancel={onCancel} />)
    await user.click(screen.getByRole('button', { name: '인사이드 미 1시간 연장' }))
    expect(onExtend).toHaveBeenCalledOnce()
    expect(screen.queryByText('자동구매 조건')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '인사이드 미 자동구매 취소' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  // 연장은 created_at을 지금으로 바꿔 대기 순서를 뒤로 보낸다(AP-REG-004).
  it('연장하면 순서가 뒤로 밀린다고 알린다', () => {
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    const button = screen.getByRole('button', { name: '인사이드 미 1시간 연장' })
    expect(button).toBeEnabled()
    expect(button).toHaveAccessibleDescription(/순서가 뒤로 밀려요/)
  })

  it('만료가 이미 상한이면 연장을 막고 이유를 말한다', () => {
    const maxed = { ...agent, expiresAt: new Date(NOW + 24 * 60 * 60_000).toISOString() }
    render(<AgentRunningCard {...props} agent={maxed} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByRole('button', { name: '인사이드 미 1시간 연장' })).toBeDisabled()
    expect(screen.getByText(/지금부터 24시간까지만/)).toBeInTheDocument()
  })

  it('마지막 회차 시작 시각에 닿으면 더 기다릴 수 없다고 말한다', () => {
    render(<AgentRunningCard {...props} finalSessionStartsAt={agent.expiresAt} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByRole('button', { name: '인사이드 미 1시간 연장' })).toBeDisabled()
    expect(screen.getByText(/마지막 회차가 시작하기 전까지만/)).toBeInTheDocument()
  })

  it('결제 확인 중에는 조작할 수 없다고 말한다', () => {
    render(<AgentRunningCard {...props} agent={{ ...agent, status: 'PAYMENT_PENDING' }} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('결제 확인 중')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '인사이드 미 1시간 연장' })).not.toBeInTheDocument()
    expect(screen.getByText(/결제 결과가 나올 때까지/)).toBeInTheDocument()
  })

  // 이미 매칭된 건의 만료를 세면 `결제 확인 중` 옆에 `만료됨`이 붙어 모순으로 읽힌다.
  it('결제 확인 중에는 남은 시간 대신 등록 시각을 보여준다', () => {
    render(<AgentRunningCard {...props} agent={{ ...agent, status: 'PAYMENT_PENDING', expiresAt: new Date(NOW - 60_000).toISOString() }} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByText('만료됨')).not.toBeInTheDocument()
    expect(screen.getByText(/등록$/)).toBeInTheDocument()
  })

  it('10분 이하로 남으면 임박으로 표시한다', () => {
    render(<AgentRunningCard {...props} agent={{ ...agent, expiresAt: new Date(NOW + 8 * 60_000).toISOString() }} onExtend={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('8분 남음')).toHaveClass('text-orange-700')
  })

  // 진행 중인 자동구매가 여럿이면 이름이 같은 '자동구매 취소' 버튼이 화면에 여럿 뜬다.
  // 접근 가능한 이름에 제목이 들어가야 화면판독기 사용자가 둘을 구분할 수 있다.
  it('제목이 다른 두 카드는 구분되는 취소 버튼을 낸다', () => {
    render(<>
      <AgentRunningCard {...props} title="인사이드 미" onExtend={vi.fn()} onCancel={vi.fn()} />
      <AgentRunningCard {...props} agent={{ ...agent, id: 2 }} title="뮤지컬 데스노트" onExtend={vi.fn()} onCancel={vi.fn()} />
    </>)
    expect(screen.getByRole('button', { name: '인사이드 미 자동구매 취소' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '뮤지컬 데스노트 자동구매 취소' })).toBeInTheDocument()
  })

  // 한 줄 truncate는 `[부산]`·`앵콜` 같은 공연명 꼬리를 지웠다. 다른 카드처럼 두 줄까지 보인다.
  it('공연명을 한 줄로 자르지 않고 두 줄까지 보인다', () => {
    render(<AgentRunningCard {...props} onExtend={vi.fn()} onCancel={vi.fn()} />)
    const title = screen.getByRole('heading', { level: 3, name: '인사이드 미' })
    expect(title).toHaveClass('line-clamp-2')
    expect(title).not.toHaveClass('truncate')
  })
})
