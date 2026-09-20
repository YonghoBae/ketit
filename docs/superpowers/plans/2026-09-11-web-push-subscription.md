# 웹 푸시 2단계 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 브라우저에서 알림을 켜면 구독이 서버에 등록되고, 그다음 알림이 실제로 기기에 뜬다.

**Architecture:** 서버는 1단계에서 끝났다 — 대기줄·채널·재시도·VAPID 키까지 있고 엔드포인트 넷이 열려 있다. 이 작업은 **브라우저 쪽만** 만든다. 서비스워커가 푸시를 받아 알림을 띄우고, 설정 화면이 권한을 요청해 구독을 만들어 서버에 등록한다. 백엔드는 한 줄도 고치지 않는다.

**Tech Stack:** React 19 · Vite 8 · TypeScript · vitest · testing-library · Service Worker API · Push API

**Jira:** S15P21B105-124

**Branch:** `feature/S15P21B105-124-web-push-subscription`, `develop`에서 딴다.

## Global Constraints

- **백엔드를 고치지 않는다.** 엔드포인트 넷이 이미 계약이다. 프론트가 그 계약에 맞춘다.
- **구독 등록 본문의 필드 이름은 브라우저가 주는 그대로다** — `endpoint` · `p256dh` · `auth`. 이름을 바꿔 담으면 그 매핑이 또 하나의 계약이 된다(`PushSubscriptionRequest` javadoc).
- **서버는 이 기기가 구독 중인지 알려주지 않는다.** `GET /api/users/me/notification-settings`는 `{sms}` 하나뿐이다. 기기 상태는 `pushManager.getSubscription()`으로 **브라우저가 스스로 안다**. 서버에 물으면 "서버는 켜짐인데 이 기기는 아님"을 화면이 따로 처리해야 하고 그 상태가 갈라진다(`ACC-PUSH-003`).
- **권한이 없거나 구독하지 않은 회원에게 오류를 보이지 않는다.** 그들은 웹 알림함으로만 확인하며, 그것이 정상 상태다(`ACC-PUSH-004`).
- **`tag`는 서버가 채워 보낸다.** 서비스워커는 그 값을 `showNotification`에 그대로 넘기기만 한다 — 재시도로 인한 중복이 폰에서 한 건으로 합쳐지는 것은 브라우저가 같은 `tag`를 교체하기 때문이다. 값을 만들어내지 않는다.
- **iOS는 홈 화면에 설치해야 한다.** 사파리 탭에는 `PushManager`가 아예 없다. 기능 부재를 감지해 안내하고, 그 상태를 오류로 그리지 않는다.
- 공용 컴포넌트를 먼저 찾는다(`frontend/CLAUDE.md`). 화면 크롬은 `AppShell.tsx`의 `chromeByRoute` 한 곳에만 둔다.
- 커밋은 Conventional Commits, 한국어 본문, 제목 끝에 마침표 없음, Jira 키 없음.
- 검사는 `cd frontend && npm run lint && npm run test && npm run build`. **기준선은 실행해서 재고 그 값을 쓴다.**

---

## 사전 확인

`frontend/src/pages/my/NotificationSettingsPage.tsx`는 **껍데기다.** 34줄이고 `mockData`의 토글 목록을 로컬 상태로만 그린다. 파일 주석이 직접 말한다 — "토글은 로컬 상태다 — 서버도 store도 없다". 새 화면을 만드는 것이 아니라 **이 화면을 실제로 붙이는 일**이다.

`frontend/public/`에는 `favicon.svg`와 `assets`뿐이다. 서비스워커도 매니페스트도 없다.

---

## 파일 구조

### 새로 만드는 파일

| 경로 | 책임 |
|---|---|
| `frontend/public/sw.js` | 서비스워커. `push`와 `notificationclick` 둘만 다룬다 |
| `frontend/src/features/notifications/pushSubscription.ts` | 브라우저 API를 감싼 순수 함수들. 지원 여부·현재 구독·구독·해지 |
| `frontend/src/features/notifications/pushSubscription.test.ts` | 위 함수들의 테스트 |
| `frontend/src/features/notifications/PushToggle.tsx` | 알림 켜기·끄기 UI와 상태 문구 |
| `frontend/src/features/notifications/PushToggle.test.tsx` | 그 컴포넌트의 테스트 |

