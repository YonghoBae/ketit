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

const seoulHour = new Intl.DateTimeFormat('en-US', { timeZone: SEOUL, hour: 'numeric', hourCycle: 'h23' })

/**
 * 서울 시각을 ko-KR로 적되 **오전/오후는 직접 붙인다.** 같은 ko-KR이라도 ICU 빌드에 따라
 * 낮 구분이 `PM`으로 나온다 — node:22-alpine과 macOS Node 22(ICU 78.2) 둘 다 `PM 6:42`를
 * 냈고 브라우저·다른 Node는 `오후`를 냈다. 표기는 `오후`가 맞다(2026-09-24 팀 결정).
 */
export function formatSeoul(value: string | number | Date, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(value)
  const parts = new Intl.DateTimeFormat('ko-KR', { timeZone: SEOUL, ...options }).formatToParts(date)
  const period = Number(seoulHour.format(date)) < 12 ? '오전' : '오후'
  return parts.map((part) => (part.type === 'dayPeriod' ? period : part.value)).join('')
}

/** `10월 11일 (토) 오후 6:42` — 공연 회차처럼 "언제 가는가"를 읽는 자리. */
export function sessionAt(value: string | number | Date): string {
  return formatSeoul(value, {
    month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
  })
}

/** `10. 11. (토) 오후 6:42` — `sessionAt`과 같은 회차를 좁은 카드·칩에 싣는 자리. */
export function sessionShort(value: string | number | Date): string {
  return formatSeoul(value, {
    month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
  })
}

/** `2026. 10. 11. 오후 6:42` — 기록 시각처럼 연도가 필요한 자리. */
export function recordAt(value: string | number | Date): string {
  return formatSeoul(value, {
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

/** `2026. 10. 11.` — 시각이 뜻 없는 자리(공연 기간 등). */
export function dayOnly(value: string | number | Date): string {
  return new Date(value).toLocaleDateString('ko-KR', {
    timeZone: SEOUL, year: 'numeric', month: 'numeric', day: 'numeric',
  })
}

/** 10분 이하를 임박으로 본다. 색만 바꾸고 숫자는 그대로 둔다. */
const URGENT_MINUTES = 10

/**
 * `3시간 12분 남음` — 만료까지 남은 시간.
 *
 * 분 단위를 유지한다. 반올림해서 `약 3시간`으로 뭉개면 최대 1시간까지 틀린 값이 되고,
 * 만료는 기회를 놓치는 마감이라 정확히 알고 싶은 정보다. 초는 쓰지 않는다 — 매초
 * 리렌더에 숫자가 떨려 읽기 어렵다.
 *
 * `now`를 인자로 받는다. 목록이 1분마다 한 번 올려 주는 값이며, 카드마다 시계를 두지 않는다.
 */
export function remaining(value: string | number | Date, now: number): {
  text: string
  urgent: boolean
  expired: boolean
} {
  const ms = new Date(value).getTime() - now
  if (ms <= 0) return { text: '만료됨', urgent: false, expired: true }

  // 올림이다. 30초가 남았는데 "0분 남음"이라고 적으면 이미 끝난 것처럼 보인다.
  const minutes = Math.ceil(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  const text = hours > 0 ? `${hours}시간 ${minutes % 60}분 남음` : `${minutes}분 남음`
  return { text, urgent: minutes <= URGENT_MINUTES, expired: false }
}

/** `10월 11일 오후 06:42` — 알림 목록처럼 연도가 군더더기인 자리. */
export function noticeAt(value: string | number | Date): string {
  return formatSeoul(value, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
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
    return formatSeoul(date, { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString('ko-KR', { timeZone: SEOUL, month: 'long', day: 'numeric' })
}
