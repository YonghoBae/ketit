import { useEffect } from 'react'
import { useNavigate } from 'react-router'

/**
 * 서비스워커가 보낸 이동 요청에서 앱 안 경로만 꺼낸다. `//evil.example`은 프로토콜 상대
 * 주소라 react-router가 아니라 브라우저가 다른 사이트로 해석할 수 있어 받지 않는다.
 */
export function appPathFromMessage(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const { type, path } = data as { type?: unknown; path?: unknown }
  if (type !== 'navigate' || typeof path !== 'string') return null
  if (!path.startsWith('/') || path.startsWith('//')) return null
  return path
}

/**
 * 알림을 누르면 `public/sw.js`가 열린 탭을 앞으로 가져오고 `{type:'navigate', path}`를 보낸다.
 * 워커가 `client.navigate()`로 문서를 새로 불러오면 쓰던 채팅 초안·분쟁 설명이 사라지므로,
 * 이동은 앱이 react-router로 한다. 이미 그 화면이면 아무것도 하지 않는다.
 */
export function useServiceWorkerNavigation() {
  const navigate = useNavigate()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const container = navigator.serviceWorker
    const onMessage = (event: MessageEvent) => {
      const path = appPathFromMessage(event.data)
      if (!path) return
      const { pathname, search, hash } = window.location
      if (path === pathname + search + hash) return
      navigate(path)
    }
    container.addEventListener('message', onMessage)
    // addEventListener만으로는 메시지 대기열이 문서 로드 전까지 열리지 않는다. 명시적으로 연다.
    container.startMessages?.()
    return () => container.removeEventListener('message', onMessage)
  }, [navigate])
}

/**
 * 이 경로를 가리키는 기기 알림을 알림 센터에서 지운다. 채팅방에 들어왔는데 그 방 알림이 남아
 * 있으면 이미 읽은 것을 또 읽으라는 말이 된다. tag는 서버가 알림함 행 id로 채워 방마다 다르므로
 * (WebPushChannel.tag) 방은 `sw.js`가 data에 담아 둔 `path`로 가린다.
 */
export async function closeDeviceNotifications(path: string): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration || typeof registration.getNotifications !== 'function') return
    const notifications = await registration.getNotifications()
    for (const notification of notifications) {
      const data = notification.data as { path?: unknown } | null
      if (data?.path === path) notification.close()
    }
  } catch {
    // 알림 정리는 덤이다. 실패해도 채팅은 그대로 쓸 수 있다.
  }
}
