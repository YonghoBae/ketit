// 열린 탭을 넘겨받는다. 이 두 줄이 없으면 enablePush()에서 막 등록된 워커는 그 탭을
// 제어하지 않는 상태로 남고, notificationclick의 client.navigate()가 TypeError로 거절돼
// 사용자가 알림을 눌러도 원래 보던 화면에 머문다. skipWaiting은 덤으로, 새로 배포한
// sw.js가 모든 탭이 닫힐 때까지 waiting에 앉아 있는 문제도 없앤다.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  // 본문이 없거나 JSON이 아니어도 알림은 띄운다 — 조용히 삼키면
  // 사용자는 알림이 왔다는 사실조차 모른다.
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch { payload = {} }
  const title = payload.title || 'GETIT'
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
    // 이미 열린 창이 있으면 그리로 보낸다. 매번 새 창을 열면 탭이 쌓인다.
    for (const client of clients) {
      // navigate의 약속까지 waitUntil이 보게 이어 붙인다. focus만 넘기면 이동 도중
      // 워커가 종료될 수 있고, navigate의 거절을 아무도 보지 않는다.
      if ('focus' in client) return client.navigate(path).catch(() => {}).then(() => client.focus())
    }
    return self.clients.openWindow(path)
  }))
})
