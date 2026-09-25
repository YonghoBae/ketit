import { describe, expect, it } from 'vitest'
import { zoneLabel } from './zoneLabel'

describe('zoneLabel', () => {
  it('단위가 없는 구역 값에 구역을 붙인다', () => {
    expect(zoneLabel('2')).toBe('2구역')
    expect(zoneLabel('A')).toBe('A구역')
    expect(zoneLabel('A-1')).toBe('A-1구역')
  })

  it('이미 구역으로 끝나는 값은 그대로 둔다', () => {
    expect(zoneLabel('A구역')).toBe('A구역')
    expect(zoneLabel('A 구역')).toBe('A 구역')
  })

  it('값이 없으면 빈 문자열을 돌려준다', () => {
    expect(zoneLabel(null)).toBe('')
    expect(zoneLabel(undefined)).toBe('')
    expect(zoneLabel('  ')).toBe('')
  })
})
