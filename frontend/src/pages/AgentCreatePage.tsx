import { useNavigate } from 'react-router'
import { useStore } from '../data/store'
import AgentForm from '../features/agents/AgentForm'

/**
 * 설정 단계와 검토 단계는 원본에서 별개 화면(agent-form-create / agent-review)이다.
 * 제목·인트로도 단계마다 다르므로 `AgentForm`이 통째로 갈아끼운다.
 */
export default function AgentCreatePage() {
  const { addAgent } = useStore()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      <AgentForm
        onSubmit={(draft) => {
          addAgent(draft)
          navigate('/agents')
        }}
      />
    </div>
  )
}
