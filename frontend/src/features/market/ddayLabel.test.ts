import { describe, expect, it } from 'vitest'
import { ddayLabel } from './ddayLabel'

describe('임박 공연 시간 표시', () => {
  const now = Date.parse('2026-09-22T12:00:00+09:00')
  it.each([
    ['2026-09-22T15:00:00+09:00', 'D-3시간'],
    ['2026-09-22T14:30:00+09:00', 'D-3시간'],
    ['2026-09-22T12:30:00+09:00', 'D-1시간'],
    ['2026-09-23T00:30:00+09:00', '내일'],
    ['2026-09-24T12:00:00+09:00', 'D-2'],
    ['2026-09-22T12:00:00+09:00', undefined],
    ['2026-09-22T11:00:00+09:00', undefined],
  ])('%s 공연은 %s로 표시한다', (startsAt, expected) => {
    expect(ddayLabel(startsAt, now)).toBe(expected)
  })
  it('UTC 표기여도 한국 시간의 오늘을 기준으로 계산한다', () => {
    expect(ddayLabel('2026-09-21T16:00:00Z', Date.parse('2026-09-21T15:30:00Z'))).toBe('D-1시간')
  })
})
