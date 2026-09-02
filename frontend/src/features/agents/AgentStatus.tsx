import { Link } from 'react-router'
import { agentMatches, payModeLabel, won, type Agent } from '../../data/mockData'
import { useStore } from '../../data/store'
import { CheckIcon } from '../../AppShell/icons'
import { StepIcon } from '../../ui'
import { agentActivity } from './agentActivity'

/** 원본 `#x` 심볼. 걸러낸 탐지 행에만 쓰여 여기 둔다. */
function XIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  )
}

/**
 * 원본 agent-active (4508). 별도 라우트가 아니라 `/agents` 카드 아래에서 펼쳐진다
 * — 라우트를 늘리려면 App.tsx를 건드려야 하는데 이 웨이브 소유가 아니고,
 * 제자리 확장이면 하단 탭도 예약구매에 그대로 머문다.
 */
export default function AgentStatus({ agent }: { agent: Agent }) {
  const { pauseAgent } = useStore()
  const activity = agentActivity[agent.id] ?? []
  const match = agentMatches.find((m) => m.agentId === agent.id)

  return (
    <>
      {/* 원본 `.active-hero` — ink 강조 카드 */}
      <section className="rounded-lg bg-ink p-[18px] text-surface shadow-md">
        {/* 원본 `.active-top` — 좌측 맥박 상태, 우측 `일시정지` 행동 버튼 */}
        <div className="mb-[18px] flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-green">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-pill bg-green ring-4 ring-green/20"
            />
            가동 중 · 조건 매칭 대기 중
          </p>
          <button
            type="button"
            onClick={() => pauseAgent(agent.id)}
            className="-my-2 min-h-[44px] shrink-0 rounded-pill border border-ink-secondary bg-surface/10 px-3.5 text-[11px] font-extrabold text-surface"
          >
            일시정지
          </button>
        </div>
        <h3 className="text-base font-extrabold tracking-[-0.03em]">{agent.title}</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-line">
          {agent.sessionLabel} 회차 · {agent.conditionSummary} · 판매자 {agent.trustScore}
        </p>
        {/* 원본 `.active-summary` — 2열, 레이블 위 / 값 아래 */}
        <dl className="mt-4 grid grid-cols-2 border-t border-ink-secondary pt-3.5">
          <div>
            <dt className="text-xs text-line">구매 방식</dt>
            <dd className="mt-1 text-sm font-extrabold text-surface">
              {payModeLabel[agent.payMode]}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-line">상한 단가</dt>
            <dd className="mt-1 text-sm font-extrabold tabular-nums text-surface">
              {won(agent.maxPrice)}
            </dd>
          </div>
        </dl>
      </section>

      {/* 원본 `.activity-title` — 카드 밖, 바탕 위 섹션 제목 */}
      <h3 className="text-sm font-extrabold text-ink">최근 실시간 탐지 활동</h3>
      <div className="rounded-md border border-line bg-surface px-4 shadow-sm">
        {activity.length === 0 ? (
          <p className="py-3.5 text-xs text-ink-secondary">
            아직 조건에 걸린 매물이 없어요. 새 매물이 등록되면 여기에 쌓여요.
          </p>
        ) : (
          activity.map((row, i) => (
            <div
              key={row.id}
              className={`flex items-start gap-2.5 py-3.5 ${
                i < activity.length - 1 ? 'border-b border-line' : ''
              }`}
            >
              <StepIcon done={row.matched}>
                {row.matched ? <CheckIcon /> : <XIcon />}
              </StepIcon>
              <div className="min-w-0 flex-1">
                <strong className="block text-xs font-extrabold text-ink">{row.title}</strong>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">{row.detail}</p>
              </div>
              <time className="shrink-0 text-xs text-ink-secondary">{row.time}</time>
            </div>
          ))
        )}
      </div>

      {match && (
        <Link
          to={`/agents/${agent.id}/match`}
          className="flex min-h-[48px] items-center justify-center rounded-md bg-ink text-sm font-extrabold text-surface shadow-[0_4px_14px_rgba(17,20,18,0.22)] transition-colors hover:bg-ink-secondary"
        >
          조건 충족 매칭 결과 확인
        </Link>
      )}
    </>
  )
}
