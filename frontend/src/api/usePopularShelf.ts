import { useEffect, useState } from 'react'
import { catalogApi, type PopularPerformances } from './catalog'

export type PopularPerformance = PopularPerformances['items'][number]

type State = {
  items: PopularPerformance[]
  loading: boolean
  error: Error | null
  /** 오류 화면의 "다시 시도". 이게 없으면 사용자가 화면을 떠났다 와야 한다. */
  retry: () => void
}

/** `GET /api/performances/popular`의 최대 요청 건수. */
const REQUEST_LIMIT = 20

/**
 * 인기 순위 선반이 읽는 장르별 순위(`PERF-VIEW-002`·`PERF-VIEW-005`).
 *
 * 건수에 관계없이 서버가 반환한 순위를 그대로 표시한다.
 */
export function usePopularShelf(genre: string): State {
  const [state, setState] = useState<Omit<State, 'retry'>>({ items: [], loading: true, error: null })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    setState({ items: [], loading: true, error: null })

    catalogApi.popularPerformances({ limit: REQUEST_LIMIT, genre: genre || undefined }, controller.signal)
      .then((page) => {
        if (!active) return
        setState({ items: page.items, loading: false, error: null })
      })
      .catch((error) => {
        if (!active) return
        setState({
          items: [],
          loading: false,
          error: error instanceof Error ? error : new Error('인기 순위를 불러오지 못했습니다.'),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [genre, revision])

  return { ...state, retry: () => setRevision((value) => value + 1) }
}
