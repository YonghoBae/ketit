/**
 * 구역 값에 단위를 붙인다 — `2` → `2구역`, `A` → `A구역`. 판매 등록은 구역을 `trim()`만 해서
 * 저장하고 대표 모양은 `A`지만 `A 구역`·`A구역`도 허용하므로(`LIST-REG-004`), 이미 `구역`으로
 * 끝나는 값은 그대로 둔다. 단위 없이 이어붙이면 `2층 2 2열`처럼 층·열 사이의 숫자가 무엇인지
 * 알 수 없었다. 값이 없으면 빈 문자열이라 `filter(Boolean)`에서 빠진다.
 */
export function zoneLabel(zone: string | null | undefined): string {
  const value = zone?.trim() ?? ''
  if (!value) return ''
  return value.endsWith('구역') ? value : `${value}구역`
}
