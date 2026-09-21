import { useEffect, useState } from 'react'
import { catalogApi, genreLabel } from './catalog'
import type { GenreOption } from '../features/market/GenreChips'

/**
 * 화면에 세우는 장르 순서. 서버는 공연 수 내림차순으로 주는데, 그 순서대로 두면
 * `서양음악(클래식)`이 늘 맨 앞에 선다 — 적재된 공연은 제일 많지만 이 서비스에서 표를
 * 구하려는 사람이 가장 먼저 찾는 장르는 아니다. 사람들이 먼저 볼 것으로 보이는 순서로
 * 앞자리를 고정하고, 목록에 없는 장르는 서버 순서 그대로 뒤에 붙인다.
 */
const PRIORITY = ['뮤지컬', '대중음악', '연극', '서양음악(클래식)', '한국음악(국악)', '서커스/마술', '무용(서양/한국무용)']

function byPriority(a: GenreOption, b: GenreOption) {
  const rank = (value: string) => {
    const index = PRIORITY.indexOf(value)
    return index === -1 ? PRIORITY.length : index
  }
  return rank(a.value) - rank(b.value)
}

/**
 * 마켓 홈의 장르 칩 목록(`PERF-BROWSE-003`).
 *
 * 세는 축이 **공연 수**다. 검색 화면의 장르 옵션은 매물 수이므로(`SRCH-FLT-010`) 같은 장르에
 * 두 숫자가 다른 것이 정상이다 — 각 화면 목록의 단위가 다르다.
 *
 * 실패하면 빈 목록이다. 장르 줄이 사라져도 공연 목록 자체는 그대로 보이므로, 이것 때문에
 * 화면에 오류를 띄우면 정작 보려던 목록을 못 본다.
 */
export function usePerformanceGenres(enabled: boolean): GenreOption[] {
  const [options, setOptions] = useState<GenreOption[]>([])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    catalogApi.performanceGenres(true, controller.signal)
      .then((res) => setOptions(res.items.map((item) => ({
        value: item.genre,
        label: genreLabel(item.genre),
        count: item.performanceCount,
      })).sort(byPriority)))
      .catch(() => {})
    return () => controller.abort()
  }, [enabled])

  return options
}