### 고치는 파일

| 경로 | 무엇을 |
|---|---|
| `frontend/src/api/account.ts` | 공개키 조회, 구독 등록·해지, 알림 설정 조회·변경 |
| `frontend/src/pages/my/NotificationSettingsPage.tsx` | 목업 토글을 걷어내고 실제 두 가지(웹 푸시·SMS)로 |
| `frontend/src/pages/my/NotificationSettingsPage.test.tsx` | 없으면 만든다 |
| `frontend/CLAUDE.md` | 테스트 파일 수, 서비스워커의 존재와 위치 |

---

## Task 1: 브라우저 API 감싸기

UI 없이 로직만 만든다. 이 층이 브라우저 API의 이상한 점을 전부 흡수해서 컴포넌트가 단순해진다.

**Files:**
- Create: `frontend/src/features/notifications/pushSubscription.ts`, `pushSubscription.test.ts`
- Modify: `frontend/src/api/account.ts`

**Interfaces:**
- Consumes: `GET /api/push/vapid-public-key` → `{publicKey}`(키 없으면 빈 문자열); `POST /api/push/subscriptions` 본문 `{endpoint, p256dh, auth}` → 204; `DELETE /api/push/subscriptions?endpoint=…` → 204
- Produces:
  - `pushSupport(): 'SUPPORTED' | 'NEEDS_INSTALL' | 'UNSUPPORTED'`
  - `currentSubscription(): Promise<PushSubscription | null>`
  - `enablePush(): Promise<'ENABLED' | 'DENIED' | 'UNCONFIGURED'>`
  - `disablePush(): Promise<void>`

- [ ] **Step 1: API 클라이언트를 더한다**

`frontend/src/api/account.ts`에 넣는다. 기존 메서드들의 형태를 그대로 따른다.

```ts
  /** VAPID 공개키. 키가 설정되지 않은 환경에서는 빈 문자열이 온다. 토큰이 필요 없다. */
  vapidPublicKey: () => apiRequest<{ publicKey: string }>('/api/push/vapid-public-key'),

  /**
   * 구독 등록. 필드 이름은 브라우저가 주는 그대로다 — 여기서 바꿔 담으면
   * 그 매핑이 또 하나의 계약이 된다.
   */
  registerPushSubscription: (token: string, body: { endpoint: string; p256dh: string; auth: string }) =>
    apiRequest<void>('/api/push/subscriptions', { method: 'POST', token, body }),

  /** 구독 해지. 이미 없는 구독이어도 204다. */
  unregisterPushSubscription: (token: string, endpoint: string) =>
    apiRequest<void>(`/api/push/subscriptions?endpoint=${encodeURIComponent(endpoint)}`, { method: 'DELETE', token }),

  notificationSettings: (token: string) =>
    apiRequest<{ sms: boolean }>('/api/users/me/notification-settings', { token }),

  updateNotificationSettings: (token: string, body: { sms: boolean }) =>
    apiRequest<{ sms: boolean }>('/api/users/me/notification-settings', { method: 'PATCH', token, body }),
```

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`pushSubscription.test.ts`. jsdom에는 `serviceWorker`도 `PushManager`도 없으므로 전부 스텁한다.

1. `serviceWorker`가 없으면 `pushSupport()`는 `UNSUPPORTED`.
2. `serviceWorker`는 있는데 `window.PushManager`가 없으면 `NEEDS_INSTALL` — **iOS 사파리 탭이 정확히 이 모양이다.**
3. 둘 다 있으면 `SUPPORTED`.
4. `enablePush()`가 권한 거절을 받으면 `DENIED`이고 서버를 부르지 않는다.
5. 공개키가 빈 문자열이면 `UNCONFIGURED`이고 구독을 만들지 않는다 — 키 없는 환경에서 브라우저에 권한부터 묻지 않는다.
6. 정상 경로에서 `pushManager.subscribe`가 `applicationServerKey`를 받고, 그 결과의 `endpoint`·`p256dh`·`auth`가 **그 이름 그대로** 서버로 간다.
7. 이미 구독이 있으면 새로 만들지 않고 그 구독을 서버에 다시 등록한다(같은 endpoint 재등록은 서버가 행을 늘리지 않는다).
8. `disablePush()`는 서버에서 해지하고 브라우저 구독도 `unsubscribe()`한다. 구독이 없으면 아무것도 하지 않고 오류도 아니다.

