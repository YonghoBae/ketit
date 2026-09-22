const kstDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
})

/** 당일은 남은 시간을 올림하고, 이후 공연은 한국 날짜 기준으로 표시한다. */
export function ddayLabel(sessionStartsAt: string, now: number): string | undefined {
  const startsAt = Date.parse(sessionStartsAt)
  if (!Number.isFinite(startsAt) || startsAt <= now) return undefined
  const day = kstDate.format(new Date(startsAt))
  const today = kstDate.format(new Date(now))
  const diff = Math.round((Date.parse(`${day}T00:00:00+09:00`) - Date.parse(`${today}T00:00:00+09:00`)) / 86400000)
  if (diff === 0) return `D-${Math.ceil((startsAt - now) / 3600000)}시간`
  if (diff === 1) return '내일'
  return `D-${diff}`
}
