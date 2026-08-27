# 잔여 23개 화면 전체 이관 계획

원본 `getit.html` @ `bbe9b00` = `<scratchpad>/getit-before.html`. 현재 `getit.html`은 모바일 레이아웃이 없어 참조본이 아니다.

이관 완료: `home` `detail` `agent-home` `agent-form-create` `agent-review` `agent-active` `trade` `escrow`.
남은 23개를 4개 웨이브로 나눈다. 웨이브끼리 파일이 겹치지 않는다.

## 원본 좌표

| 화면 | 줄 | 화면 | 줄 |
| --- | --- | --- | --- |
| `payment` | 3944 | `profile-edit` | 5462 |
| `search` | 4016 | `address-manage` | 5499 |
| `chat-list` | 4165 | `payment-methods` | 5532 |
| `chat-room` | 4212 | `notification-settings` | 5614 |
| `agent-chat` | 4280 | `support-center` | 5654 |
| `agent-chat-new` | 4308 | `purchase-history` | 5691 |
| `agent-match` | 4554 | `sales-history` | 5736 |
| `sell-create` | 4653 | `wishlist` | 5804 |
| `reverse-detail` | 4864 | `dispute` | 5146 |
| `reverse-setup` | 4948 | `seller-auction` | 5195 |
| `reverse-agent` | 5025 | `recent-viewed` | 5354 |
| `reviews-list` | 5421 | | |

각 화면은 다음 `class="screen"` 줄 직전까지다.

## 공통 규칙 (모든 웨이브)

- **크롬**: 내부 화면은 백바(뒤로 + 제목 + 우측 액션). 탭 목적지(`/`, `/search`, `/agents`, `/chat`, `/my`)는 타이틀 바 + 하단 탭. 원본 각 화면의 `.backbar` / `.header` / `.nav` 유무를 그대로 따른다. 크롬은 `AppShell.tsx`의 `chromeByRoute`가 소유하며 페이지는 크롬을 렌더링하지 않는다. 백바 제목이 상태에 따라 바뀌면 기존 오버라이드 훅을 쓴다.
- **하단 탭 활성**: `navActive.ts`가 정본. 새 라우트를 추가하면 여기에 매핑을 넣는다. `/my/*`는 MY, `/chat/*`는 채팅, `/agents/*`·`/reverse/*`는 예약구매.
- **데이터**: 모든 fixture는 `mockData.ts`, 세션 상태는 `store.tsx`. 페이지는 `useStore()`로만 접근하고 fixture 배열을 직접 import 하지 않는다. `won`·`searchTickets` 같은 순수 헬퍼는 예외.
- **상태 어휘 고정**: 주문은 `PAID | TICKET_SENT | CONFIRMED | DISPUTED | REFUND_PENDING | CANCELLED | REFUNDED`. 프로토타입이 만드는 전이는 `createOrder`→`PAID`, `confirmOrder`→`CONFIRMED`(`PAID`|`TICKET_SENT`에서만) 둘뿐이다. 웨이브 D의 분쟁 화면만 `DISPUTED` 전이를 새로 추가한다(ESCROW-STATE-006).
- **일어나지 않은 일을 완료로 표시하지 않는다.** 타임라인·진행 표시는 상태에서 파생하고, 건너뛴 단계는 `해당 없음`으로 사유와 함께 표시한다.
- **토큰**: `index.css`의 `@theme`만. 새 토큰 금지, raw hex 금지(기존 `accent-[#0ea668]` 예외).
- **대비 4.5:1 이상 전부.** `text-muted`·`text-muted2`는 이 기준 때문에 제거됐다 — 되살리지 않는다. 보조 문구는 `text-ink-secondary`. 원본 색이 기준 미달이면 기준이 이기고, 벗어난 지점을 보고서에 적는다.
- **터치 타겟 44px 이상. 390px 가로 스크롤 0.** 이미지는 명시적 `width`/`height` + aspect 클래스.
- **데스크톱(≥768px) 기존 화면 렌더링을 바꾸지 않는다.** 마켓 카드는 1280px에서 `276px` 4열.
- 타이머·`Date`·새 의존성 금지. 시각은 fixture 문자열.
- 폼 검증은 트러스트 경계다. 기존 두 메시지(`공연명을 입력해주세요.`, `상한가를 1원 이상으로 입력해주세요.`)는 그대로.
- `git add -A` 금지. `.claude/`·`docs/`·`CLAUDE.md`는 다른 세션 것이다.
- 화면당 최소 하나의 테스트: 라우트가 렌더링되고 핵심 데이터가 보인다.

## 웨이브 A — 채팅 (4화면)

라우트 `/chat`(목록), `/chat/:threadId`, `/agents/new/chat`, `/agents/:agentId/chat`.
파일: `pages/ChatListPage.tsx` `pages/ChatRoomPage.tsx` `pages/AgentChatPage.tsx` `features/chat/*` + 테스트.
fixture: 대화 스레드, 메시지, 가격제안 카드.

