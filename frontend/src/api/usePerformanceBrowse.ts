import { useEffect, useState } from 'react'
import { catalogApi } from './catalog'
import type { PerformanceListItem } from './types'

type State = {
  items: PerformanceListItem[]
  loading: boolean
  error: Error | null
  /** 오류 화면의 "다시 시도". 이게 없으면 사용자가 화면을 떠났다 와야 한다. */
  retry: () => void
}

/**
 * PERF-BROWSE-001: 마켓 목록이 읽는 공연 목록.
 *
 * `hasAvailableListings`를 켜는 이유는 이 화면이 "살 수 있는 것"을 보여 주는 자리이기 때문이다.
 * 카탈로그 전체를 그리면 아무도 팔지 않는 공연이 목록 대부분을 차지한다. 판매 등록·자동구매
 * 조건 화면은 이 스위치를 켜지 않고 카탈로그 전체를 그대로 쓴다.
 */
export function usePerformanceBrowse(genre: string, enabled: boolean, limit = 40): State {
  const [state, setState] = useState<Omit<State, 'retry'>>({ items: [], loading: enabled, error: null })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    // 초기 상태가 이미 enabled를 반영하므로(loading: enabled) 여기서 상태를 건드릴 일이 없다.
    if (!enabled) return
    let active = true

    const load = async () => {
      setState({ items: [], loading: true, error: null })
      try {
        const page = await catalogApi.performances({
          genre: genre || undefined,
          hasAvailableListings: true,
          limit,
        })
        if (active) setState({ items: page.items, loading: false, error: null })
      } catch (error) {
        if (!active) return
        setState({
          items: [],
          loading: false,
          error: error instanceof Error ? error : new Error('공연을 불러오지 못했습니다.'),
        })
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [genre, enabled, limit, revision])

  return { ...state, retry: () => setRevision((value) => value + 1) }
}
