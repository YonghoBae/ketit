/**
 * 화면에 쓰는 날짜·시각 표기. **여기 말고 다른 데서 만들지 않는다.**
 *
 * <p>같은 공연 회차가 화면마다 `2026-10-11 18:42`, `2026년 10월 11일 오후 6:42`,
 * `10. 11. 오후 06:42` 세 모양으로 나오고 있었다. 읽는 사람은 같은 값이라는 것을 매번
 * 다시 확인해야 한다.
 *
 * <p>시간대는 항상 서울이다. 서버는 UTC로 주고 사용자는 전원 국내다 — 브라우저 시간대를
 * 따르면 해외에서 연 화면만 회차 시각이 달라진다.
 */
const SEOUL = 'Asia/Seoul'

/** `10월 11일 (토) 오후 6:42` — 공연 회차처럼 "언제 가는가"를 읽는 자리. */
export function sessionAt(value: string | number | Date): string {
  return new Date(value).toLocaleString('ko-KR', {
    timeZone: SEOUL, month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
  })
}

/** `2026. 10. 11. 오후 6:42` — 기록 시각처럼 연도가 필요한 자리. */
export function recordAt(value: string | number | Date): string {
  return new Date(value).toLocaleString('ko-KR', {
    timeZone: SEOUL, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

/** `2026. 10. 11.` — 시각이 뜻 없는 자리(공연 기간 등). */
export function dayOnly(value: string | number | Date): string {
  return new Date(value).toLocaleDateString('ko-KR', {
    timeZone: SEOUL, year: 'numeric', month: 'numeric', day: 'numeric',
  })
}

/** `10월 11일 오후 06:42` — 알림 목록처럼 연도가 군더더기인 자리. */
export function noticeAt(value: string | number | Date): string {
  return new Date(value).toLocaleString('ko-KR', {
    timeZone: SEOUL, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

const kstDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: SEOUL, year: 'numeric', month: '2-digit', day: '2-digit',
})

/**
 * 채팅 목록의 마지막 메시지 시각. 오늘이면 `오후 06:42`, 아니면 `10월 11일`.
 *
 * <p>"오늘인가"도 서울 기준으로 본다. `Date`의 getMonth·getDate·toDateString은 전부
 * 브라우저 시간대라, 해외에서 열면 어젯밤 메시지가 오늘로 붙거나 날짜가 하루 밀린다.
 */
export function chatListAt(value: string | number | Date, now: number = Date.now()): string {
  const date = new Date(value)
  if (kstDate.format(date) === kstDate.format(new Date(now))) {
    return date.toLocaleTimeString('ko-KR', { timeZone: SEOUL, hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString('ko-KR', { timeZone: SEOUL, month: 'long', day: 'numeric' })
}