- `chat-room`은 1:1 거래 채팅이며 **가격제안** 카드를 포함한다. 제안 상태 어휘는 `PENDING | ACCEPTED | PAID | REJECTED | WITHDRAWN | EXPIRED`이며 확장 금지. 프로토타입은 제안 생성·수락만 만들고 나머지 상태는 fixture 표시용이다.
- `agent-chat-new`는 대화로 예약구매 조건을 만드는 흐름이다. 마지막에 `/agents/new`로 넘겨 폼을 채운 상태로 열거나, 조건 요약을 확정해 `addAgent`를 호출한다 — 둘 중 하나를 고르고 보고서에 사유를 적는다.
- 메시지 입력은 로컬 상태에 추가만 한다. 상대 응답을 자동 생성하지 않는다.

## 웨이브 B — MY (11화면)

라우트 `/my`, `/my/profile` `/my/wishlist` `/my/recent` `/my/reviews` `/my/purchases` `/my/sales` `/my/addresses` `/my/payments` `/my/notifications` `/my/support`.
파일: `pages/my/*.tsx` `features/my/*` + 테스트. 기존 `StubPage`를 쓰는 `/my` 라우트를 실제 화면으로 교체한다.
fixture: 사용자 프로필, 관심 티켓, 최근 본 티켓, 후기·신뢰등급, 구매/판매 내역, 주소록, 결제수단·정산계좌, 알림 설정, FAQ.

- `/my`(원본 `seller-auction`)가 MY 홈이며 나머지 10개로의 진입점을 갖는다.
- **결제수단 화면에 카드 번호 원문·CVC를 두지 않는다.** 마스킹된 표시(`현대카드 •••• 4921`)만 쓴다. 기존 주문 fixture의 문자열을 재사용한다.
- 알림 설정 토글은 로컬 상태다.
- 구매/판매 내역은 기존 `orders`에서 파생하고 별도 진실 원본을 만들지 않는다.
- 11개는 많다. 목록형 화면(`wishlist` `recent-viewed` `purchase-history` `sales-history`)이 구조를 공유하면 공통 컴포넌트로 묶되, 원본이 실제로 다르게 보이는 것을 억지로 합치지 않는다.

## 웨이브 C — 판매·역경매 (4화면)

라우트 `/sell`, `/reverse/new`, `/reverse/:id`, `/reverse/listings/:id`.
파일: `pages/SellCreatePage.tsx` `pages/reverse/*.tsx` `features/sell/*` `features/reverse/*` + 테스트.
fixture: 역경매 매물, 목표가 예약.

- `sell-create`는 판매 방식(일반/더치옥션)에 따라 폼이 갈린다. 매물 상태 어휘 `AVAILABLE | RESERVED | PAYMENT_PENDING | SUSPENDED_BY_POLICY | SOLD` 고정.
- **더치옥션 가격은 시간의 함수다.** 현재가를 fixture 고정값으로 표시하고 하락 틱을 시뮬레이션하지 않는다. 폼에서는 시작가·최저가·하락폭·하락간격을 입력받는다.
- **판매자가 배송비를 정할 수 없다**(ESCROW-AMT-002). 판매 등록 폼에 배송비 입력 항목을 두지 않는다.
- 등록은 로컬 상태에 추가만 한다.

## 웨이브 D — 결제·분쟁·매칭·검색 (4화면)

라우트 `/checkout/:ticketId`, `/trade/:orderId/dispute`, `/agents/:agentId/match`, `/search`.
파일: `pages/CheckoutPage.tsx` `pages/DisputePage.tsx` `pages/AgentMatchPage.tsx` `pages/SearchPage.tsx` + 테스트.

- **`payment`**: 티켓 상세의 구매 CTA가 지금은 주문을 바로 만든다. 원본처럼 확인 단계를 거치게 바꾼다 — `/checkout/:ticketId`에서 금액·양도방식·결제수단을 확인하고, 거기서 결제해야 `createOrder`가 호출된다. 기존 상세 화면 테스트가 이 흐름을 단언하므로 함께 고친다.
- **`dispute`**: `PAID`·`TICKET_SENT` 주문을 `DISPUTED`로 바꾼다(ESCROW-STATE-006). 고정 사유 선택과 증빙 첨부 자리를 만든다. `DISPUTED` 동안 구매확정·판매자취소·자동확정은 모두 거부되며, 화면에서 그 컨트롤을 감춘다. `store.tsx`에 `disputeOrder(orderId)`를 추가하되 `PAID`·`TICKET_SENT`에서만 동작하게 한다.
- **`search`**: 현재 `/search`는 마켓 홈을 재사용한다. 원본의 전용 검색 화면(AI 필터 포함)으로 교체한다. 기존 `/search` 테스트를 새 화면에 맞게 고친다.
- **`agent-match`**: 매칭 완료 화면. 자동결제(`AUTO_PAY`)와 알림전용(`NOTIFY_ONLY`)의 결과가 다르다 — 전자는 결제 완료, 후자는 결제 링크 제시. 원본을 따른다.

## 검증

각 웨이브 병합 후: 전체 스위트 + `npm run build` + `npm run lint`.
전체 완료 후: 실제 브라우저에서 31개 화면을 원본과 390px 대조. 블록 단위로 세고 남은 격차를 순위로 보고한다.
