import { useCallback, useEffect, useState } from 'react'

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

/** 목록을 한 번 불러오는 상태 묶음. 두 화면이 같은 모양이라 여기 둔다. */
export function useShelf<T>(load: ((signal: AbortSignal) => Promise<{ items: T[] }>) | null) {
  const [state, setState] = useState<{ load: typeof load; items: T[]; error: Error | null }>(() => ({ load, items: [], error: null }))

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    load(controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setState({ load, items: page.items, error: null })
      })
      .catch((cause: unknown) => {
        // StrictMode의 두 번째 효과가 첫 요청을 끊는다. 그것을 실패로 그리면 화면이 비어 보인다.
        if (controller.signal.aborted) return
        setState({ load, items: [], error: cause instanceof Error ? cause : new Error('목록을 불러오지 못했습니다.') })
      })
    return () => controller.abort()
  }, [load])

  if (!load) return { items: [] as T[], loading: false, error: null }
  if (state.load !== load) return { items: [] as T[], loading: true, error: null }
  return { items: state.items, loading: false, error: state.error }
}
