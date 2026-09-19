import { Link } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'
import { EmptyNote } from '../features/my/ui'
import { MessageIcon, SlidersIcon } from '../AppShell/icons'

const startCta =
  'flex min-h-14 flex-1 items-center justify-center gap-2 rounded-md border px-3 py-3 text-sm font-extrabold transition-colors active:scale-[0.99]'

export default function AgentListPage() {
  const { agents } = useStore()

  return (
    <div className="flex flex-col gap-5">
      {/* 원본 agent-home은 타이틀 바(`자동구매`)와 별개로 본문 헤드라인을 갖는다. */}
      <h1 className="sr-only">티켓 맞춤 자동구매</h1>
      <div className="flex gap-2">
        <Link
          to="/agents/new/chat"
          className={`${startCta} border-brand-green bg-brand-green text-white shadow-[0_6px_16px_rgb(116_209_153/0.24)] hover:bg-brand-green/90`}
        >
          <MessageIcon className="size-5" />
          대화로 조건 설정
        </Link>
        <Link
          to="/agents/new"
          className={`${startCta} border-brand-green-line bg-surface text-brand-green-strong hover:bg-brand-green-soft`}
        >
          <SlidersIcon className="size-5" />
          조건 직접 입력
        </Link>
      </div>
      <h2 className="text-base font-semibold text-ink">
        진행 중인 자동구매 ({agents.length}건)
      </h2>
      {agents.length === 0 ? (
        <EmptyNote hint="위에서 조건을 설정하면 KETIT이 대신 찾아요.">
          등록된 자동구매 조건이 없어요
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