- [ ] **Step 3: 실패를 확인한다**

Run: `cd frontend && npm run test -- pushSubscription`
Expected: 모듈이 없어 실패.

- [ ] **Step 4: 구현한다**

`pushSubscription.ts`. 담을 것:

- **지원 판정.** `'serviceWorker' in navigator`와 `'PushManager' in window`를 따로 본다. 둘을 합쳐 판정하면 iOS 사파리 탭(서비스워커는 있고 PushManager만 없다)을 "미지원"으로 뭉뚱그려 안내할 말을 잃는다.
- **base64url → `Uint8Array` 변환.** `applicationServerKey`가 `ArrayBuffer`를 요구한다. 패딩(`=`)을 채우고 `-_`를 `+/`로 바꾼 뒤 `atob`. 이 변환을 빼먹으면 `subscribe`가 조용히 실패한다.
- **등록 순서.** 공개키를 먼저 받아 빈 문자열이면 거기서 끝낸다. 그다음 서비스워커를 등록하고, 권한을 묻고, 구독을 만들고, 서버에 등록한다.
- **`getSubscription()`을 먼저 본다.** 이미 있으면 재사용한다. 브라우저는 같은 키로 다시 `subscribe`를 불러도 같은 구독을 주지만, 한 번 더 묻지 않는 편이 빠르고 권한 대화가 뜨지 않는다.

`PushSubscription.toJSON()`이 `{endpoint, keys: {p256dh, auth}}`를 준다. 서버 DTO는 평평한 세 필드이므로 그 자리에서 펴서 보낸다.

- [ ] **Step 5: 통과를 확인한다**

Run: `cd frontend && npm run test -- pushSubscription`
Expected: PASS

- [ ] **Step 6: 커밋한다**

```bash
git add frontend/src/features/notifications frontend/src/api/account.ts
git commit -m "feat(frontend): 웹 푸시 구독을 만들고 서버에 등록한다

브라우저 API의 이상한 점을 이 층이 흡수한다 — base64url 공개키를
Uint8Array로 바꾸는 변환, 이미 있는 구독의 재사용, 그리고 서비스워커
지원과 PushManager 지원을 따로 보는 것.

둘을 합쳐 판정하지 않는 이유는 iOS 사파리 탭이 서비스워커는 있고
PushManager만 없는 모양이기 때문이다. 뭉뚱그리면 '홈 화면에 추가하면
된다'고 안내할 수 없다.

공개키가 빈 문자열이면 권한을 묻기 전에 끝낸다. 키가 없는 환경에서
사용자에게 알림 권한부터 요구하지 않는다."
```

---

## Task 2: 서비스워커

**Files:**
- Create: `frontend/public/sw.js`

**Interfaces:**
- Consumes: 서버가 보내는 본문 `{title, body, path, tag}`(`docs/integrations/web-push-contract.md` §발송 파라미터)
- Produces: 없음

- [ ] **Step 1: 서비스워커를 쓴다**

`frontend/public/sw.js`. **빌드를 거치지 않고 그대로 제공되는 파일이므로** TypeScript도 번들러 문법도 쓰지 않는다.

다룰 이벤트는 둘뿐이다.

