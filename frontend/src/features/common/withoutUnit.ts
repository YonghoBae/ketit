/**
 * 칸 끝의 단위를 뗀 값. `A구역`·`12열`처럼 적으면 제안하고, 단위만 있거나 단위로 끝나지 않으면
 * `null`이다. 자동구매 조건은 정확히 일치로 대조하므로(`AP-MATCH-005`) 구매자가 적는 `A`와
 * 판매자가 적은 `A구역`은 서로 다른 자리가 된다. 강제로 떼지는 않는다 — `가구역`처럼 단위까지가
 * 이름인 공연장도 있어 적는 사람이 고른다. 판매 등록과 자동구매 등록이 같이 쓴다 — 두 화면이
 * 같은 모양을 권해야 표기가 수렴한다.
 */
export function withoutUnit(value: string, unit: string): string | null {
  const trimmed = value.trim()
  if (!trimmed.endsWith(unit)) return null
  const rest = trimmed.slice(0, -unit.length).trim()
  return rest || null
}
