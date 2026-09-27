import { describe, expect, it } from 'vitest'
import { formatVibeDelta, vibeTier } from './vibeTier'

describe('vibeTier', () => {
  it.each([
    [0, '조용한 객석'], [39, '조용한 객석'],
    [40, '박수'], [59, '박수'],
    [60, '환호'], [79, '환호'],
    [80, '앵콜'], [100, '앵콜'],
  ])('%i점은 %s', (score, name) => {
    expect(vibeTier(score).name).toBe(name)
  })
  it('범위를 벗어난 값은 양 끝 등급으로 붙인다', () => {
    expect(vibeTier(-3).name).toBe('조용한 객석')
    expect(vibeTier(120).name).toBe('앵콜')
  })
  it('가감치를 부호와 함께 쓴다', () => {
    expect([-5, 0, 5].map(formatVibeDelta)).toEqual(['−5', '0', '+5'])
  })
})
