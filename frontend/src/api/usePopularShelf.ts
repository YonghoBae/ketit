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

/** 순위로 부르려면 최소 이만큼은 있어야 한다. 한 줄에 데스크톱 5장이 보인다. */
const MIN_RANKED = 5
/** 요청 건수는 문턱과 별개다 — 문턱과 같이 두면 선반이 5장을 넘지 못해 가로 스크롤이 무의미해진다. 20은 `GET /api/performances/popular`의 문서화된 최대값이다. */
const REQUEST_LIMIT = 20

/**
 * 인기 순위 선반이 읽는 장르별 순위(`PERF-VIEW-002`·`PERF-VIEW-005`).
 *
 * 5건 미만이면 `items`가 빈 배열이다. 부족하다고 다른 목록으로 갈아타지 않는다 — 출처와
 * 제목이 탭마다 몰래 바뀌면 사용자는 순위가 왜 사라졌는지 알 수 없고, 로딩 중 제목이 한 번
 * 튄다(`features/home-dutch/README.md`: preview 데이터가 production 오류의 fallback으로
 * 쓰이는 경로는 없다).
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
        setState({ items: page.items.length >= MIN_RANKED ? page.items : [], loading: false, error: null })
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
