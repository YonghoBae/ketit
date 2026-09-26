import { useLocation, useNavigate } from 'react-router'
import type { ReactNode } from 'react'
import Modal from '../features/common/Modal'
import { leaveFormDelta } from '../features/common/formStepHistory'

/**
 * 라우트 하나를 화면이 아니라 아래에서 올라오는 시트로 그린다(당근·번개장터의 글쓰기).
 *
 * <p>**주소는 그대로 둔다.** 앱에는 주소창이 없어 "뒤로가기 = 닫기"가 공짜지만 웹에서는
 * 시트가 히스토리를 한 칸 차지해야 그렇게 된다. 순수 모달로 만들면 시트를 열어 둔 채
 * 뒤로가기를 누른 사람이 KETIT 밖으로 나가고, 새로고침하면 시트가 사라지며, 링크 공유도
 * 죽는다. 라우트로 두면 넷 다 앱과 똑같이 동작한다.
 *
 * <p>닫기는 히스토리를 한 칸 되감는다 — 어디서 들어왔든 그 화면으로 돌아간다. 링크로 바로
 * 들어와 되감을 곳이 없으면(`key === 'default'`, 라우터가 첫 진입에만 주는 값) 홈으로 보낸다.
 * `navigate(-1)`을 그냥 부르면 그 경우 사이트 밖으로 나간다. 단계형 폼(판매 등록)은 단계마다
 * 같은 주소로 한 칸씩 쌓으므로(`formStepHistory`) 그 칸수만큼 더 되감는다 — 한 칸만 되감으면
 * 닫기가 이전 단계로 가는 버튼이 된다.
 *
 * <p>작성 중 닫으면 `UnsavedChangesGuard`가 이 이동을 가로채 한 번 더 묻는다 — 시트는
 * 그것을 알 필요가 없다. 라우터 이동이라서 그냥 걸린다.
 */
export default function SheetScreen({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const close = () => {
    const delta = leaveFormDelta(location)
    if (delta === null) navigate('/')
    else navigate(delta)
  }
  return (
    <Modal open tall historyEntry={false} placement="bottom" title={title} onClose={close}>
      {children}
    </Modal>
  )
}
