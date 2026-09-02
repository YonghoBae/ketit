import { Link } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'
import { EmptyNote } from '../features/my/ui'
import { MessageIcon, SlidersIcon } from '../AppShell/icons'

// 원본 `.agent-start`는 110px 2열이다. 데스크톱(≥768px) 렌더는 종전 64px 그대로.
const startCta =
  'flex min-h-[110px] flex-1 flex-col items-center justify-center gap-1.5 rounded-md border px-4 py-3 font-bold transition-colors md:min-h-[64px] md:gap-1'

export default function AgentListPage() {
  const { agents } = useStore()

  return (
    <div className="flex flex-col gap-5">
      {/* 원본 agent-home은 타이틀 바(`예약 구매`)와 별개로 본문 헤드라인을 갖는다. */}
      <h1 className="text-xl font-bold text-ink md:text-2xl">티켓 맞춤 예약구매</h1>
      <p className="text-sm text-ink-secondary">
        조건에 맞는 매물이 등록되면 GETIT이 대신 찾아 알려주거나 자동으로 결제해요.
      </p>
      <div className="flex gap-2">
        <Link
          to="/agents/new/chat"
          className={`${startCta} border-ink bg-ink text-base text-surface shadow-sm transition-opacity hover:opacity-90 md:text-sm md:shadow-none`}
        >
          <MessageIcon className="h-6 w-6 md:h-5 md:w-5" />
          대화로 조건 설정
        </Link>
        <Link
          to="/agents/new"
          className={`${startCta} border-line bg-surface text-sm text-ink hover:border-green`}
        >
          <SlidersIcon className="h-6 w-6 md:h-5 md:w-5" />
          조건 직접 입력
        </Link>
      </div>
      <h2 className="text-base font-semibold text-ink">
        진행 중인 예약구매 ({agents.length}건)
      </h2>
      {agents.length === 0 ? (
        <EmptyNote hint="위에서 조건을 설정하면 GETIT이 대신 찾아요.">
          등록된 예약구매 조건이 없어요
        </EmptyNote>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  )
}
