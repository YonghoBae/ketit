const DAY = 86_400_000
/** 한국은 서머타임이 없어 +9시간 고정으로 충분하다. `Intl`로 달력 날짜를 비교하면 문자열을 다시 쪼개야 한다. */
const KST_OFFSET = 9 * 60 * 60 * 1000

function kst(ms: number) {
  const shifted = new Date(ms + KST_OFFSET)
  return {
    day: Math.floor((ms + KST_OFFSET) / DAY),
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    date: shifted.getUTCDate(),
    time: `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`,
  }
}

/**
 * 최근 본 공연 행의 "언제 봤나"(`viewedAt`, `PERF-VIEW-004`). 날짜 경계는 Asia/Seoul이다.
 *
 * 오늘은 시각까지(`오늘 14:10 봄`), 어제는 `어제 봄`, 같은 해는 `9월 17일 봄`, 다른 해는 연도를
 * 붙인다. 목록이 최근 순이라 읽는 사람이 원하는 건 정확한 시각보다 "얼마나 전인가"다 — 시각은
 * 오늘 안에서만 구별에 도움이 된다.
 */
export function viewedAtLabel(iso: string, now: number) {
  const seen = kst(Date.parse(iso))
  const today = kst(now)
  if (seen.day === today.day) return `오늘 ${seen.time} 봄`
  if (seen.day === today.day - 1) return '어제 봄'
  if (seen.year === today.year) return `${seen.month}월 ${seen.date}일 봄`
  return `${seen.year}년 ${seen.month}월 ${seen.date}일 봄`
}
