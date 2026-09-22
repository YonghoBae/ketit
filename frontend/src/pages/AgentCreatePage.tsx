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
    <div className="flex flex-col gap-5">
      <AgentForm
        onSubmit={(draft) => {
          addAgent(draft)
          // 등록을 마친 폼은 히스토리에서 뺀다. 뒤로 눌러 되돌아가면 같은 것을 또 만든다.
          // 목록은 구매 관리의 자동구매 탭에 산다 — /agents는 등록 전용이다.
          navigate('/my/purchases?tab=agents', { replace: true })
        }}
      />
    </div>
  )
}
