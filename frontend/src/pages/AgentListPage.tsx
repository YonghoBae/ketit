import { useSearchParams } from 'react-router'
import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'
import { EmptyNote, TabBar } from '../features/my/ui'

export default function AgentListPage() {
  const { agents } = useStore()
  const [params, setParams] = useSearchParams()
  const ended = params.get('sub') === 'ended'
  // 일시정지는 다시 켤 수 있는 진행 중 상태다 — 멈춘 순간 진행 중 탭에서 사라지면 안 된다.
  const shown = agents.filter(agent => ended !== (agent.status === 'ACTIVE' || agent.status === 'PAUSED'))

  return (
    <div className="flex flex-col gap-5">
      <TabBar active={ended ? 'ended' : 'running'} onSelect={next => setParams(next === 'ended' ? { sub: 'ended' } : {}, { replace: true })}
        tabs={[{ id: 'running', label: '진행 중' }, { id: 'ended', label: '이전 기록' }]} />
      {shown.length === 0 ? (
        <EmptyNote hint="조건을 설정하면 KETIT이 대신 찾아요." action={{ label: '자동구매 등록하기', to: '/agents/new' }}>
          등록된 자동구매 조건이 없어요
        </EmptyNote>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {shown.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  )
}
