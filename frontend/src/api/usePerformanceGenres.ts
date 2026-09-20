import { useEffect, useState } from 'react'
import { catalogApi } from './catalog'
import type { GenreOption } from '../features/market/GenreChips'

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
        label: item.genre,
        count: item.performanceCount,
      }))))
      .catch(() => {})
    return () => controller.abort()
  }, [enabled])

  return options
}
