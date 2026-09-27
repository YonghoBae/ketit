/** 최근 본·찜 바로가기에서 되돌아갈 수 있는 앱 화면이다. */
const allowedOrigins = new Set([
  '/',
  '/search',
  '/agents',
  '/my',
  '/ranking',
  '/lastcall',
  '/dutch',
  '/recent',
])

/** 플로팅 바로가기가 현재 화면을 복귀 경로로 넘길 수 있는지 판단한다. */
export function recentShortcutOrigin(pathname: string, search = ''): string | null {
  return allowedOrigins.has(pathname) ? `${pathname}${search}` : null
}

/** `location.state`에서 허용된 내부 복귀 경로만 꺼낸다. */
export function recentShortcutReturnTo(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null
  const returnTo = (state as { returnTo?: unknown }).returnTo
  if (typeof returnTo !== 'string' || !returnTo.startsWith('/') || returnTo.startsWith('//')) return null
  const url = new URL(returnTo, 'http://ketit.local')
  return allowedOrigins.has(url.pathname) ? `${url.pathname}${url.search}` : null
}
