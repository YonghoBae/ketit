/**
 * 상세 화면이 신뢰할 수 있는 내부 화면으로만 돌아가게 한다. `location.state`는
 * 브라우저 개발자 도구로 바꿀 수 있으므로, 임의 경로를 뒤로가기 대상으로 쓰지 않는다.
 */
export const CHAT_SEARCH_RETURN_TO = '/search/chat'

export function chatSearchReturnTo(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null
  const returnTo = (state as { returnTo?: unknown }).returnTo
  return returnTo === CHAT_SEARCH_RETURN_TO ? CHAT_SEARCH_RETURN_TO : null
}
