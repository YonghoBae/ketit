import { expect, test } from 'vitest'
import { chatListAt, dayOnly, noticeAt, recordAt } from './datetime'

/*
 * 이 파일이 지키는 것은 포맷 모양이 아니라 **시간대**다. 브라우저 TZ를 따르면 해외에서 연
 * 화면만 주문 시각이 달라지고, 자정 근처 값은 날짜까지 하루 밀린다. CI와 팀 기계가 모두
 * 서울이라 그냥 두면 이 회귀를 잡지 못한다 — `TZ=UTC npm test`로도 같아야 한다.
 *
 * 오전/오후 같은 **낮 구분 표기는 단언하지 않는다.** 같은 CLDR 48에서도 ICU 빌드에 따라
 * `오전`과 `AM`으로 갈렸다(node:22-alpine 대 macOS Node 25). 시간대가 맞는지는 날짜와
 * 시:분만으로 충분히 증명된다.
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
