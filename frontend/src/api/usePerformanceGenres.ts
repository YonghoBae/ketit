import { useEffect, useState } from 'react'
import { catalogApi, genreLabel } from './catalog'
import type { GenreOption } from '../features/market/GenreChips'

/**
 * 화면에 세우는 장르 순서. 서버는 공연 수 내림차순으로 주는데, 그 순서대로 두면
 * `서양음악(클래식)`이 늘 맨 앞에 선다 — 적재된 공연은 제일 많지만 이 서비스에서 표를
 * 구하려는 사람이 가장 먼저 찾는 장르는 아니다. 사람들이 먼저 볼 것으로 보이는 순서로
 * 앞자리를 고정하고, 목록에 없는 장르는 서버 순서 그대로 뒤에 붙인다.
 *
 * 검색 챗봇의 좁히기 제안도 같은 순서로 장르를 고른다(`features/search/chat.ts`,
 * 백엔드 `SearchChatService.GENRE_PRIORITY`). 같은 장르가 홈과 챗봇에서 다른 자리에
 * 서면 사용자가 순서를 매번 다시 배운다.
 */
export const GENRE_PRIORITY = ['뮤지컬', '대중음악', '연극', '서양음악(클래식)', '한국음악(국악)', '서커스/마술', '무용(서양/한국무용)']

function byPriority(a: GenreOption, b: GenreOption) {
  const rank = (value: string) => {
    const index = GENRE_PRIORITY.indexOf(value)
    return index === -1 ? GENRE_PRIORITY.length : index
  }
  return rank(a.value) - rank(b.value)
}

/**
 * 장르 목록. 세는 축이 **공연 수**다 — 검색 화면의 장르 옵션은 매물 수이므로(`SRCH-FLT-010`)
 * 같은 장르에 두 숫자가 다른 것이 정상이다.
 *
 * `basis`가 두 축을 가른다.
 *
 * - `listings`(기본, `PERF-BROWSE-003`) — 거래 가능한 매물이 있는 공연. 마켓 홈의 장르 칩이 쓴다
 * - `popular`(`PERF-VIEW-006`) — **인기 순위에 실제로 오른** 공연. 순위 선반의 장르 탭이 쓴다
 *
 * 순위 선반이 `listings`를 쓰면 **탭은 있는데 눌러도 빈 화면**이 된다. 매물은 있지만 최근
 * 24시간에 아무도 보지 않은 장르가 그렇고, 배포 기준으로 `서커스/마술`·`복합`이 늘 그랬다.
 *
 * 실패하면 빈 목록이다. 장르 줄이 사라져도 공연 목록 자체는 그대로 보이므로, 이것 때문에
 * 화면에 오류를 띄우면 정작 보려던 목록을 못 본다.
 */
export function usePerformanceGenres(enabled: boolean, basis: 'listings' | 'popular' = 'listings'): GenreOption[] {
  const [options, setOptions] = useState<GenreOption[]>([])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const load = basis === 'popular'
      ? catalogApi.popularGenres(controller.signal)
      : catalogApi.performanceGenres(true, controller.signal)
    load
      .then((res) => setOptions(res.items.map((item) => ({
        value: item.genre,
        label: genreLabel(item.genre),
        count: item.performanceCount,
      })).sort(byPriority)))
      .catch(() => {})
    return () => controller.abort()
  }, [enabled, basis])

  return options
}