```js
self.addEventListener('push', (event) => {
  // 본문이 없거나 JSON이 아니어도 알림은 띄운다 — 조용히 삼키면
  // 사용자는 알림이 왔다는 사실조차 모른다.
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch (error) { payload = {} }
  const title = payload.title || 'GETIT'
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || '',
    // 서버가 채워 보낸 값을 그대로 쓴다. 같은 tag의 알림은 브라우저가
    // 교체하므로, 재시도로 두 번 온 같은 알림이 한 건으로 보인다.
    tag: payload.tag || undefined,
    data: { path: payload.path || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = (event.notification.data && event.notification.data.path) || '/'
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    // 이미 열린 창이 있으면 그리로 보낸다. 매번 새 창을 열면 탭이 쌓인다.
    for (const client of clients) {
      if ('focus' in client) { client.navigate(path); return client.focus() }
    }
    return self.clients.openWindow(path)
  }))
})
```

`install`과 `activate`에 캐싱을 넣지 않는다. **이 서비스워커의 일은 푸시를 받는 것뿐이다** — 오프라인 캐싱은 별개의 결정이고, 잘못 넣으면 배포 후에도 옛 화면이 뜨는 사고가 난다.

- [ ] **Step 2: 손으로 확인한다**

Run: `cd frontend && npm run build && npm run preview`
브라우저 개발자 도구 → Application → Service Workers에서 등록되는지 본다. 자동 테스트로는 서비스워커 자체를 돌릴 수 없으므로 이 단계는 눈으로 본다. 확인한 내용을 보고서에 적는다.

- [ ] **Step 3: 커밋한다**

```bash
git add frontend/public/sw.js
git commit -m "feat(frontend): 푸시를 받아 알림을 띄우는 서비스워커

push와 notificationclick 둘만 다룬다. 캐싱은 넣지 않는다 — 이 워커의
일은 푸시를 받는 것뿐이고, 캐싱은 배포 후에도 옛 화면이 뜨는 사고를
부르는 별개의 결정이다.

tag는 서버가 채워 보낸 값을 그대로 넘긴다. 같은 tag의 알림을 브라우저가
교체하므로 재시도로 두 번 온 알림이 폰에서 한 건으로 보인다.

본문이 깨져 있어도 알림은 띄운다. 조용히 삼키면 사용자는 알림이 왔다는
사실조차 모른다."
```

---

## Task 3: 설정 화면

