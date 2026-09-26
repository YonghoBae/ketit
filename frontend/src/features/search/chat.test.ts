import { describe, expect, it } from 'vitest'
import { agentLink, found, refinementsOf } from './chat'
import type { SearchFilters } from '../../api/catalog'

const EMPTY = {} as SearchFilters

/**
 * S15P21B105-266: 장르는 건수가 아니라 사람이 먼저 찾는 순서로 고른다. 백엔드
 * `SearchChatService.bestFirst`가 첫 턴에 쓰는 규칙과 같아야 한다.
 */
describe('refinementsOf', () => {
  const genres = [
    { value: '서양음악(클래식)', label: '서양음악(클래식)', count: 138 },
    { value: '뮤지컬', label: '뮤지컬', count: 41 },
    { value: '연극', label: '연극', count: 60 },
  ]

  it('장르는 건수 최대가 아니라 우선순위로 대표를 고른다', () => {
    const [top] = refinementsOf({ options: { genres } }, EMPTY)
    expect(top).toMatchObject({ filter: 'genres', value: '뮤지컬', count: 41 })
  })

  it('우선순위 목록에 없는 장르뿐이면 건수 최대로 남는다', () => {
    const unknown = [
      { value: '복합', label: '복합', count: 12 },
      { value: '기타', label: '기타', count: 30 },
    ]
    const [top] = refinementsOf({ options: { genres: unknown } }, EMPTY)
    expect(top.value).toBe('기타')
  })

  it('장르 밖의 축은 건수 최대 그대로다', () => {
    const [top] = refinementsOf({ options: { zones: [
      { value: 'A', label: 'A구역', count: 3 },
      { value: 'B', label: 'B구역', count: 9 },
    ] } }, EMPTY)
    expect(top).toMatchObject({ filter: 'zones', value: 'B', count: 9 })
  })

  it('날짜·시간대를 장르보다 먼저 권한다', () => {
    const result = refinementsOf({ options: {
      genres,
      timeSlots: [
        { value: 'EVENING', label: '저녁', count: 95 },
        { value: 'DAY', label: '낮', count: 54 },
      ],
    } }, EMPTY)
    expect(result.map((r) => r.filter)).toEqual(['time', 'genres'])
  })
})

/**
 * S15P21B105-266: 순서만으로 고르면 곁가지가 1위가 된다. `콘서트` 378건의 실제 집계다.
 */
describe('refinementsOf · 장르 비중', () => {
  const concertSearch = [
    { value: '서양음악(클래식)', label: '서양음악(클래식)', count: 196 },
    { value: '대중음악', label: '대중음악', count: 152 },
    { value: '서커스/마술', label: '서커스/마술', count: 11 },
    { value: '한국음악(국악)', label: '한국음악(국악)', count: 10 },
    { value: '복합', label: '복합', count: 5 },
    { value: '뮤지컬', label: '뮤지컬', count: 3 },
    { value: '연극', label: '연극', count: 1 },
  ]

  it('결과의 10%에 못 미치는 장르는 순서가 앞서도 권하지 않는다', () => {
    const [top] = refinementsOf({ options: { genres: concertSearch } }, {} as SearchFilters)
    expect(top).toMatchObject({ value: '대중음악', count: 152 })
  })

  it('비중을 넘으면 건수가 적어도 순서가 이긴다', () => {
    const [top] = refinementsOf({ options: { genres: [
      { value: '서양음악(클래식)', label: '서양음악(클래식)', count: 831 },
      { value: '뮤지컬', label: '뮤지컬', count: 531 },
    ] } }, {} as SearchFilters)
    expect(top).toMatchObject({ value: '뮤지컬', count: 531 })
  })
})

/** S15P21B105-266: 조건이 하나도 안 걸린 결과는 검색 결과가 아니라 전체다. */
describe('found · 건수 한 줄', () => {
  it('조건이 없으면 전체라고 말한다', () => {
    expect(found(2199, 20, 0)).toBe('전체 2,199건 중 20건이에요.')
  })

  it('조건이 있으면 전체라고 말하지 않는다', () => {
    expect(found(2199, 20, 1)).toBe('2,199건 중 20건이에요.')
  })

  it('다 보여줬으면 몇 건인지만 말한다', () => {
    expect(found(12, 12, 1)).toBe('12건이에요.')
  })
})

describe('agentLink', () => {
  const read = (to: string) => new URL(to, 'http://x').searchParams

  it('공연이 정해지면 공연과 폼이 받는 조건을 넘기고 `이 조건으로`라고 말할 수 있다', () => {
    const link = agentLink({ keyword: '아이유', quantity: 2, seatTypes: ['RESERVED'], seatGrades: ['VIP', 'R'], zones: ['A'], deliveryMethods: ['PIN', 'SHIPPING'], dateFrom: '2026-10-01', genres: ['콘서트'] }, 7)
    expect(link.specified).toBe(true)
    expect(link.to.startsWith('/agents/new?')).toBe(true)
    const params = read(link.to)
    expect(params.get('performance')).toBe('7')
    expect(params.has('q')).toBe(false)
    expect(params.get('quantity')).toBe('2')
    expect(params.get('seatType')).toBe('RESERVED')
    expect(params.getAll('seatGrade')).toEqual(['VIP', 'R'])
    expect(params.getAll('zone')).toEqual(['A'])
    expect(params.getAll('delivery')).toEqual(['PIN'])
    // 폼에 같은 칸이 없는 조건은 옮기지 않는다.
    expect(params.has('dateFrom')).toBe(false)
    expect(params.has('genres')).toBe(false)
  })

  it('공연이 없으면 검색어를 공연 검색칸 값으로 넘긴다', () => {
    const link = agentLink({ keyword: '데스노트' }, null)
    expect(link.specified).toBe(false)
    expect(read(link.to).get('q')).toBe('데스노트')
  })

  it('좌석 형태가 둘이거나 매수가 폼 범위 밖이면 넘기지 않는다', () => {
    expect(agentLink({ seatTypes: ['RESERVED', 'STANDING'], quantity: 30 }).to).toBe('/agents/new')
  })
})
