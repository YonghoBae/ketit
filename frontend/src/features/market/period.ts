const period = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' })

/**
 * 공연 카드의 기간 표시. 마켓 목록·최근 본 공연·찜 목록이 같이 쓴다.
 *
 * 하루만 하는 공연은 한 날짜만 적는다 — `12. 1. ~ 12. 1.`은 읽는 사람에게 아무것도 더해 주지 않는다.
 */
export function periodLabel(startsOn: string, endsOn: string) {
  const from = period.format(new Date(`${startsOn}T00:00:00+09:00`))
  const to = period.format(new Date(`${endsOn}T00:00:00+09:00`))
  return from === to ? from : `${from} ~ ${to}`
}