**Files:**
- Create: `frontend/src/features/notifications/PushToggle.tsx`, `PushToggle.test.tsx`
- Modify: `frontend/src/pages/my/NotificationSettingsPage.tsx`, `NotificationSettingsPage.test.tsx`(없으면 생성), `frontend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1의 네 함수, `accountApi.notificationSettings`·`updateNotificationSettings`
- Produces: 없음

- [ ] **Step 1: 지금 화면을 읽는다**

`NotificationSettingsPage.tsx`는 34줄짜리 껍데기다 — `mockData`의 `notificationSettings` 목록을 로컬 상태 토글로 그리고 서버에 아무것도 보내지 않는다. **그 목업 목록을 걷어내고** 실제 두 가지로 바꾼다.

`USE_MOCK_API`가 이 화면에서 어떻게 동작하는지 먼저 확인한다. 목업에서 실제 서버를 부르면 시연에서 오류가 뜬다 — 이 리포에서 이미 두 번 겪은 함정이다. 같은 패턴을 쓰는 다른 화면(`SettlementAccountPanel`, `PhoneVerificationPanel`)을 보고 맞춘다.

- [ ] **Step 2: `PushToggle`을 만든다**

상태가 넷이고 각각 다른 것을 보여준다.

| `pushSupport()` | 보여줄 것 |
|---|---|
| `UNSUPPORTED` | "이 브라우저는 푸시 알림을 지원하지 않습니다. 웹 알림함에서 확인해주세요." 토글 없음 |
| `NEEDS_INSTALL` | "홈 화면에 추가한 뒤 그 아이콘으로 열면 푸시 알림을 받을 수 있습니다." 토글 없음 |
| `SUPPORTED` · 구독 있음 | 켜짐 토글. 끄면 `disablePush()` |
| `SUPPORTED` · 구독 없음 | 꺼짐 토글. 켜면 `enablePush()` |

`enablePush()`의 결과에 따라:
- `ENABLED` → 켜짐으로 바꾸고 "이 기기로 알림을 받습니다"
- `DENIED` → "브라우저에서 알림을 차단했습니다. 브라우저 설정에서 허용해주세요." **오류로 그리지 않는다** — 사용자가 선택한 것이고 웹 알림함은 그대로 동작한다
- `UNCONFIGURED` → "지금은 푸시 알림을 보낼 수 없습니다." 조용히 꺼진 상태로 둔다

**어느 경우에도 붉은 오류 화면을 띄우지 않는다.** 푸시를 못 받는 것은 실패가 아니라 하나의 상태다(`ACC-PUSH-004`).

- [ ] **Step 3: 페이지를 고친다**

두 절로 만든다.

**푸시 알림** — `PushToggle`. 위 상태들.
**SMS 알림** — `GET /api/users/me/notification-settings`의 `sms`를 토글. 바꾸면 `PATCH`. **인증된 번호가 없으면 켜도 문자가 가지 않는다**(`ACC-PHONE-004`)는 것을 한 줄로 안내한다.

`mockData`의 `notificationSettings` 목록은 더 이상 쓰지 않는다. 다른 곳에서 쓰는지 grep하고, 안 쓰면 지운다.

- [ ] **Step 4: 테스트를 쓴다**

`PushToggle.test.tsx`:

1. `UNSUPPORTED`면 토글이 없고 안내만 있다.
2. `NEEDS_INSTALL`이면 홈 화면 추가 안내가 보이고 토글이 없다.
3. 구독이 있으면 켜짐으로 그려진다.
4. 켜기를 누르면 `enablePush()`가 불리고 성공 시 켜짐이 된다.
5. `DENIED`면 안내 문구가 뜨고 **`role="alert"`가 아니다** — 오류가 아니다.
6. `UNCONFIGURED`면 조용히 꺼진 상태다.
7. 끄기를 누르면 `disablePush()`가 불린다.

`NotificationSettingsPage.test.tsx`:

8. 두 절이 모두 보인다.
9. SMS 토글을 바꾸면 `PATCH`가 그 값으로 불린다.
10. 설정 조회가 실패해도 푸시 절은 정상 동작한다 — 한쪽 실패가 다른 쪽을 막지 않는다.

- [ ] **Step 5: 검사를 돌린다**

```bash
cd frontend && npm run lint && npm run test && npm run build
```

- [ ] **Step 6: `frontend/CLAUDE.md`를 갱신한다**

테스트 파일 수를 실측으로 고치고, `public/sw.js`가 서비스워커이며 **빌드를 거치지 않는 파일**이라는 것을 적는다. 그 사실을 모르면 다음 사람이 거기에 TypeScript를 쓴다.

- [ ] **Step 7: 커밋한다**

```bash
git add frontend/
git commit -m "feat(frontend): 알림 설정에서 푸시를 켜고 끈다

목업 토글 목록을 걷어내고 실제 두 가지로 바꿨다 — 이 기기의 푸시
구독과 SMS 수신 여부.

푸시가 켜져 있는지는 서버에 묻지 않고 브라우저에게 묻는다. 구독은
기기마다 다른데 서버가 알려주면 '서버는 켜짐인데 이 기기는 아님'을
화면이 따로 처리해야 하고 그 상태가 갈라진다.

푸시를 못 받는 경우를 오류로 그리지 않는다. 지원하지 않는 브라우저,
홈 화면 설치가 필요한 iOS, 권한을 거절한 사용자 모두 웹 알림함으로
알림을 확인하며 그것이 정상 상태다."
```

---

## 실행 후 (사람이 판단한다)

- 개발 서버에 배포한 뒤 **실제로 켜 보고 알림을 한 번 받아 본다.** 켜면 `push_subscription`에 행이 생겨야 하고, 그다음 알림이 기기에 떠야 한다.
- iOS는 사파리에서 홈 화면에 추가한 뒤 그 아이콘으로 열어야 한다. 탭에서 토글이 안 보이는 것이 정상이다.
- MR 제목 `feat(frontend): 웹 푸시 구독과 알림 설정 [S15P21B105-124]`. 자동 CI가 없으므로 실행한 명령과 결과를 본문에 적는다.
