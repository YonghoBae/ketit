/**
 * 입력한 휴대전화번호를 서버가 받는 `01012345678` 꼴로 바꾼다.
 *
 * 숫자만 남기는 것으로는 부족하다 — 브라우저·비밀번호 관리자의 `autocomplete="tel"`은 번호를
 * 국제 형식(`+82 10-1234-5678`)으로 채우는 일이 흔하고, 그 숫자만 남기면 `821012345678`이 되어
 * "010으로 시작" 규칙에 걸린다. 국가번호 `82`를 국내 접두 `0`으로 되돌린다. 국내 번호는
 * `0`으로 시작하므로 `82`로 시작하는 숫자열은 국제 형식일 수밖에 없어 오판할 여지가 없다.
 * `+82 (0)10-…`·`+82 010-…`처럼 `0`을 남겨 적은 꼴도 있어, 이미 `0`이 있으면 하나만 둔다.
 */
export function normalizePhoneNumber(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (!digits.startsWith('82')) return digits
  const national = digits.slice(2)
  return national.startsWith('0') ? national : `0${national}`
}
