import { Link } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'

export default function AgentListPage() {
  const { agents } = useStore()

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">예약구매</h1>
        <Link
          to="/agents/new"
          className="flex min-h-[44px] items-center rounded-md bg-green-deep px-5 text-sm font-bold text-surface transition-colors hover:bg-green"
        >
          조건 직접 입력
        </Link>
      </div>
      <p className="text-sm text-ink-secondary">
        조건에 맞는 매물이 등록되면 GETIT이 대신 찾아 알려주거나 자동으로 결제해요.
      </p>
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
