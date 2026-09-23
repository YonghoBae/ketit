import { useCallback, useEffect, useRef, useState } from 'react'

/** 한 페이지. 홈 구획 엔드포인트 둘이 같은 모양으로 답한다(`LIST-DUTCH-009`·`LIST-HOME-002`). */
export type CursorPage<T> = { items: T[]; pricedAt: string; nextCursor: string | null; hasNext: boolean }

export type CursorLoader<T> = (cursor: string | undefined, signal: AbortSignal) => Promise<CursorPage<T>>

/**
 * 커서로 이어 받는 목록. `/dutch`·`/recent` 두 전체보기 화면이 같은 것을 쓴다.
 *
 * **첫 페이지와 다음 페이지의 실패를 가른다.** 첫 페이지가 실패하면 화면에 아무것도 없으므로
 * 페이지 전체가 오류다. 다음 페이지가 실패하면 이미 받은 것을 버릴 이유가 없으므로 목록
 * 끝에서만 알린다 — 임박 공연이 같은 규칙을 쓴다(`LastcallPage`).
 *
 * **자동으로 끝까지 받지 않는다.** 임박 공연 하루 목록은 머리글이 "이 날 N개"를 약속하므로
 * 그 수를 채울 때까지 스스로 받지만, 이 두 화면은 총 개수를 약속하지 않는다. 그래서 사용자가
 * `더 보기`를 누른 만큼만 받는다 — 리포의 다른 페이지 목록(`MyListingsPage`·
 * `NotificationsPage`)과 같은 방식이다.
 *
 * `reloadKey`를 바꾸면 처음부터 다시 받는다.
 */
export function useCursorList<T>(load: CursorLoader<T>, reloadKey = 0) {
  const [items, setItems] = useState<T[]>([])
  const [pricedAt, setPricedAt] = useState<string | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [moreError, setMoreError] = useState<Error | null>(null)
  const [loadedKey, setLoadedKey] = useState(reloadKey)
  // 첫 페이지와 더 보기 요청을 한 곳에서 관리한다. reloadKey가 바뀌거나 새 요청이 시작되면
  // 진행 중인 요청을 취소하고, 취소 신호를 무시한 늦은 응답도 세대 번호로 걸러 낸다.
  const activeController = useRef<AbortController | null>(null)
  const requestGeneration = useRef(0)
  // `load`는 호출부에서 매 렌더 새로 만들어지기 쉽다. 첫 페이지 효과가 그걸 의존성으로 잡으면
  // 렌더마다 다시 조회한다 — 최신 것을 ref로 들고 효과는 `reloadKey`에만 반응하게 한다.
  const latest = useRef(load)
  // 렌더 중에 ref를 쓰지 않는다. 이 효과는 아래 첫 페이지 효과보다 먼저 선언돼 있으므로
  // 마운트할 때도 최신 `load`가 먼저 들어간다.
  useEffect(() => { latest.current = load })

  useEffect(() => {
    activeController.current?.abort()
    const controller = new AbortController()
    activeController.current = controller
    const generation = ++requestGeneration.current
    latest.current(undefined, controller.signal)
      .then((page) => {
        if (controller.signal.aborted || generation !== requestGeneration.current) return
        setItems(page.items)
        setPricedAt(page.pricedAt)
        setCursor(page.nextCursor)
        setLoading(false)
        setLoadingMore(false)
        setError(null)
        setMoreError(null)
        setLoadedKey(reloadKey)
        activeController.current = null
      })
      .catch((cause: Error) => {
        if (controller.signal.aborted || generation !== requestGeneration.current) return
        setError(cause)
        setLoading(false)
        setLoadingMore(false)
        setMoreError(null)
        setLoadedKey(reloadKey)
        activeController.current = null
      })
    return () => {
      controller.abort()
      if (generation === requestGeneration.current) {
        requestGeneration.current += 1
        activeController.current = null
      }
    }
  }, [reloadKey])

  useEffect(() => () => {
    activeController.current?.abort()
    activeController.current = null
    requestGeneration.current += 1
  }, [])

  const loadMore = useCallback(() => {
    if (cursor === null || loading || loadingMore) return
    activeController.current?.abort()
    const controller = new AbortController()
    activeController.current = controller
    const generation = ++requestGeneration.current
    setLoadingMore(true)
    setMoreError(null)
    latest.current(cursor, controller.signal)
      .then((page) => {
        if (controller.signal.aborted || generation !== requestGeneration.current) return
        // 같은 매물이 두 페이지에 걸쳐 오면(서버가 커서를 잘못 잡았거나 그 사이 정렬 키가
        // 바뀐 경우) 목록에 중복 키가 생긴다. 받은 것 중 새 것만 붙인다.
        setItems((current) => {
          const seen = new Set(current.map((item) => keyOf(item)))
          return [...current, ...page.items.filter((item) => !seen.has(keyOf(item)))]
        })
        setCursor(page.nextCursor)
        setLoadingMore(false)
        activeController.current = null
      })
      .catch((cause: Error) => {
        if (controller.signal.aborted || generation !== requestGeneration.current) return
        setMoreError(cause)
        setLoadingMore(false)
        activeController.current = null
      })
  }, [cursor, loading, loadingMore])

  const reloading = loadedKey !== reloadKey
  return {
    items,
    pricedAt,
    loading: reloading || loading,
    loadingMore: reloading ? false : loadingMore,
    error: reloading ? null : error,
    moreError: reloading ? null : moreError,
    hasNext: cursor !== null,
    loadMore,
  }
}

/** 목록 항목의 동일성 기준. 두 엔드포인트 모두 `listingId`가 유일하다. */
function keyOf(item: unknown): unknown {
  return (item as { listingId?: unknown }).listingId
}
