/** 경과 시간을 실제보다 크게 보이지 않도록 각 단계를 내림해 표시한다. */
export function relativeTime(isoDate: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(isoDate)) / 1000))
  if (seconds < 60) return '방금 전'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}분 전`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}시간 전`
  return `${Math.floor(hours / 24)}일 전`
}
