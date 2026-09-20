import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  agentChatIntro,
  agentChatScript,
  agentFormOptions,
  won,
  type AgentDraft,
} from '../data/mockData'
import { useStore } from '../data/store'
import Bubble from '../features/chat/Bubble'
import ChatComposer from '../features/chat/ChatComposer'
import { parseCondition, type Condition } from '../features/chat/parseCondition'
import { cardClass } from '../features/my/ui'

/**
 * 원본 agent-chat (4280) · agent-chat-new (4308). 대화로 자동구매 조건을 만든다.
 *
 * `/agents/:agentId/chat`은 이미 정리된 조건의 대화 기록이라 원본대로 조건 확인
 * 화면(`/agents/new`)으로 넘긴다. `/agents/new/chat`은 여기서 조건 요약을 확정해
 * `addAgent`를 부른다 — 폼 프리필은 `AgentForm`을 고쳐야 하는데 그 파일은 이 웨이브
 * 소유가 아니고, 요약 확정 쪽이 검증 메시지도 그대로 재사용할 수 있다.
 */

/** 대화에서 정해지지 않은 항목의 기본값. 자동 결제는 기본값으로 켜지 않는다. */
const defaults = {
  sessions: [] as string[],
  quantityLabel: '1매',
  seatType: agentFormOptions.seatTypes[0],
  seatGrade: agentFormOptions.seatGrades[2],
  requireAdjacent: false,
  reviewScore: agentFormOptions.reviewScores[0],
  expiry: agentFormOptions.expiries[2],
  payMode: 'NOTIFY_ONLY',
} satisfies Omit<AgentDraft, 'title' | 'maxPrice'>

type Turn = { id: string; from: 'me' | 'peer'; text: string; chips?: string[] }

export default function AgentChatPage() {
  const { agentId } = useParams()
  const { addAgent } = useStore()
  const navigate = useNavigate()

  const [turns, setTurns] = useState<Turn[]>([])
  const [condition, setCondition] = useState<Condition | null>(null)
  const [error, setError] = useState('')

  const scripted: Turn[] = agentId
    ? agentChatScript.map((t) => ({
        id: t.id,
        from: t.from === 'bot' ? 'peer' : 'me',
        text: t.text,
        chips: t.chips,
      }))
    : [{ id: 'intro', from: 'peer', text: `${agentChatIntro.greeting}\n${agentChatIntro.body}`, chips: agentChatIntro.suggestions }]

  function say(text: string) {
    setTurns((prev) => [...prev, { id: `turn-${prev.length + 1}`, from: 'me', text }])
    if (agentId) return
    const parsed = parseCondition(text)
    if (!parsed.title) {
      setError('공연명을 입력해주세요.')
      setCondition(null)
      return
    }
    if (!Number.isFinite(parsed.maxPrice) || parsed.maxPrice <= 0) {
      setError('상한가를 1원 이상으로 입력해주세요.')
      setCondition(null)
      return
    }
    setError('')
    setCondition(parsed)
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">자동구매 조건 대화</h1>

      <div className="flex flex-col gap-3">
        {[...scripted, ...turns].map((turn) => (
          <div key={turn.id} className="flex flex-col gap-2">
            <Bubble from={turn.from}>
              <span className="whitespace-pre-line">{turn.text}</span>
            </Bubble>
            {turn.chips && (
              <div className="flex flex-wrap gap-2">
                {turn.chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => say(chip)}
                    className="min-h-[44px] rounded-pill border border-line bg-surface px-3.5 text-xs font-bold text-ink-secondary hover:border-green"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          {error}
        </p>
      )}

      {condition && (
        <section className={`${cardClass} flex flex-col gap-2`}>
          <h2 className="text-base font-bold text-ink">이 조건으로 자동구매를 등록할까요?</h2>
          <dl className="flex flex-col gap-1 text-sm">
            <div className="flex justify-between gap-4 border-t border-line-subtle pt-2">
              <dt className="text-ink-secondary">공연명</dt>
              <dd className="font-bold text-ink">{condition.title}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line-subtle pt-2">
              <dt className="text-ink-secondary">최대 희망 단가</dt>
              <dd className="font-bold text-ink">{won(condition.maxPrice)} 이하</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line-subtle pt-2">
              <dt className="text-ink-secondary">희망 회차</dt>
              <dd className="font-bold text-ink">전체 회차</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line-subtle pt-2">
              <dt className="text-ink-secondary">구매 수량</dt>
              <dd className="font-bold text-ink">{defaults.quantityLabel}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line-subtle pt-2">
              <dt className="text-ink-secondary">구매 방식</dt>
              <dd className="font-bold text-ink">알림 전용</dd>
            </div>
          </dl>
          <p className="text-xs text-ink-secondary">
            대화에서 정하지 않은 회차·좌석·신뢰점수는 기본값으로 등록돼요. 세부 조건은{' '}
            <Link to="/agents/new" className="font-bold text-brand-green underline">
              조건 직접 입력
            </Link>
            에서 정할 수 있어요.
          </p>
          <button
            type="button"
            onClick={() => {
              addAgent({ ...defaults, title: condition.title, maxPrice: condition.maxPrice })
              // 등록을 마친 대화는 히스토리에서 뺀다. 뒤로 눌러 되돌아가면 또 등록된다.
              navigate('/agents', { replace: true })
            }}
            className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface hover:opacity-90"
          >
            이 조건으로 자동구매 등록하기
          </button>
        </section>
      )}

      <ChatComposer
        label="조건 입력"
        placeholder={agentId ? '추가 조건을 입력해보세요' : agentChatIntro.placeholder}
        onSend={say}
      >
        {agentId && (
          <Link
            to="/agents/new"
            className="flex min-h-[50px] items-center justify-center rounded-md bg-ink text-sm font-extrabold text-surface"
          >
            {agentChatIntro.confirmLabel}
          </Link>
        )}
      </ChatComposer>
    </div>
  )
}
