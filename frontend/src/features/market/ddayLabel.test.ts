import { describe, expect, it } from 'vitest'
import { ddayLabel } from './ddayLabel'

describe('임박 공연 시간 표시', () => {
  const now = Date.parse('2026-09-22T12:00:00+09:00')
  it.each([
    ['2026-09-22T15:00:00+09:00', '03:00:00'],
    ['2026-09-22T14:30:15+09:00', '02:30:15'],
    ['2026-09-22T12:30:00+09:00', '00:30:00'],
    ['2026-09-22T12:00:01+09:00', '00:00:01'],
    ['2026-09-23T00:30:00+09:00', '내일'],
    ['2026-09-24T12:00:00+09:00', 'D-2'],
    ['2026-09-22T12:00:00+09:00', undefined],
    ['2026-09-22T11:00:00+09:00', undefined],
  ])('%s 공연은 %s로 표시한다', (startsAt, expected) => {
    expect(ddayLabel(startsAt, now)).toBe(expected)
  })
  it('UTC 표기여도 한국 시간의 오늘을 기준으로 계산한다', () => {
    expect(ddayLabel('2026-09-21T16:00:00Z', Date.parse('2026-09-21T15:30:00Z'))).toBe('00:30:00')
  })
  it('매번 실제 시각으로 계산해 초가 줄고 분 경계도 넘어간다', () => {
    const startsAt = '2026-09-22T14:30:00+09:00'
    expect(ddayLabel(startsAt, now)).toBe('02:30:00')
    expect(ddayLabel(startsAt, now + 1000)).toBe('02:29:59')
    expect(ddayLabel(startsAt, now + 61000)).toBe('02:28:59')
  })
})
