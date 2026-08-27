import { useState } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { DealCard, EmptyNote, TabBar } from '../../features/my/ui'
import { useStore } from '../../data/store'

const OPEN = ['PAID', 'TICKET_SENT', 'DISPUTED', 'REFUND_PENDING']

/**
 * 원본 `purchase-history` 5691. 두 번째 줄(`자동구매 감시 중`)은 주문이 아니라
 * ACTIVE 예약구매다 — `orders` + ACTIVE `agents`에서 파생하고 별도 원본을 만들지 않는다.
 * 상태는 고정 어휘를 그대로 쓴다(`PAID` 등). "거래완료" 같은 표시용 상태는 만들지 않는다.
 */
export default function PurchaseHistoryPage() {
  const { orders, agents, tickets } = useStore()
  const [tab, setTab] = useState('all')

  const watching = agents.filter((a) => a.status === 'ACTIVE')
  const open = orders.filter((o) => OPEN.includes(o.status))
  const closed = orders.filter((o) => !OPEN.includes(o.status))
  const total = orders.length + watching.length
  useBackBarTitle(`구매 내역 (${total})`)

  const showOrders = tab === 'all' ? orders : tab === 'open' ? open : tab === 'closed' ? closed : []
  const showAgents = tab === 'all' || tab === 'watching' ? watching : []

  return (
    <div>
      <h1 className="sr-only">구매 내역</h1>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'all', label: '전체', count: total },
          { id: 'watching', label: '예약구매 중', count: watching.length },
          { id: 'open', label: '진행 중', count: open.length },
          { id: 'closed', label: '종료', count: closed.length },
        ]}
      />
      <div className="flex flex-col gap-2">
        {showOrders.length === 0 && showAgents.length === 0 && (
          <EmptyNote>이 조건의 구매 내역이 없어요.</EmptyNote>
        )}
        {showOrders.map((order) => {
          const ticket = tickets.find((t) => t.id === order.ticketId)
          if (!ticket) return null
          return (
            <DealCard
              key={order.id}
              poster={ticket.poster}
              title={ticket.title}
              badge="GETIT 페이 보관"
              price={order.amount + order.deliveryFee}
              sub={`${order.paidAtLabel} 결제 · ${order.method}`}
              to={`/trade/${order.id}`}
              aside={
                <span className="text-xs font-bold text-green-deep">{order.status}</span>
              }
            />
          )
        })}
        {showAgents.map((agent) => (
          <DealCard
            key={agent.id}
            poster={agent.poster}
            title={agent.title}
            badge="예약구매 감시 중"
            price={agent.maxPrice}
            sub={`상한가 · ${agent.sessionLabel}`}
            to="/agents"
            aside={<span className="text-xs font-bold text-green-deep">{agent.status}</span>}
          />
        ))}
      </div>
      {showAgents.length > 0 && (
        <p className="mt-3 px-1 text-xs leading-relaxed text-ink-secondary">
          예약구매 줄의 금액은 결제 금액이 아니라 희망 상한가예요. 아직 결제가 일어나지 않았습니다.
        </p>
      )}
    </div>
  )
}
