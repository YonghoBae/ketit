import type { SearchFilters } from '../../api/catalog'

/**
 * 검색 화면이 고른 조건을 URL 쿼리로 옮긴다. **검색 필터는 URL이 정본이다**(MOBILE_UI.md) —
 * 상태에만 두면 결과를 눌렀다 뒤로 올 때 걸어 둔 조건이 전부 풀린다.
 *
 * 이름은 검색 API의 파라미터 이름을 그대로 쓴다. 배열은 키를 되풀이한다 — API처럼 쉼표로
 * 잇지 않는 것은 구역이 직접 입력한 글자라 쉼표가 들어갈 수 있어서다.
 *
 * 검색어(`q`)는 여기서 다루지 않는다. 검색창이 따로 들고 있고, 정렬·커서·개수는 화면이 정한다.
 * 알 수 없는 키나 형식에 맞지 않는 값은 **조용히 버린다** — 손으로 고친 링크 하나 때문에
 * 검색이 오류(400·422)로 끝나는 것보다 그 조건 없이 찾는 편이 낫다.
 */
type FilterKey = keyof Omit<SearchFilters, 'keyword' | 'sort' | 'cursor' | 'limit'>

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIMES = ['MORNING', 'AFTERNOON', 'EVENING'] as const
const STRING_LISTS = ['seatTypes', 'seatGrades', 'zones', 'deliveryMethods', 'genres'] as const
const POSITIVE = ['maxFrontNumber', 'quantity'] as const

/** 쿼리 전체가 이 순서로 쓰인다. 같은 조건이면 같은 URL이 나오게 하려는 것이다. */
const KEYS: FilterKey[] = [
  'genres', 'dateFrom', 'dateTo', 'time', 'seatTypes', 'seatGrades', 'floors', 'zones',
  'maxFrontNumber', 'quantity', 'adjacentOnly', 'deliveryMethods',
]

const unique = <T,>(values: T[]) => [...new Set(values)]

export function filtersFromParams(params: URLSearchParams): SearchFilters {
  const filters: SearchFilters = {}
  for (const key of ['dateFrom', 'dateTo'] as const) {
    const value = params.get(key)
    if (value && DATE.test(value)) filters[key] = value
  }
  const time = params.get('time')
  if (TIMES.includes(time as (typeof TIMES)[number])) filters.time = time as SearchFilters['time']
  for (const key of STRING_LISTS) {
    const values = unique(params.getAll(key).map((value) => value.trim()).filter(Boolean))
    if (values.length > 0) filters[key] = values
  }
  const floors = unique(params.getAll('floors').filter((value) => /^-?\d{1,3}$/.test(value)).map(Number))
  if (floors.length > 0) filters.floors = floors
  for (const key of POSITIVE) {
    const value = params.get(key)
    if (value && /^[1-9]\d{0,3}$/.test(value)) filters[key] = Number(value)
  }
  if (params.get('adjacentOnly') === 'true') filters.adjacentOnly = true
  return filters
}

/** 검색어와 조건으로 쿼리를 새로 만든다. 여기 없는 키는 남기지 않는다. */
export function toSearchParams(q: string, filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  for (const key of KEYS) {
    const value = filters[key]
    if (value === undefined || value === null || value === false) continue
    if (Array.isArray(value)) value.forEach((item) => params.append(key, String(item)))
    else params.set(key, String(value))
  }
  return params
}
