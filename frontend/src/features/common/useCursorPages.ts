import { useCallback, useEffect, useState } from 'react'

type Entry = { cursor?: string; empty?: boolean }

/**
 * `이전 페이지`·`다음 페이지`로 넘기는 커서 목록.
 *
 * 받은 페이지를 화면이 다시 거르는 목록(채팅 `안읽음`처럼 서버에 그 필터가 없는 조건)은
 * 한 페이지가 걸러져 비어도 다음 페이지에 해당 항목이 있을 수 있다. `useSkipEmptyPage`가
 * 그 페이지를 빈 페이지로 표시하고 다음 커서로 이어 간다. `이전 페이지`는 빈 페이지를 다시
 * 밟지 않는다 — 밟으면 또 건너뛰어 제자리로 돌아온다. 지나온 커서는 모두 남겨 두므로 서버가
 * 같은 커서를 되돌려주는 반복도 `seen`으로 잡힌다.
 */
export function useCursorPages() {
  const [entries, setEntries] = useState<Entry[]>([{}])
  const cursor = entries[entries.length - 1].cursor
  const seen = useCallback((next: string) => entries.some(entry => entry.cursor === next), [entries])
  const next = useCallback((nextCursor: string) => setEntries(old => [...old, { cursor: nextCursor }]), [])
  const skip = useCallback((nextCursor: string) => setEntries(old => [...old.slice(0, -1), { ...old[old.length - 1], empty: true }, { cursor: nextCursor }]), [])
  const previous = useCallback(() => setEntries(old => {
    const index = old.slice(0, -1).findLastIndex(entry => !entry.empty)
    return index < 0 ? old : old.slice(0, index + 1)
  }), [])
  const reset = useCallback(() => setEntries([{}]), [])
  return { cursor, seen, next, skip, previous, reset, canGoBack: entries.slice(0, -1).some(entry => !entry.empty), paged: entries.length > 1 }
}

/** 걸러서 보이는 항목이 없고 다음 페이지가 있으면 이어서 불러온다. 이어 가는 중이면 true — 그동안 빈 안내를 그리지 않는다. */
export function useSkipEmptyPage(page: { hasNext: boolean; nextCursor: string | null } | null, visibleCount: number, skip: (cursor: string) => void) {
  const skipTo = page && visibleCount === 0 && page.hasNext && page.nextCursor ? page.nextCursor : null
  useEffect(() => { if (skipTo) skip(skipTo) }, [skipTo, skip])
  return !!skipTo
}
