import { describe, expect, it, test } from 'vitest'
import { chatListAt, dayOnly, formatSeoul, noticeAt, recordAt, remaining, sessionShort } from './datetime'

const NOW = Date.parse('2026-09-23T00:00:00+09:00')
const after = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()

describe('remaining', () => {
  it('한 시간을 넘으면 시간과 분을 함께 적는다', () => {
    expect(remaining(after(192), NOW)).toEqual({ text: '3시간 12분 남음', urgent: false, expired: false })
  })

  it('한 시간 아래면 분만 적는다', () => {
    expect(remaining(after(42), NOW)).toEqual({ text: '42분 남음', urgent: false, expired: false })
  })

  it('정확히 60분은 시간 표기로 올라간다', () => {
    expect(remaining(after(60), NOW)).toEqual({ text: '1시간 0분 남음', urgent: false, expired: false })
  })

  // 10분 이하가 임박이다. 경계값을 양쪽에서 고정한다.
  it('10분은 임박이고 11분은 아니다', () => {
    expect(remaining(after(10), NOW).urgent).toBe(true)
    expect(remaining(after(11), NOW).urgent).toBe(false)
  })

  it('임박이어도 숫자를 덮지 않는다', () => {
    expect(remaining(after(8), NOW)).toEqual({ text: '8분 남음', urgent: true, expired: false })
  })

  it('지났으면 만료로 적는다', () => {
    expect(remaining(after(0), NOW)).toEqual({ text: '만료됨', urgent: false, expired: true })
    expect(remaining(after(-5), NOW)).toEqual({ text: '만료됨', urgent: false, expired: true })
  })

  // 초 단위는 버린다. 59초가 남아도 "1분 남음"이 아니라 "0분 남음"이 되지 않게 올림한다.
  it('남은 초는 올려서 분으로 센다', () => {
    expect(remaining(new Date(NOW + 30_000).toISOString(), NOW).text).toBe('1분 남음')
  })
})

/*
 * 이 파일이 지키는 것은 포맷 모양이 아니라 **시간대**다. 브라우저 TZ를 따르면 해외에서 연
 * 화면만 주문 시각이 달라지고, 자정 근처 값은 날짜까지 하루 밀린다. CI와 팀 기계가 모두
 * 서울이라 그냥 두면 이 회귀를 잡지 못한다 — `TZ=UTC npm test`로도 같아야 한다.
 *
 * 오전/오후는 ICU에 맡기지 않고 `formatSeoul`이 직접 붙인다. ICU 빌드에 따라 같은 ko-KR이
 * `오전`과 `AM`으로 갈렸기 때문이다(node:22-alpine 대 macOS Node 25). 그래서 이제는 낮
 * 구분까지 단언한다 — 어느 기계에서 돌려도 같아야 한다.
 */

// KST 2026-09-22 00:30 = UTC 2026-09-21 15:30. 서울에서만 22일이고 UTC·뉴욕에서는 아직 21일이다.
const lateNightKst = '2026-09-21T15:30:00Z'

test('브라우저 시간대와 무관하게 서울 기준 날짜로 넘어간다', () => {
  expect(dayOnly(lateNightKst)).toBe('2026. 9. 22.')
  expect(recordAt(lateNightKst)).toContain('2026. 9. 22.')
  expect(noticeAt(lateNightKst)).toContain('9월 22일')
})

test('시각도 서울 기준이다', () => {
  // 브라우저 TZ를 따랐다면 UTC에서 15:30, 뉴욕에서 11:30이 나온다.
  expect(recordAt(lateNightKst)).toContain('12:30')
  expect(noticeAt(lateNightKst)).toContain('12:30')
})

test('채팅 목록의 "오늘"도 서울 기준으로 가른다', () => {
  // 같은 순간이 서울에서는 22일이므로, 22일 정오에 열면 오늘이라 시각만 나온다.
  expect(chatListAt(lateNightKst, Date.parse('2026-09-22T03:00:00Z'))).toContain('12:30')
  expect(chatListAt(lateNightKst, Date.parse('2026-09-23T03:00:00Z'))).toBe('9월 22일')
})

describe('sessionShort', () => {
  // 카드의 회차 표기. 예전 자체 포맷은 시간대가 없어 한국 밖 브라우저에서 시각이 달라졌다.
  it('UTC로 온 값을 서울 시각으로 짧게 적는다', () => {
    expect(sessionShort('2026-10-11T09:42:00Z')).toBe('10. 11. (일) 오후 6:42')
  })
})

describe('formatSeoul', () => {
  const at = (iso: string) => formatSeoul(iso, { hour: 'numeric', minute: '2-digit' })
  // 경계는 서울 기준 정오·자정이다. UTC 값으로 넣어 브라우저 시간대와 무관함도 같이 본다.
  it('ICU가 AM/PM을 내도 오전/오후로 적는다', () => {
    expect(at('2026-10-11T09:42:00Z')).toBe('오후 6:42')
    expect(at('2026-10-10T15:30:00Z')).toBe('오전 12:30')
    expect(at('2026-10-11T02:59:00Z')).toBe('오전 11:59')
    expect(at('2026-10-11T03:00:00Z')).toBe('오후 12:00')
  })
  it('낮 구분이 없는 형식은 그대로 둔다', () => {
    expect(formatSeoul('2026-10-11T09:42:00Z', { month: 'numeric', day: 'numeric' })).toBe('10. 11.')
  })
})
