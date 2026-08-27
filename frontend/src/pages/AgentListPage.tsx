import { Link } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'
import { MessageIcon, SlidersIcon } from '../AppShell/icons'

const startCta =
  'flex min-h-[64px] flex-1 flex-col items-center justify-center gap-1 rounded-md border px-4 py-3 text-sm font-bold transition-colors'

export default function AgentListPage() {
  const { agents } = useStore()

  return (
    <div className="flex flex-col gap-5">
      {/* 모바일에서는 타이틀 바가 같은 제목을 이미 보여준다 (AppShell chromeByRoute). */}
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">예약구매</h1>
      <p className="text-sm text-ink-secondary">
        조건에 맞는 매물이 등록되면 GETIT이 대신 찾아 알려주거나 자동으로 결제해요.
      </p>
      <div className="flex gap-2">
        <Link
          to="/chat"
          className={`${startCta} border-green-deep bg-green-deep text-surface hover:bg-green`}
        >
          <MessageIcon className="h-5 w-5" />
          대화로 조건 설정
        </Link>
        <Link
          to="/agents/new"
          className={`${startCta} border-line bg-surface text-ink hover:border-green`}
        >
          <SlidersIcon className="h-5 w-5" />
          조건 직접 입력
        </Link>
      </div>
      <h2 className="text-sm font-semibold text-ink">
        진행 중인 예약구매 ({agents.length}건)
      </h2>
      {agents.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-ink-secondary">
          등록된 예약구매 조건이 없어요.
        </p>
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
