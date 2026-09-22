const kstDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
})

/** 당일은 HH:MM:SS 카운트다운, 이후 공연은 한국 날짜 기준으로 표시한다. */
export function ddayLabel(sessionStartsAt: string, now: number): string | undefined {
  const startsAt = Date.parse(sessionStartsAt)
  if (!Number.isFinite(startsAt) || startsAt <= now) return undefined
  const day = kstDate.format(new Date(startsAt))
  const today = kstDate.format(new Date(now))
  const diff = Math.round((Date.parse(`${day}T00:00:00+09:00`) - Date.parse(`${today}T00:00:00+09:00`)) / 86400000)
  if (diff === 0) {
    const seconds = Math.ceil((startsAt - now) / 1000)
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map((value) => String(value).padStart(2, '0')).join(':')
  }
  if (diff === 1) return '내일'
  return `D-${diff}`
}
