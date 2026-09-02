import { useState } from 'react'
import { Link } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'
import { MessageIcon, SlidersIcon } from '../AppShell/icons'

// 원본 `.agent-start` — 110px 2열, 좌측 정렬, 아이콘이 글자 **위**에 쌓인다.
const startCta =
  'flex min-h-[110px] flex-1 flex-col items-start justify-start rounded-lg border p-[15px] text-xs font-extrabold shadow-sm transition-colors md:min-h-[80px]'

export default function AgentListPage() {
  const { agents } = useStore()
  // 진행 상태는 카드 자리에서 펼친다. 한 번에 하나만 열려 주 행동도 하나로 남는다.
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    // 원본에 데스크톱 대응이 없는 화면 — 모바일 흐름을 그대로 가운데 둔다.
    <div className="mx-auto flex max-w-[640px] flex-col gap-3">
      {/* 원본 agent-home은 타이틀 바(`예약 구매`)와 별개로 본문 헤드라인을 갖는다. */}
      <h1 className="mb-2 text-2xl font-black tracking-[-0.04em] text-ink">
        티켓 맞춤 예약구매
      </h1>
      <div className="mb-3 flex gap-2.5">
        <Link
          to="/agents/new/chat"
          className={`${startCta} border-ink bg-ink text-surface hover:bg-ink-secondary`}
        >
          <MessageIcon className="mb-4 h-[22px] w-[22px]" />
          대화로 조건 설정
        </Link>
        <Link
          to="/agents/new"
          className={`${startCta} border-line bg-surface text-ink hover:border-ink`}
        >
          <SlidersIcon className="mb-4 h-[22px] w-[22px]" />
          조건 직접 입력
        </Link>
      </div>
      <h2 className="text-sm font-extrabold text-ink">
        진행 중인 예약구매 ({agents.length}건)
      </h2>
      {agents.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-ink-secondary">
          등록된 예약구매 조건이 없어요.
        </p>
      ) : (
        agents.map((agent) => (
          <AgentCard
            key={agent.id}
            agent={agent}
            open={openId === agent.id}
            onToggle={() => setOpenId((prev) => (prev === agent.id ? null : agent.id))}
          />
        ))
      )}
    </div>
  )
}
