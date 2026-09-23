import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { ApiError, tradeApi, type BuyerOrderItem } from '../../api'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import { ErrorState, LoadingState } from '../../features/common/AsyncState'
import { DealCard, EmptyNote, TabBar } from '../../features/my/ui'
import { agentStatusLabel, orderStatusLabel } from '../../data/mockData'
import { useStore } from '../../data/store'
import { sessionAt } from '../../features/common/datetime'
import OffersPage from '../OffersPage'
import ApiAgentListPage from '../ApiAgentListPage'
import AgentListPage from '../AgentListPage'

/**
 * 구매 관리는 한 줄 탭 넷이다 — 진행 중 · 지난 거래 · 자동구매 · 가격제안(설계 §2.3).
 *
 * <p>가격제안을 별도 화면(`/my/offers`)으로 두지 않는다. 구매자가 "내가 뭘 사고 있나"를 보는
 * 곳은 하나여야 하고, 제안은 아직 주문이 되지 않은 구매다.
 *
 * <p>자동구매도 같은 이유로 여기 탭이다 — 하단 탭의 `/agents`는 이제 등록 전용이라, 목록을
 * 그대로 얹는다. `가격제안` 탭이 `OffersPage`를 얹는 것과 같은 방식이다. 목업/실제 API가
 * 갈리는 화면이라, 목업 쪽은 `AgentListPage`(스토어)를, 실제 API 쪽은 `ApiAgentListPage`를
 * 각각 얹는다 — 목업 화면이 실제 엔드포인트를 부르면 안 된다.
 *
 * <p><b>판매자가 받은 제안은 여기 없다.</b> 그건 판매 관리의 매물 카드가 맡는다 — 판매자가
 * 알고 싶은 것은 "제안이 몇 건 왔나"가 아니라 "어느 매물에 왔나"이기 때문이다.
 */
const tabs = [['upcoming', '진행 중'], ['past', '지난 거래'], ['agents', '자동구매'], ['offers', '가격제안']] as const
type Tab = (typeof tabs)[number][0]

/** 탭은 URL이 정본이다 — 옛 `/my/offers` 링크가 `?tab=offers`로 들어온다. */
function useTab(): [Tab, (next: Tab) => void] {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const tab: Tab = requested === 'offers' ? 'offers' : requested === 'agents' ? 'agents' : requested === 'past' ? 'past' : 'upcoming'
  return [tab, (next) => setParams(next === 'upcoming' ? {} : { tab: next }, { replace: true })]
}

/**
 * 원본 `purchase-history` 5691. 두 번째 줄(`자동구매 감시 중`)은 주문이 아니라
 * ACTIVE 예약구매다 — `orders` + ACTIVE `agents`에서 파생하고 별도 원본을 만들지 않는다.
 * 상태 어휘는 고정이고, 화면에는 `orderStatusLabel` 매핑만 그린다 — 원시 enum은 내보내지 않는다.
 */
function MockPurchaseHistoryPage() {
  const { orders, agents, tickets } = useStore()
  // 탭은 URL이 정본이다 — 옛 `/my/offers` 링크가 `?tab=offers`로 들어온다.
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'all'
  const setTab = (next: string) => setParams(next === 'all' ? {} : { tab: next }, { replace: true })
  const [now] = useState(() => Date.now())

  const watching = agents.filter((a) => a.status === 'ACTIVE')
  const upcoming = orders.filter((o) => new Date(o.sessionStartsAt).getTime() >= now)
  const past = orders.filter((o) => new Date(o.sessionStartsAt).getTime() < now)
  const total = orders.length + watching.length
  useBackBarTitle(`구매 관리 (${total})`)

  const showOrders = tab === 'all' ? orders : tab === 'upcoming' ? upcoming : tab === 'past' ? past : []
  const showAgents = tab === 'all' || tab === 'upcoming' ? watching : []

  return (
    <div>
      <h1 className="sr-only">구매 관리</h1>
      <Link className="mb-3 inline-flex min-h-11 items-center font-bold text-brand-green" to="/my/reviews/write">확정 주문 · 거래 리뷰</Link>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'all', label: '전체', count: total },
          { id: 'upcoming', label: '진행 중', count: upcoming.length + watching.length },
          { id: 'past', label: '지난 거래', count: past.length },
          { id: 'agents', label: '자동구매' },
          { id: 'offers', label: '가격제안' },
        ]}
      />
      {/* 가격제안·자동구매 탭에서는 주문 목록을 아예 그리지 않는다. `&&`로 얹어만 두면 주문이
          0건이라 "아직 자동구매가 없습니다" 밑에 "이 조건의 구매 내역이 없어요"가 같이 떠
          빈 상태가 둘이 된다(실측). 아래 실제 API 경로는 이미 삼항으로 갈라 놓았다. */}
      {tab === 'offers' ? <OffersPage /> : tab === 'agents' ? <AgentListPage /> : <>
      <div className="grid gap-4 md:grid-cols-2">
        {showOrders.length === 0 && showAgents.length === 0 && (
          <EmptyNote action={{ label: '매물 둘러보기', to: '/' }}>이 조건의 구매 내역이 없어요</EmptyNote>
        )}
        {showOrders.map((order) => {
          const ticket = tickets.find((t) => t.id === order.ticketId)
          if (!ticket) return null
          return (
            <DealCard
              key={order.id}
              poster={ticket.poster}
              title={ticket.title}
              badge="KETIT 페이 보관"
              price={order.amount + order.deliveryFee}
              sub={`${order.paidAtLabel} 결제 · ${order.method}`}
              to={`/trade/${order.id}`}
              aside={
                <span className="text-xs font-bold text-brand-green">{orderStatusLabel[order.status]}</span>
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
            aside={
              <span className="text-xs font-bold text-brand-green">
                {agentStatusLabel[agent.status]}
              </span>
            }
          />
        ))}
      </div>
      {showAgents.length > 0 && (
        <p className="mt-3 px-1 text-xs leading-relaxed text-ink-secondary">
          예약구매 줄의 금액은 결제 금액이 아니라 희망 상한가예요. 아직 결제가 일어나지 않았습니다.
        </p>
      )}
      </>}
    </div>
  )
}

