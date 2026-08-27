import { Link, Navigate, useParams } from 'react-router'
import { CheckCircleIcon, CheckIcon } from '../AppShell/icons'
import {
  agentMatchCopy,
  agentMatches,
  discountPct,
  paymentMethodLabel,
  sellersByTicket,
  sessionBoards,
  sessionShowtime,
  won,
} from '../data/mockData'
import { useStore } from '../data/store'

/**
 * 원본 agent-match (4554). `AUTO_PAY`는 결제가 이미 승인된 화면이고
 * `NOTIFY_ONLY`는 결제 링크를 제시하는 화면이다 — 분기 근거는 `agent.payMode`다.
 * 알림전용 예약구매에서 결제를 완료로 표시하지 않는다.
 */
export default function AgentMatchPage() {
  const { agentId } = useParams()
  const { agents, orders, getTicket } = useStore()
  const agent = agents.find((a) => a.id === agentId)
  const match = agentMatches.find((m) => m.agentId === agentId)
  const ticket = match && getTicket(match.ticketId)

  if (!agent || !match || !ticket) return <Navigate to="/agents" replace />

  const autoPay = agent.payMode === 'AUTO_PAY'
  const session = sessionBoards[ticket.id]?.sessions.find((s) => s.id === match.sessionId)
  const seller = sellersByTicket[ticket.id]
  const discount = discountPct(ticket.listPrice, match.pricePerTicket)
  // 자동결제 완료 내역은 실제로 만들어진 주문이 있을 때만 가리킨다.
  const paidOrder = autoPay
    ? orders.find((o) => o.ticketId === ticket.id && o.status !== 'CANCELLED')
    : undefined

  const checks: [string, string][] = [
    ['선택 회차', session ? sessionShowtime(session) : ticket.dateLabel],
    ['좌석 정보', match.seatLabel],
    [
      '정가 대비',
      `${won(ticket.listPrice)} → ${won(match.pricePerTicket)} (${discount}%↓)`,
    ],
    [
      '판매자 신뢰',
      seller
        ? `${seller.verified ? '휴대전화 인증 · ' : ''}★ ${seller.trustScore}점 (${seller.tradeCount}건 거래)`
        : '판매자 정보 없음',
    ],
    ['양도 방식', match.deliveryLabel],
  ]

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">
        예약구매 매칭 완료
      </h1>

      {/* 원본 `.match-alert` */}
      <section className="flex gap-3 rounded-md border border-green-line bg-green-soft p-4">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-pill bg-green-deep text-surface"
        >
          <CheckIcon className="size-5" />
        </span>
        <div>
          <strong className="text-sm font-bold text-ink">{agentMatchCopy.title}</strong>
          <p className="mt-1 text-xs leading-relaxed text-ink">
            {autoPay
              ? agentMatchCopy.body
              : '공연·회차·지정석 연석·가격·판매자 신뢰 조건을 모두 만족해요. 알림전용 예약구매라 결제는 아직 승인되지 않았어요.'}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          {/* 원본 `.match-product` */}
          <section className="flex gap-3 rounded-md bg-surface p-4">
            <img
              src={ticket.poster}
              alt=""
              width={320}
              height={440}
              className="aspect-[2/3] w-16 shrink-0 rounded-sm object-cover"
            />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink">{ticket.title}</h2>
              <p className="mt-1 text-lg font-extrabold text-ink">
                {won(match.pricePerTicket)} / 매
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                정가 {won(ticket.listPrice)} 대비 {won(ticket.listPrice - match.pricePerTicket)}{' '}
                할인 · 상한가 {won(agent.maxPrice)} 충족
              </p>
            </div>
          </section>

          {/* 원본 `.checks` */}
          <dl className="flex flex-col gap-3 rounded-md bg-surface p-4">
            {checks.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4">
                <dt className="flex items-center gap-1.5 text-sm text-ink-secondary">
                  <CheckCircleIcon className="size-4 shrink-0 text-green-deep" />
                  {label}
                </dt>
                <dd className="text-right text-sm font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* 원본 `.auto-pay` */}
        <aside className="flex h-fit flex-col gap-2 rounded-md bg-surface p-5">
          <p className="text-xs text-ink-secondary">
            {autoPay ? '자동 결제 승인 금액 (1매 기준)' : '결제 예정 금액 (1매 기준)'}
          </p>
          <p className="text-[28px] font-extrabold tracking-[-0.04em] tabular-nums text-ink">
            {won(match.pricePerTicket)}
          </p>
          <p className="text-xs leading-relaxed text-ink-secondary">
            티켓 {won(match.pricePerTicket)} + 플랫폼 수수료 0원.{' '}
            {autoPay
              ? `${paymentMethodLabel} 정기결제 카드로 즉시 승인돼요.`
              : '알림전용이라 결제는 직접 승인해야 진행돼요.'}
          </p>
          <p className="rounded-md bg-soft px-3 py-2 text-xs font-semibold text-ink">
            {match.progressLabel}
          </p>
          {autoPay ? (
            paidOrder && (
              <Link
                to={`/trade/${paidOrder.id}`}
                className="flex min-h-[52px] items-center justify-center rounded-md bg-green-deep text-base font-bold text-surface transition-colors hover:bg-green"
              >
                {agentMatchCopy.autoPayCta}
              </Link>
            )
          ) : (
            <Link
              to={`/checkout/${ticket.id}`}
              className="flex min-h-[52px] items-center justify-center rounded-md bg-green-deep text-base font-bold text-surface transition-colors hover:bg-green"
            >
              {agentMatchCopy.notifyOnlyCta}
            </Link>
          )}
        </aside>
      </div>
    </div>
  )
}
