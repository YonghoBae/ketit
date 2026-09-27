import { describe, expect, it } from 'vitest'
import { viewedAtLabel } from './viewedAtLabel'

const at = (iso: string) => Date.parse(iso)

describe('viewedAtLabel', () => {
  it('오늘 본 것은 KST 시각까지 적는다', () => {
    expect(viewedAtLabel('2026-09-17T05:10:00Z', at('2026-09-17T09:00:00Z'))).toBe('오늘 14:10 봄')
  })

  // UTC로는 같은 날이지만 KST로는 자정을 넘었다.
  it('KST 자정 직전에 본 것은 자정 직후에는 어제다', () => {
    expect(viewedAtLabel('2026-09-17T14:59:00Z', at('2026-09-17T15:01:00Z'))).toBe('어제 봄')
  })

  // UTC로는 전날이지만 KST로는 같은 날이다.
  it('KST 자정 직후에 본 것은 그날 밤까지 오늘이다', () => {
    expect(viewedAtLabel('2026-09-16T15:00:00Z', at('2026-09-17T14:59:00Z'))).toBe('오늘 00:00 봄')
  })

  it('이틀 전부터는 같은 해면 월·일만 적는다', () => {
    expect(viewedAtLabel('2026-09-15T01:00:00Z', at('2026-09-17T01:00:00Z'))).toBe('9월 15일 봄')
  })

  it('다른 해면 연도를 붙인다', () => {
    expect(viewedAtLabel('2025-09-17T01:00:00Z', at('2026-09-17T01:00:00Z'))).toBe('2025년 9월 17일 봄')
  })

  // KST 1월 1일 00:30에 12월 31일 22:00에 본 것을 보면 해가 바뀌었어도 어제다.
  it('연도 경계에서도 하루 차이는 어제다', () => {
    expect(viewedAtLabel('2025-12-31T13:00:00Z', at('2025-12-31T15:30:00Z'))).toBe('어제 봄')
  })

  // UTC로는 아직 2025년이지만 KST로는 2026년 1월 1일이다 — 연도도 KST로 가른다.
  it('연도도 KST로 가른다', () => {
    expect(viewedAtLabel('2025-12-31T15:30:00Z', at('2026-03-01T01:00:00Z'))).toBe('1월 1일 봄')
  })
})
