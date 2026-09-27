import { useState } from 'react'
import { XIcon } from '../../AppShell/icons'
import Button from '../common/Button'
import Modal from '../common/Modal'

/**
 * 최근 본 목록에서 지우는 두 버튼(`PERF-VIEW-008`). 실제 화면(`PerformanceShelf`)과 목업 화면
 * (`WishlistPage`·`RecentViewedPage`)이 같이 쓴다 — 문구와 확인 절차가 갈라지지 않게 한 벌만 둔다.
 *
 * <p>지우는 것은 목록의 표시다. 조회 기록은 인기 순위의 근거라 서버가 지우지 않고, 그 공연을
 * 다시 보면 목록에 돌아온다. 확인창 문구가 그 사실을 적는다 — "기록이 사라진다"고 읽히면
 * 순위에 영향이 있다고 오해한다.
 */

/** 한 줄 끝의 ×. 44px 터치 영역이며 접근 이름에 공연 제목이 들어간다. */
export function RemoveViewedButton({ title, onRemove }: { title: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`${title} 최근 본 목록에서 삭제`}
      className="btn btn-circle btn-ghost h-11 min-h-11 w-11 border-transparent text-muted hover:text-ink"
    >
      <XIcon />
    </button>
  )
}

/**
 * 목록 위의 `전체 삭제`와 확인창. 되돌릴 수 없는 일괄 동작이라 한 번 더 묻는다.
 * `onConfirm`이 실패하면 창을 닫지 않고 그 안에 알린다.
 */
export function ClearViewedButton({ onConfirm }: { onConfirm: () => Promise<unknown> | void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      setOpen(false)
    } catch {
      setError('지우지 못했어요. 잠시 후 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          onClick={() => { setError(null); setOpen(true) }}
          className="min-h-11 px-2 text-sm font-semibold text-ink-secondary hover:text-ink"
        >
          전체 삭제
        </button>
      </div>
      {open && (
        <Modal open onClose={() => { if (!busy) setOpen(false) }} title="최근 본 공연 전체 삭제">
          <p className="mb-4 text-sm leading-6">
            최근 본 공연을 모두 지울까요? 지운 공연도 다시 보면 목록에 다시 나와요.
          </p>
          {error && <p role="alert" className="mb-3 text-sm font-medium text-red-800">{error}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>취소</Button>
            <Button variant="danger" busy={busy} onClick={() => void confirm()}>전체 삭제</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
