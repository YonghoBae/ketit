import { useEffect, useState } from 'react'
import { catalogApi, genreLabel, type SearchFilters } from './catalog'

/** 한 값과 그 값을 골랐을 때의 건수. `GET /api/search/filter-options`의 항목 하나다. */
export type FilterOption = { value: string | number; label: string; count: number }

/**
 * 필터 화면이 그릴 축. 이름은 API 응답의 키이고 순서는 화면에 놓는 순서다.
 * `seatGrades`만 항목에 좌석유형(`seatType`)이 붙어 온다.
 */
export type FilterOptionSet = {
  totalCount: number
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
  totalCount: 0, dates: [], timeSlots: [], seatGrades: [], floors: [], zones: [],
  quantities: [], deliveryMethods: [], genres: [],
}

const AXES = ['dates', 'timeSlots', 'seatGrades', 'floors', 'zones', 'quantities', 'deliveryMethods', 'genres'] as const

/** 응답이 느슨한 `Record`라 여기서 한 번만 좁힌다 — 화면마다 캐스팅하지 않는다. */
function parse(raw: Record<string, unknown>): FilterOptionSet {
  const buckets = (raw.options ?? {}) as Record<string, unknown>
  const set = { ...EMPTY, totalCount: Number(raw.totalCount ?? 0) }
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
  const [options, setOptions] = useState<FilterOptionSet>(EMPTY)
  const key = JSON.stringify(filters)

  useEffect(() => {
    if (!enabled) return
    let active = true
    catalogApi.filterOptions(JSON.parse(key) as SearchFilters)
      .then((raw) => { if (active) setOptions(parse(raw)) })
      .catch(() => { if (active) setOptions(EMPTY) })
    return () => { active = false }
  }, [key, enabled])

  return { options }
}
