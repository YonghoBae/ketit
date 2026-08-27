import { useNavigate } from 'react-router'
import { useStore } from '../data/store'
import AgentForm from '../features/agents/AgentForm'

export default function AgentCreatePage() {
  const { addAgent } = useStore()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      {/* 모바일에서는 백바가 같은 제목을 이미 보여준다 (AppShell chromeByRoute). */}
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">예약구매 조건 설정</h1>
      <div>
        <strong className="text-base font-bold text-ink">
          원하는 티켓의 상세 조건을 설정해주세요
        </strong>
        <p className="mt-1 text-sm text-ink-secondary">
          설정한 조건을 100% 충족하는 티켓이 등록되면 선착순 자동 결제 또는 알림으로 즉시
          매칭돼요.
        </p>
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
