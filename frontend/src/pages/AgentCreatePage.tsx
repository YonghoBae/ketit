import { useNavigate } from 'react-router'
import { useStore } from '../data/store'
import AgentForm from '../features/agents/AgentForm'

export default function AgentCreatePage() {
  const { addAgent } = useStore()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">예약구매 조건 설정</h1>
        <p className="mt-1 text-sm text-ink-secondary">원하는 티켓의 상세 조건을 설정해주세요.</p>
      </div>
      <AgentForm
        onSubmit={(draft) => {
          addAgent(draft)
          navigate('/agents')
        }}
      />
    </div>
  )
}
