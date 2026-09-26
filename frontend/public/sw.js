// 열린 탭을 넘겨받는다. 이 두 줄이 없으면 enablePush()에서 막 등록된 워커는 그 탭을
// 제어하지 않는 상태로 남는다. skipWaiting은 새로 배포한 sw.js가 모든 탭이 닫힐 때까지
// waiting에 앉아 있는 문제도 없앤다.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  // 본문이 없거나 JSON이 아니어도 알림은 띄운다 — 조용히 삼키면
  // 사용자는 알림이 왔다는 사실조차 모른다.
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch { payload = {} }
  const title = payload.title || 'KETIT'
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || '',
    // 서버가 채워 보낸 값을 그대로 쓴다. 같은 tag의 알림은 브라우저가
    // 교체하므로, 재시도로 두 번 온 같은 알림이 한 건으로 보인다.
    tag: payload.tag || undefined,
    // ponytail: icon·badge가 없다 — public/에 래스터 아이콘이 없어 안드로이드는 브라우저
    // 기본 마크와 기본 상태표시줄 배지를 보여준다. icon-192.png·badge-72.png를 넣게 되면
    // icon: '/icon-192.png', badge: '/badge-72.png'를 여기 추가한다.
    data: { path: payload.path || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = (event.notification.data && event.notification.data.path) || '/'
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    // 이미 열린 창이 있으면 그리로 보낸다. 매번 새 창을 열면 탭이 쌓인다. 보고 있던 창이 먼저다.
    const client = clients.find((c) => c.focused) || clients.find((c) => c.visibilityState === 'visible') || clients[0]
    if (!client) return self.clients.openWindow(path)
    // client.navigate()를 쓰지 않는다. 문서를 새로 불러와 쓰던 채팅 초안·분쟁 설명이 사라진다.
    // 앞으로 가져온 뒤 경로만 알리고, 이동은 앱이 라우터로 한다(features/notifications/deviceNotifications.ts).
    // focus가 거절돼도(창이 이미 앞이거나 브라우저가 막음) 이동은 알린다.
    const tell = () => client.postMessage({ type: 'navigate', path })
    return Promise.resolve('focus' in client ? client.focus() : undefined).then(tell, tell)
  }))
})