const orderStatusText: Record<BuyerOrderItem['status'], string> = {
  PAID: '양도 대기', TICKET_SENT: '양도 확인 대기', CONFIRMED: '구매 확정',
  REFUND_PENDING: '환불 진행 중', CANCELLED: '취소됨', DISPUTED: '분쟁 접수됨', REFUNDED: '환불 완료',
}

export function ApiOrderCard({ order }: { order: BuyerOrderItem }) {
  const startsAt = sessionAt(order.listing.sessionStartsAt)
  return <article className="grid gap-2 rounded-md bg-surface p-4 shadow-sm">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate font-bold">{order.listing.performanceTitle}</h2><p className="mt-1 text-xs text-ink-secondary">{startsAt}{order.listing.venueName ? ` · ${order.listing.venueName}` : ''}</p></div>
      <span className="shrink-0 rounded-pill bg-green-soft px-2 py-1 text-xs font-bold text-brand-green">{orderStatusText[order.status]}</span>
    </div>
    <div className="flex items-end justify-between gap-3"><p className="text-xs text-ink-secondary">{order.listing.seatGrade} · {order.quantity}매</p><strong className="text-lg">{order.totalAmount.toLocaleString('ko-KR')}원</strong></div>
    <div className={`mt-1 grid gap-2 ${order.status === 'CONFIRMED' ? 'grid-cols-2' : ''}`}>
      <Link className="inline-flex min-h-11 items-center justify-center rounded-md border border-line text-sm font-bold" to={`/trade/${order.id}`}>거래 상세</Link>
      {order.status === 'CONFIRMED' && <Link className="inline-flex min-h-11 items-center justify-center rounded-md bg-ink text-sm font-bold text-surface" to={`/trade/${order.id}/review`}>리뷰 작성</Link>}
    </div>
  </article>
}

function ApiPurchaseHistoryPage() {
  const { token } = useAuth()
  const [tab, setTab] = useTab()
  const [orders, setOrders] = useState<BuyerOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [retry, setRetry] = useState(0)
  const [now] = useState(() => Date.now())
  useBackBarTitle('구매 관리')

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (!active) return
      setLoading(true); setError(null)
      if (!token) { setError(new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')); setLoading(false); return }
      tradeApi.orders(token, { limit: 100 }).then((page) => { if (active) setOrders(page.items) }).catch((cause) => { if (active) setError(cause) }).finally(() => { if (active) setLoading(false) })
    })
    return () => { active = false }
  }, [token, retry])

  const shown = orders.filter((order) => tab === 'upcoming' ? new Date(order.listing.sessionStartsAt).getTime() >= now : new Date(order.listing.sessionStartsAt).getTime() < now)
  const reload = useCallback(() => setRetry((value) => value + 1), [])
  return <div>
    <h1 className="sr-only">구매 관리</h1>
    <Link className="mb-3 inline-flex min-h-11 items-center font-bold text-brand-green" to="/my/reviews/write">확정 주문 · 거래 리뷰</Link>
    <div className="mb-3 flex border-b border-line">
      {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-11 flex-1 border-b-2 text-sm font-semibold ${tab === id ? 'border-green-deep text-brand-green' : 'border-transparent text-ink-secondary'}`}>{label}</button>)}
    </div>
    {tab === 'offers' ? <OffersPage /> : tab === 'agents' ? <ApiAgentListPage /> : <>
      {loading && <LoadingState />}
      {!!error && <ErrorState error={error} action={<button className="min-h-11 rounded-md border border-line px-4 font-bold" onClick={reload}>다시 시도</button>} />}
      {!loading && !error && <div className="grid gap-3">{shown.length === 0 ? <EmptyNote action={{ label: '매물 둘러보기', to: '/' }}>이 조건의 구매 내역이 없어요</EmptyNote> : shown.map((order) => <ApiOrderCard key={order.id} order={order} />)}</div>}
    </>}
  </div>
}

export default function PurchaseHistoryPage() {
  return USE_MOCK_API ? <MockPurchaseHistoryPage /> : <ApiPurchaseHistoryPage />
}
