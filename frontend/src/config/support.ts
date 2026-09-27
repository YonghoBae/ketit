/**
 * 고객센터 이메일 문의 창구(`VITE_SUPPORT_EMAIL`).
 *
 * 주소는 코드에 적지 않는다 — 팀이 실제로 받는 메일함만 빌드 환경 변수로 넣는다.
 * 값이 없으면 null이고, 고객센터는 문의 버튼을 그리지 않는다.
 * 테스트가 `vi.stubEnv`로 바꿀 수 있게 모듈 상수가 아니라 호출할 때 읽는다.
 */
export function supportEmail(): string | null {
  const value = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim()
  return value ? value : null
}

/**
 * 문의 메일 초안. 답장에 필요한 최소한만 넣는다 — 회원 번호와 접속 주소.
 * 이메일·전화번호는 넣지 않는다(보내는 메일 주소가 이미 답장 주소다).
 */
export function supportMailto(email: string, context: { memberId: number | null; location: string }): string {
  const subject = '[KETIT 문의] '
  const body = [
    '문의 내용을 적어 주세요.',
    '',
    '',
    '---',
    `회원 번호: ${context.memberId ?? '로그인 전'}`,
    `접속 주소: ${context.location}`,
  ].join('\n')
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
