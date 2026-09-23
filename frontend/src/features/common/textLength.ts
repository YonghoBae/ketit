/**
 * HTML maxLength가 막지 못하는 IME 조합 완료·테스트 이벤트·외부 값 주입까지 같은 상한으로
 * 제한한다. 서버의 Java String.length()/@Size와 같은 UTF-16 코드 유닛 기준이다.
 */
export function limitText(value: string, maxLength?: number): string {
  if (maxLength === undefined || maxLength < 0 || value.length <= maxLength) return value
  return value.slice(0, maxLength)
}
