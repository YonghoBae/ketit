import { Link } from 'react-router'
import { won, type Agent } from '../../data/mockData'

const cardAction =
  'flex min-h-[44px] flex-1 items-center justify-center rounded-sm px-3 text-sm font-bold transition-colors'

const payModeLabel = {
  AUTO_PAY: '자동 결제 (AUTO_PAY)',
  NOTIFY_ONLY: '알림 전용 (NOTIFY_ONLY)',
} as const

export default function AgentCard({ agent }: { agent: Agent }) {
  const active = agent.status === 'ACTIVE'

  return (
    <article className="flex flex-col gap-3 rounded-md bg-surface p-4 shadow-sm">
      <div className="flex gap-4">
      <img
        src={agent.poster}
        alt=""
        width={72}
        height={99}
        className="h-[99px] w-[72px] shrink-0 rounded-sm object-cover"
      />
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-ink">{agent.title}</h3>
          <span
            className={`shrink-0 rounded-pill px-2 py-0.5 text-xs font-semibold ${
              active ? 'bg-green-soft text-green-deep' : 'bg-soft text-ink-secondary'
            }`}
          >
            {active ? '매칭 대기' : '일시정지'}
          </span>
        </div>
        <p className="text-sm text-ink-secondary">
          <span>{agent.sessionLabel}</span>
          {' · '}
          <span>{agent.conditionSummary}</span>
        </p>
        <dl className="mt-auto flex flex-wrap gap-x-5 gap-y-1 text-xs">
          <div className="flex gap-1.5">
            <dt className="text-ink-secondary">구매 방식</dt>
            <dd className="font-semibold text-ink">{payModeLabel[agent.payMode]}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-ink-secondary">희망 상한</dt>
            <dd className="font-semibold text-ink">{won(agent.maxPrice)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-ink-secondary">최근 탐지</dt>
            <dd className="font-semibold text-ink">{agent.lastSeen}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-ink-secondary">좌석 형태</dt>
            <dd className="font-semibold text-ink">{agent.seatTypeLabel}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-ink-secondary">최소 신뢰점수</dt>
            <dd className="font-semibold text-ink">{agent.trustScore}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-ink-secondary">예약 만료</dt>
            <dd className="font-semibold text-ink">{agent.expiry}</dd>
          </div>
        </dl>
      </div>
      </div>
      <div className="flex gap-2">
        <Link to="/my" className={`${cardAction} bg-green-deep text-surface hover:bg-green`}>
          진행 상태 보기
        </Link>
        <Link to="/agents/new" className={`${cardAction} bg-soft text-ink hover:bg-line`}>
          조건 수정
        </Link>
      </div>
    </article>
  )
}
