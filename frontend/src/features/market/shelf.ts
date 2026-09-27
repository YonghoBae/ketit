import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 찜 상태를 화면에서 먼저 바꾸고 서버에 보낸다.
 *
 * 하트는 누른 즉시 반응해야 한다. 서버 응답을 기다리면 목록에서 연달아 누를 때 마지막 것만
 * 반영된 것처럼 보인다. 실패하면 되돌린다 — 상태를 서버와 다르게 남겨 두면 다음 진입에서
 * 하트가 혼자 바뀌어 있다.
 */
export function useWishToggle(
  initial: (performanceId: number) => boolean,
  send: (performanceId: number, wished: boolean) => Promise<unknown>,
) {
  const [overrides, setOverrides] = useState<Record<number, boolean>>({})

  const isWished = useCallback(
    (performanceId: number) => overrides[performanceId] ?? initial(performanceId),
    [initial, overrides],
  )

  const toggle = useCallback(
    (performanceId: number, wished: boolean) => {
      setOverrides((current) => ({ ...current, [performanceId]: wished }))
      void send(performanceId, wished).catch(() => {
        setOverrides((current) => ({ ...current, [performanceId]: !wished }))
      })
    },
    [send],
  )

  return { isWished, toggle }
}

/** 선반 한 페이지. `nextCursor`가 없거나 null이면 마지막 페이지다. */
export type ShelfLoadPage<T> = { items: T[]; nextCursor?: string | null }
export type ShelfLoader<T> = (signal: AbortSignal, cursor?: string) => Promise<ShelfLoadPage<T>>

type ShelfState<T> = {
  load: ShelfLoader<T> | null
  items: T[]
  error: Error | null
  cursor: string | null
  loadingMore: boolean
  moreError: Error | null
}

/**
 * 목록을 불러오는 상태 묶음. 두 화면(찜·최근 본)이 같은 모양이라 여기 둔다.
 *
 * **첫 페이지와 다음 페이지의 실패를 가른다**(`useCursorList`와 같은 규칙). 첫 페이지가
 * 실패하면 보일 것이 없으니 화면 전체가 오류이고, `더 보기`가 실패하면 받은 카드는 두고
 * 목록 끝에서만 알린다. 누른 만큼만 받는다 — 총건수를 약속하지 않는 목록이다.
 *
 * `useCursorList`를 쓰지 않는 이유: 그 훅은 매물 목록 전용이라 `pricedAt`과 `listingId`를
 * 전제하고, 이쪽은 공연 `id`로 중복을 거른다. `load`가 바뀌면(탭 전환) 처음부터 다시 받는다.
 */
export function useShelf<T extends { id: number }>(load: ShelfLoader<T> | null) {
  const [state, setState] = useState<ShelfState<T>>(() => ({ load, items: [], error: null, cursor: null, loadingMore: false, moreError: null }))
  const moreController = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    load(controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) {
          setState({ load, items: page.items, error: null, cursor: page.nextCursor ?? null, loadingMore: false, moreError: null })
        }
      })
      .catch((cause: unknown) => {
        // StrictMode의 두 번째 효과가 첫 요청을 끊는다. 그것을 실패로 그리면 화면이 비어 보인다.
        if (controller.signal.aborted) return
        setState({
          load, items: [], cursor: null, loadingMore: false, moreError: null,
          error: cause instanceof Error ? cause : new Error('목록을 불러오지 못했습니다.'),
        })
      })
    return () => {
      controller.abort()
      // 탭을 바꾸거나 화면을 떠나면 진행 중인 `더 보기`도 끊는다.
      moreController.current?.abort()
      moreController.current = null
    }
  }, [load])

  const current = load !== null && state.load === load ? state : null
  const cursor = current?.cursor ?? null
  const busy = current?.loadingMore ?? false

  const loadMore = useCallback(() => {
    if (!load || cursor === null || busy) return
    const controller = new AbortController()
    moreController.current = controller
    setState((prev) => (prev.load === load ? { ...prev, loadingMore: true, moreError: null } : prev))
    load(controller.signal, cursor)
      .then((page) => {
        if (controller.signal.aborted) return
        setState((prev) => {
          if (prev.load !== load) return prev
          // 그 사이 다시 본 공연은 앞으로 올라가 다음 페이지에 또 올 수 있다. 같은 카드를 두 번 그리지 않는다.
          const seen = new Set(prev.items.map((item) => item.id))
          return {
            ...prev,
            items: [...prev.items, ...page.items.filter((item) => !seen.has(item.id))],
            cursor: page.nextCursor ?? null,
            loadingMore: false,
          }
        })
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setState((prev) => (prev.load === load
          ? { ...prev, loadingMore: false, moreError: cause instanceof Error ? cause : new Error('목록을 더 불러오지 못했습니다.') }
          : prev))
      })
  }, [load, cursor, busy])

  if (!load) return { items: [] as T[], loading: false, error: null, hasNext: false, loadingMore: false, moreError: null, loadMore }
  if (!current) return { items: [] as T[], loading: true, error: null, hasNext: false, loadingMore: false, moreError: null, loadMore }
  return {
    items: current.items,
    loading: false,
    error: current.error,
    hasNext: current.cursor !== null,
    loadingMore: current.loadingMore,
    moreError: current.moreError,
    loadMore,
  }
}
