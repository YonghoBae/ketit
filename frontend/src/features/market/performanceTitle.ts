/** 제목과 공연장을 함께 표시할 때만 사용한다. 저장값·검색용 제목은 보존한다. */
export function performanceTitle(title: string, venueName: string | null): string {
  if (!venueName) return title
  let venue = venueName.trim()
  // 백필 전의 시설명 (시설명)도 비교한다. 시설명 자체의 중첩 괄호는 보존한다.
  if (venue.endsWith(')')) {
    let depth = 0
    for (let index = venue.length - 1; index >= 0; index--) {
      if (venue[index] === ')') depth++
      if (venue[index] === '(' && --depth === 0) {
        const facility = venue.slice(0, index).trim()
        const hall = venue.slice(index + 1, -1).trim()
        if (facility && facility === hall) venue = facility
        break
      }
    }
  }
  const suffix = /\[([^[\]]+)\]\s*$/.exec(title)
  if (!suffix || suffix[1].trim() !== venue) return title
  const shortened = title.slice(0, suffix.index).trimEnd()
  return shortened.trim() ? shortened : title
}
