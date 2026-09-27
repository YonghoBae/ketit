import Button from './Button'
import Modal from './Modal'

/**
 * 로그아웃 확인. MY 홈의 버튼과 데스크톱 헤더의 버튼이 같이 쓴다 — 두 곳의 문구·버튼이
 * 갈라지지 않게 한 벌만 둔다. 닫기(Escape·배경)는 `busy`인 동안 막는다.
 */
export default function LogoutConfirmModal({ open, busy = false, onCancel, onConfirm }: {
  open: boolean
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!open) return null
  return <Modal open onClose={() => { if (!busy) onCancel() }} title="로그아웃">
    <p className="mb-4 text-sm leading-6">로그아웃할까요?</p>
    <div className="flex gap-2"><Button variant="secondary" disabled={busy} onClick={onCancel}>취소</Button><Button busy={busy} onClick={onConfirm}>로그아웃</Button></div>
  </Modal>
}
