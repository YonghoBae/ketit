import { describe, expect, it } from 'vitest'
import { performanceTitle } from './performanceTitle'

describe('performanceTitle', () => {
  it.each([
    ['한뼘사이 [라온아트홀]', '라온아트홀', '한뼘사이'],
    ['한뼘사이 [라온아트홀]', '라온아트홀 (라온아트홀)', '한뼘사이'],
    ['한뼘사이 [라온아트홀]', '라온아트홀 (소극장)', '한뼘사이 [라온아트홀]'],
    ['한뼘사이 [앵콜]', '라온아트홀', '한뼘사이 [앵콜]'],
    ['한뼘사이 [서울]', '라온아트홀', '한뼘사이 [서울]'],
    ['한뼘사이 [라온아트홀 소극장]', '라온아트홀', '한뼘사이 [라온아트홀 소극장]'],
    ['[라온아트홀] 한뼘사이', '라온아트홀', '[라온아트홀] 한뼘사이'],
    ['[라온아트홀]', '라온아트홀', '[라온아트홀]'],
    ['라온아트홀', '라온아트홀', '라온아트홀'],
    ['한뼘사이 [라온아트홀]', null, '한뼘사이 [라온아트홀]'],
    ['한뼘사이 [라온아트홀]', '', '한뼘사이 [라온아트홀]'],
    ['한뼘사이 [ 라온아트홀 ]  ', ' 라온아트홀 (라온아트홀 ) ', '한뼘사이'],
    ['행오버 [정극장 (구. M시어터)]', '정극장 (구. M시어터) (정극장 (구. M시어터) )', '행오버'],
    ['한뼘사이 [앵콜] [라온아트홀]', '라온아트홀', '한뼘사이 [앵콜]'],
  ])('%s / %s → %s', (title, venue, expected) => {
    expect(performanceTitle(title, venue)).toBe(expected)
  })

  it('원본 제목을 보존해 공연장명 검색에 계속 사용할 수 있다', () => {
    const performance = Object.freeze({ title: '한뼘사이 [라온아트홀]', venueName: '라온아트홀' })
    expect(performanceTitle(performance.title, performance.venueName)).toBe('한뼘사이')
    expect(performance.title).toBe('한뼘사이 [라온아트홀]')
  })
})
