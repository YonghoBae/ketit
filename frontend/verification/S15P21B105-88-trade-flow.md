# S15P21B105-88 일반 거래 전체 흐름 검증

## 1. 판정

**실제 환경 E2E: BLOCKED(미수행)**

이 문서는 개별 화면 테스트를 일반 거래 전체 흐름의 통과 근거로 대체하지 않는다. 2026-09-04 현재 저장소와 로컬 실행 환경을 점검했으나 실제 백엔드, 두 사용자 계정, 금융 테스트 수단이 준비되지 않았고 실제 주문 상태 변경 화면도 끝까지 연결되지 않아 실환경 시나리오를 수행할 수 없었다.

- `http://127.0.0.1:5173`: 연결 실패(프론트 개발 서버 미기동).
- `http://127.0.0.1:8080`, `/actuator/health`: 연결 실패(백엔드 미기동).
- 기본 `.env.example`: `VITE_USE_MOCK_API=true`. 메모리 예시는 서버 저장·새로고침 유지 검증에 사용할 수 없다.
- 저장소에 실제 판매자·구매자 테스트 계정, 카드 테스트값, 1원 인증 확인 수단이 제공되지 않았다.
- 따라서 서버 내부 상태나 금액이 화면과 일치한다고 판정하지 않았고, 백엔드 인수조건도 통과로 기록하지 않았다.

## 2. 실환경 재검증 준비 조건

- 프론트: `VITE_USE_MOCK_API=false`, 실제 `VITE_API_BASE_URL`, Toss 테스트 클라이언트 키를 설정한다.
- 백엔드와 DB를 기동하고 브라우저에서 접근 가능한 상태인지 확인한다.
- 서로 다른 실제 테스트 사용자 A(판매자), B(구매자)를 준비한다.
- 사용자 A: 휴대전화 인증, 인증 완료 정산계좌, 활성 페널티 결제수단을 준비한다.
- 사용자 B: 휴대전화 인증과 구매 가능한 Toss 테스트 결제수단을 준비한다.
- 공연 시작 전이고 일반 매물 등록이 가능한 공연·회차를 준비한다.
- 비밀번호, 인증코드, 카드 원문, `paymentKey`는 보고서·로그·스크린샷에 남기지 않는다.

## 3. 핵심 시나리오와 증거

아래의 모든 단계는 동일한 `listingId`, `orderId`, `roomId`를 따라가며 검증한다. 각 변경 뒤 새로고침과 URL 직접 진입을 수행하고, 응답의 `version`, 상태, 금액을 화면과 비교한다.

| 단계 | 사용자 경로 | 서버 근거 | 확인 항목 | 현재 판정 |
|---|---|---|---|---|
| 계좌·카드 | A `/my/payments` | `GET/POST /api/linked-accounts`, `POST /api/linked-accounts/{id}/verify`, 결제수단 API | 계좌 `verified`, 카드 `ACTIVE`; 새로고침 유지 | 미수행 |
| 매물 등록 | A `/sell` | `POST /api/listings` | 일반 매물, 전량·좌석·전달방법·가격; 반환 `listingId/version/status` | 미수행 |
| 검색·상세 | B `/search` → `/tickets/{listingId}` | `GET /api/search/listings`, `GET /api/listings/{listingId}` | 등록 매물 노출, 가격·수량·배송비 일치, 직접 진입 유지 | 미수행 |
| 구매 | B `/checkout/{listingId}` | `POST /api/listings/{listingId}/purchase`, 필요 시 `GET /api/payments/{paymentId}` | 동일 UUID의 Toss `orderId`/`Idempotency-Key`, 서버 `PAID`와 `orderId`, 화면 총액 | 미수행 |
| 주문 조회 | A/B `/trade/{orderId}` | `GET /api/orders/{orderId}` | 역할별 `allowedActions`, 결제·포인트·배송비·주문 상태, 새로고침 유지 | **프론트 연결 누락** |
| 주문 채팅 | A/B `/trade/{orderId}` → `/chat/{roomId}` | 채팅방·메시지 API와 `/ws-chat` | 양쪽 송수신, 읽음, 새로고침 후 메시지 유지 | 미수행 |
| 전달 표시 | A `/trade/{orderId}` | `POST /api/orders/{orderId}/ticket-sent` | `PAID → TICKET_SENT`, 최신 `version`, B 화면 동기화 | **프론트 동작 누락** |
| 구매확정 | B `/trade/{orderId}` | `POST /api/orders/{orderId}/confirm` | `TICKET_SENT → CONFIRMED`, 정산 상태·금액, 중복 클릭 방지 | **프론트 동작 누락** |
| 리뷰 | B `/trade/{orderId}/review` | `POST /api/orders/{orderId}/reviews` | 확정 주문·구매자만 가능, 1회 작성, 판매자 리뷰 재조회 | 선행 단계 차단으로 미수행 |

