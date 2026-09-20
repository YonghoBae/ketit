import { useCallback, useEffect, useState } from 'react'
import { catalogApi } from '../../api/catalog'
import { useAuth } from '../../auth/AuthProvider'

/**
 * 목록 화면의 찜 상태(`PERF-WISH-001`).
 *
 * 공연 목록은 공개 읽기라 응답에 회원별 값을 실을 수 없다(`SecurityConfig`). 그래서 화면이
 * 내 찜 공연 식별자를 **한 번** 받아 들고 카드에 겹쳐 그린다 — 카드마다 물으면 스무 번
 * 호출이 된다.
 *
 * 비로그인도 이 훅을 쓴다. 버튼을 숨기는 대신 `signedIn`을 돌려주고, 누르면 호출자가 로그인
 * 화면으로 보낸다 — 버튼을 숨기면 기능이 있다는 사실 자체가 보이지 않는다.
 */
export function useWishedIds() {
  const { token } = useAuth()
  const [wished, setWished] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (!token) {
      setWished(new Set())
      return
    }
    const controller = new AbortController()
    catalogApi.wishedIds(token, controller.signal)
      .then((res) => setWished(new Set(res.performanceIds)))
      .catch(() => {})
    return () => controller.abort()
  }, [token])

  const isWished = useCallback((performanceId: number) => wished.has(performanceId), [wished])

  /** 화면을 먼저 바꾸고 보낸다. 실패하면 되돌린다 — 다음 진입에서 하트가 혼자 바뀌어 있으면 안 된다. */
  const toggle = useCallback(
    (performanceId: number) => {
      if (!token) return
      const next = !wished.has(performanceId)
      setWished((current) => {
        const copy = new Set(current)
        if (next) copy.add(performanceId)
        else copy.delete(performanceId)
        return copy
      })
      void catalogApi.wishPerformance(token, performanceId, next).catch(() => {
        setWished((current) => {
          const copy = new Set(current)
          if (next) copy.delete(performanceId)
          else copy.add(performanceId)
          return copy
        })
      })
    },
    [token, wished],
  )

  return { signedIn: Boolean(token), isWished, toggle }
}
