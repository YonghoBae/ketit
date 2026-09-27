import { useEffect, type RefObject } from 'react'
import { useBlocker } from 'react-router'
import Modal from './Modal'
import Button from './Button'
import { isFormStepMove } from './formStepHistory'

/** Mount only while the form has unsaved input. Saved writes may navigate immediately. */
export default function UnsavedChangesGuard({ saved }: { saved: RefObject<boolean> }) {
  // 단계형 폼이 같은 주소에 쌓은 단계 항목 사이의 이동은 화면을 나가는 것이 아니다.
  // `key`가 같은 이동은 `Modal`의 표식 항목을 되감은 것이다 — 표식은 라우터 state를 그대로
  // 복사하므로 같은 칸으로 읽힌다. 모달이 `popstate`를 먼저 받아 이것이 오지 않아야 하지만,
  // 오더라도 막으면 라우터가 `history.go(0)`(새로고침)을 부르므로 막지 않는다.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !saved.current
    && currentLocation.key !== nextLocation.key && !isFormStepMove(currentLocation, nextLocation))

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saved.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])

  return <Modal open={blocker.state === 'blocked'} historyEntry={false} onClose={() => blocker.reset?.()} title="입력 중인 내용을 삭제할까요?">
    <p className="mb-4 text-sm">저장하지 않은 내용은 화면을 나가면 사라집니다.</p>
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={() => blocker.reset?.()}>계속 작성</Button>
      <Button onClick={() => blocker.proceed?.()}>나가기</Button>
    </div>
  </Modal>
}