## 4. 확인된 프론트 연결 문제

### F1. 실제 구매·판매 주문 목록이 서버를 조회하지 않는다

`/my/purchases`의 `PurchaseHistoryPage`와 `/my/sales`의 `SalesHistoryPage`는 `useStore()`의 메모리 예시 데이터만 사용한다. `VITE_USE_MOCK_API=false`여도 `GET /api/orders`, `GET /api/seller/orders`를 호출하지 않으므로 실제 주문 발견, 페이지 이동, 새로고침 유지 여부를 검증할 수 없다.

### F2. 실제 숫자형 주문 상세에 상태 변경 UI가 없다

`/trade/{orderId}`에서 숫자 ID는 `OrderChatSummary`로 분기한다. 이 화면은 `GET /api/orders/{orderId}` 결과 중 주문 번호·상태와 채팅 링크만 표시한다. 서버가 내려주는 금액·배송비·포인트·결제·환불·정산 상태와 `allowedActions`를 표시하지 않는다.

### F3. 전달 표시와 구매확정 API가 화면에서 호출되지 않는다

`tradeApi.markTicketSent`와 `tradeApi.confirmOrder` 함수는 존재하지만 실제 숫자형 주문 화면에서 호출하는 버튼이 없다. 기존 버튼은 문자열 예시 주문에 사용하는 `PrototypeTradePage`와 메모리 `useStore()`에만 연결된다. 따라서 실제 주문을 `PAID → TICKET_SENT → CONFIRMED`로 진행할 수 없다.

이 문제들은 88번 검증 범위에서 임의 수정하지 않았다. 관련 주문 관리 스토리의 프론트 구현이 반영된 뒤 같은 시나리오를 다시 실행해야 한다.

## 5. 자동 검증 기록

2026-09-04, `frontend/`에서 실행했다.

- `npm.cmd run lint`: 종료 코드 0. 기존 Fast Refresh 경고 3건이 있으며 오류는 없다.
- `npm.cmd run build`: 종료 코드 0. Vite 번들 크기 경고 1건이 있으며 빌드는 성공했다.
- `npm.cmd run test -- --run` 첫 실행: 53개 파일 중 52개 통과, 506개 테스트 중 505개 통과. `SellCreatePage.test.tsx`의 `keeps partial OCR values when the seller searches for an unmatched performance`가 5초 타임아웃으로 실패했다.
- 실패 파일 단독 재실행: 1개 파일, 9개 테스트 모두 통과.
- 전체 재실행: 동일 테스트가 다시 5초 타임아웃으로 실패했다. 전체 스위트는 통과로 기록하지 않는다. 기능 단언 실패는 확인되지 않았지만 전체 실행 시 반복되는 성능·격리 문제로 별도 조사가 필요하다.

## 6. 완료 조건

- [ ] 실제 사용자 A/B와 실제 API 모드로 전 과정을 수행한다.
- [ ] 모든 단계의 ID·상태·version·금액을 민감정보 없이 기록한다.
- [ ] 상태 변경마다 상대 사용자 화면, 새로고침, URL 직접 진입을 확인한다.
- [ ] 구매자 결제 총액과 서버 주문의 티켓금액·배송비·포인트·카드 청구액을 대조한다.
- [ ] 판매자 정산 예정액과 구매확정 후 정산 상태를 대조한다.
- [ ] 주문 채팅 메시지가 양쪽 화면과 재접속 후 동일한지 확인한다.
- [ ] 구매확정 후 리뷰 1회 작성 및 판매자 리뷰 목록 반영을 확인한다.
- [ ] F1~F3 연결 누락을 해결한 관련 스토리가 develop에 반영된다.
- [ ] 전체 프론트 테스트의 반복 타임아웃 원인을 해결하고 통과 결과를 기록한다.
