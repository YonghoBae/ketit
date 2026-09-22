import { useStore } from '../data/store'
import AgentCard from '../features/agents/AgentCard'
import { EmptyNote } from '../features/my/ui'

/**
 * 구매 관리 안의 `자동구매` 탭이 얹는 목록 조각이다. 등록은 하단 탭(`/agents`)의 몫이라
 * 자기 제목·등록 버튼은 그리지 않는다 — `ApiAgentListPage`가 구매 관리에 들어가며 같은
 * 이유로 지웠던 것과 같다(ac5ece5f).
 */
export default function AgentListPage() {
  const { agents } = useStore()

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-base font-semibold text-ink">
        진행 중인 자동구매 ({agents.length}건)
      </h2>
      {agents.length === 0 ? (
        <EmptyNote hint="조건을 설정하면 KETIT이 대신 찾아요." action={{ label: '자동구매 등록하기', to: '/agents' }}>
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
