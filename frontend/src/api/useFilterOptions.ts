import { useEffect, useState } from 'react'
import { catalogApi, genreLabel, type SearchFilters } from './catalog'

/** 한 값과 그 값을 골랐을 때의 건수. `GET /api/search/filter-options`의 항목 하나다. */
export type FilterOption = { value: string | number; label: string; count: number }

/**
 * 필터 화면이 그릴 축. 이름은 API 응답의 키이고 순서는 화면에 놓는 순서다.
 * `seatGrades`만 항목에 좌석유형(`seatType`)이 붙어 온다.
 */
export type FilterOptionSet = {
  /**
   * 조건에 맞는 전체 건수. **지금 조건에 대한 응답이 오기 전과 조회가 실패했을 때는 `null`이다.**
   * `0`으로 두면 카드가 보이는데 머리글은 "0건"이라고 말한다 — 모르는 것과 없는 것을 가른다.
   */
  totalCount: number | null
  dates: FilterOption[]
  timeSlots: FilterOption[]
  seatGrades: (FilterOption & { seatType?: string })[]
  floors: FilterOption[]
  zones: FilterOption[]
  quantities: FilterOption[]
  deliveryMethods: FilterOption[]
  genres: FilterOption[]
}

const EMPTY: FilterOptionSet = {
  totalCount: null, dates: [], timeSlots: [], seatGrades: [], floors: [], zones: [],
  quantities: [], deliveryMethods: [], genres: [],
}

const AXES = ['dates', 'timeSlots', 'seatGrades', 'floors', 'zones', 'quantities', 'deliveryMethods', 'genres'] as const

/** 응답이 느슨한 `Record`라 여기서 한 번만 좁힌다 — 화면마다 캐스팅하지 않는다. */
function parse(raw: Record<string, unknown>): FilterOptionSet {
  const buckets = (raw.options ?? {}) as Record<string, unknown>
  const set: FilterOptionSet = { ...EMPTY, totalCount: typeof raw.totalCount === 'number' ? raw.totalCount : null }
  AXES.forEach((axis) => {
    const values = buckets[axis]
    if (!Array.isArray(values)) return
    set[axis] = values.filter((v): v is FilterOption =>
      typeof v === 'object' && v !== null && 'value' in v && 'label' in v && 'count' in v)
  })
  // 장르만 서버 라벨을 그대로 쓰지 않는다. 홈 탭·순위·공연 상세가 `콘서트`라고 부르는 것을
  // 검색 필터에서만 `대중음악`이라고 적으면 같은 장르가 화면마다 다른 이름이 된다.
  set.genres = set.genres.map((option) => ({ ...option, label: genreLabel(option.label) }))
  return set
}

/**
 * 현재 조건에 대한 필터 옵션. 조건이 바뀌면 건수도 바뀌므로 조건을 그대로 실어 보낸다.
 *
 * 집계는 축마다 **자기 조건을 제외**하고 센다 — 그래서 이미 고른 값도 목록에 남고, 다른
 * 값으로 바꿨을 때의 건수를 보여줄 수 있다. 필터 화면이 원하는 동작이 그것이다.
 */
export function useFilterOptions(filters: SearchFilters, enabled = true) {
  const key = JSON.stringify(filters)
  // 어느 조건에 대한 응답인지 함께 든다. 조건이 바뀐 뒤에도 축 목록은 새 응답이 올 때까지
  // 이전 것을 그대로 보여 주지만(시트가 비었다 차는 것을 막는다), 건수는 이전 조건의 값이라
  // 지금 조건의 건수처럼 내보내지 않는다.
  const [loaded, setLoaded] = useState<{ key: string; options: FilterOptionSet } | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true
    catalogApi.filterOptions(JSON.parse(key) as SearchFilters)
      .then((raw) => { if (active) setLoaded({ key, options: parse(raw) }) })
      .catch(() => { if (active) setLoaded({ key, options: EMPTY }) })
    return () => { active = false }
  }, [key, enabled])

  const options = loaded === null ? EMPTY
    : loaded.key === key ? loaded.options
      : { ...loaded.options, totalCount: null }
  // 지금 조건의 응답을 기다리는 중인가. 실패도 `totalCount: null`이라 건수만으로는 둘을 못 가른다.
  const pending = enabled && loaded?.key !== key
  return { options, pending }
}
