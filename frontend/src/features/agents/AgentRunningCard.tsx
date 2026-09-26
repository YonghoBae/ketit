import { useState } from 'react'
import type { PerformanceSummary } from '../../api/types'
import type { AutomaticPurchase } from '../../api/commerce'
import PosterImage from '../common/PosterImage'
import Button from '../common/Button'
import { recordAt, remaining } from '../common/datetime'
import { StatusPill, cardClass } from '../my/ui'
import AgentConditionSheet from './AgentConditionSheet'
import { conditionChips } from './agentConditions'
import { extensionBlockedMessages, planExtension } from './agentExtension'

const chipClass = 'rounded-pill bg-soft px-2 py-0.5 text-[11.5px] font-bold text-ink-secondary'
const leadChipClass = 'rounded-pill bg-soft px-2 py-0.5 text-[11.5px] font-extrabold text-ink tabular-nums'

/** 카드에 직접 싣는 칩 수. 넘치면 `+N`으로 접고 전체는 시트가 맡는다. */
const VISIBLE_CHIPS = 5

/**
 * 진행 중인 자동구매 한 건.
 *
 * <p><b>카드 본문이 버튼이고 액션 줄은 그 옆이다.</b> 안에 넣으면 `<button>` 중첩이라
 * 브라우저가 렌더를 고쳐 버린다. 옆에 두면 중첩이 아니고 44px 터치 영역·키보드·포커스가
 * 그대로 따라온다(설계 §3.2).
 */
export default function AgentRunningCard({
  agent, title, eventInfo, performance, sessionStartsAt, finalSessionStartsAt, posterUrl, now, busy, onExtend, onCancel,
}: {
  agent: AutomaticPurchase
  title: string
  eventInfo?: string
  performance?: Pick<PerformanceSummary, 'posterUrl' | 'venueName' | 'startsOn' | 'endsOn'>
  sessionStartsAt?: string | null
  /** 공연 마지막 회차 시작 시각. 연장 상한이며 모르면 24시간만 본다(AP-REG-003). */
  finalSessionStartsAt?: string | null
  posterUrl: string | null
  /** 목록이 1분마다 올려 주는 시각. 카드마다 타이머를 두지 않는다. */
  now: number
  busy: boolean
  onExtend: () => void
  onCancel: () => void
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const chips = conditionChips(agent, sessionStartsAt)
  const active = agent.status === 'ACTIVE'
  // 매칭이 끝난 PAYMENT_PENDING은 만료를 세어 봐야 의미가 없다 — `결제 확인 중` 옆에
  // `만료됨`이 붙어 모순처럼 읽힌다. 종결 카드와 같이 등록 시각을 보여 준다.
  const left = active ? remaining(agent.expiresAt, now) : null
  const extension = active ? planExtension(agent.expiresAt, now, finalSessionStartsAt) : null

  return (
    <article className={`${cardClass} grid min-w-0 grid-cols-1 gap-3`}>
      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${title} 자동구매 조건 보기`}
        className="grid w-full gap-3 rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-green-strong focus-visible:outline-offset-4"
      >
        <div className="flex min-w-0 gap-3">
          <PosterImage src={posterUrl} width={72} height={99} className="h-[99px] w-[72px] shrink-0 rounded-sm object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><h3 className="line-clamp-2 text-base font-bold text-ink [overflow-wrap:anywhere]">{title}</h3>{eventInfo && <p className="mt-1 truncate text-xs text-ink-secondary">{eventInfo}</p>}</div>
              <StatusPill on={active}>{active ? '매칭 대기' : '결제 확인 중'}</StatusPill>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chips.slice(0, VISIBLE_CHIPS).map((chip, index) => (
                <span key={chip} className={index < 2 ? leadChipClass : chipClass}>{chip}</span>
              ))}
              {chips.length > VISIBLE_CHIPS && (
                <span className="rounded-pill border border-dashed border-line px-2 py-0.5 text-[11.5px] font-extrabold text-muted2">
                  +{chips.length - VISIBLE_CHIPS}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2 border-t border-line-subtle pt-2.5">
              <span className={`text-sm font-extrabold tabular-nums ${left?.urgent ? 'text-orange-700' : 'text-ink'}`}>
                {left ? left.text : `${recordAt(agent.createdAt)} 등록`}
              </span>
              <span className="text-[11.5px] font-bold text-muted2">조건 전체 ›</span>
            </div>
          </div>
        </div>
      </button>
      {active ? (
        <div className="grid gap-2">
          <div className="flex gap-2">
            <Button variant="secondary" disabled={busy || !extension?.ok} aria-label={`${title} 1시간 연장`}
              aria-describedby={`agent-${agent.id}-extend-note`} onClick={onExtend}>1시간 연장</Button>
            <Button variant="danger" disabled={busy} aria-label={`${title} 자동구매 취소`} onClick={onCancel}>
              자동구매 취소
            </Button>
          </div>
          {/* 연장은 created_at을 지금으로 바꿔 대기 순서를 맨 뒤로 보낸다(AP-REG-004). 모르고 누르면
              먼저 걸어 둔 자리를 잃는다. 더 늘릴 수 없으면 그 이유가 이 줄을 대신한다. */}
          <p id={`agent-${agent.id}-extend-note`} className="text-xs text-ink-secondary">
            {extension && !extension.ok
              ? extensionBlockedMessages[extension.reason]
              : '연장하면 같은 조건을 기다리는 다른 자동구매보다 순서가 뒤로 밀려요.'}
          </p>
        </div>
      ) : (
        <p className="text-xs text-ink-secondary">결제 결과가 나올 때까지 조건을 바꿀 수 없어요.</p>
      )}
      <AgentConditionSheet
        open={sheetOpen}
        agent={agent}
        title={title}
        eventInfo={eventInfo}
        performance={performance}
        sessionStartsAt={sessionStartsAt}
        expiresLabel={recordAt(agent.expiresAt)}
        onClose={() => setSheetOpen(false)}
      />
    </article>
  )
}
