import { Link } from 'react-router'
import { agentStatusLabel, payModeLabel, won, type Agent } from '../../data/mockData'
import AgentStatus from './AgentStatus'

/** 원본 `.agent-card .open` — 카드 안 부수 행동은 전부 3차(연회색) 버튼이다. */
const cardAction =
  'flex min-h-[44px] flex-1 items-center justify-center rounded-md bg-soft px-3 text-xs font-extrabold text-ink transition-colors hover:bg-line'

/**
 * 원본 `.agent-card-stats`는 구매 방식 / 희망 상한 / 최근 탐지 3개뿐이고,
 * 일시정지 카드(원본 두 번째 카드)는 통계 칸 없이 `조건 수정` 하나만 갖는다.
 * 좌석 형태·신뢰점수·만료 조건은 조건에 저장은 되지만 검토 화면에만 나온다.
 */
export default function AgentCard({
  agent,
  open,
  onToggle,
}: {
  agent: Agent
  open: boolean
  onToggle: () => void
}) {
  const active = agent.status === 'ACTIVE'

  const stats: [string, string][] = [
    ['구매 방식', payModeLabel[agent.payMode]],
    ['희망 상한', won(agent.maxPrice)],
    ['최근 탐지', agent.lastSeen],
  ]

  // 3차(연회색) 행동 줄. 접힌 카드 안과 펼친 상태 아래에서 같은 부품을 쓴다.
  const actions = (
    <div className="flex gap-2">
      {active && (
        <button type="button" onClick={onToggle} aria-expanded={open} className={cardAction}>
          {open ? '진행 상태 닫기' : '진행 상태 보기'}
        </button>
      )}
      <Link to="/agents/new" className={cardAction}>
        조건 수정
      </Link>
    </div>
  )

  // 원본 agent-active는 별도 화면이다 — 요약 카드를 **교체**해야 하고 겹쳐 쌓지 않는다.
  // 일시정지된 예약구매는 `가동 중` 히어로를 그리지 않는다 — 카드가 실제 상태를 따른다.
  if (open && active) {
    return (
      <>
        <AgentStatus agent={agent} />
        {actions}
      </>
    )
  }

  return (
    <>
      <article className="rounded-lg border border-line bg-surface p-4 shadow-sm">
        {/* 원본 `.agent-card-head` — 48x72 포스터 | 공연명 + 조건 | 상태 pill */}
        <div className="flex items-center gap-3">
          <img
            src={agent.poster}
            alt=""
            width={48}
            height={72}
            className="h-[72px] w-12 shrink-0 rounded-md border border-line-subtle object-cover"
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-extrabold text-ink">{agent.title}</h3>
            <p className="mt-1 text-xs text-ink-secondary">
              {agent.sessionLabel} · {agent.conditionSummary}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-pill border px-2 py-1 text-xs font-extrabold ${
              active
                ? 'border-green-line bg-green-soft text-green-deep'
                : 'border-line bg-soft text-ink-secondary'
            }`}
          >
            {agentStatusLabel[agent.status]}
          </span>
        </div>

        {active && (
          <dl className="mt-3.5 grid grid-cols-3 border-t border-line-subtle pt-3">
            {stats.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-ink-secondary">{label}</dt>
                <dd className="mt-0.5 text-xs font-extrabold tabular-nums text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-3">{actions}</div>
      </article>
    </>
  )
}
