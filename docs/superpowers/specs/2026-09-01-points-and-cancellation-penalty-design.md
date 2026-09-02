# 포인트 시스템 + 판매자 취소 페널티 설계

> 브레인스토밍 결과. 승인 후 `escrow-order-requirements.md`·`listing-requirements.md`·`account-requirements.md`(참조만)·`erd/getit-erd.md`·`trade-api.md`·`listing-api.md`·리뷰표·`README.md`에 반영한다.

## 배경

크림·번개장터 조사 결과, 크림은 판매자 귀책 취소 시 판매자에게 카드로 페널티를 걷고 그 절반을 구매자에게 포인트로 보상한다. GETIT은 지금 이 처벌이 없다 — 판매자가 티켓 전송 전 취소해도 신뢰도 기록만 남고 금전 페널티가 없다. 현금(계좌 이체) 보상은 세무상 기타소득 원천징수 이슈와 구매자 계좌 연결 요구라는 큰 부수 비용이 있어(스펙 밖 상세 논의 참고), 포인트 방식으로 채택한다.

## 범위

**포함**: 판매자 취소(`POST /api/orders/{orderId}/cancel`) 시 판매자 카드에 주문금액의 10%를 페널티로 청구하고, 성공하면 그 전액을 구매자 포인트로 적립한다. 포인트는 수동구매·가격제안 결제에서 결제 금액 일부로 쓸 수 있다.

**제외**:
- 분쟁(`POST /api/admin/disputes/{disputeId}/resolve`)의 `BUYER_WON` 판정은 이 페널티 대상이 아니다 — 이미 판매 정지(7일·30일·영구)라는 별도 처벌 체계가 있어 이중 처벌이 된다.
- 포인트 현금화(계좌 인출)는 만들지 않는다 — 결제 차감에만 쓴다.
- 자동구매 에이전트는 포인트 사용 대상이 아니다 — 사람이 없을 때 체결되는 구조라 그 시점에 포인트 사용 여부를 판단할 주체가 없다.
- 포인트 만료는 만들지 않는다.

## 결정된 사항

1. **판매자도 이제 결제수단(카드) 등록이 필요하다.** 매물 등록 전제조건이 "인증 계좌"(`LIST-REG-007`)에 "활성 결제수단"이 추가된다. 새 엔드포인트를 만들지 않고 기존 `POST /api/payment-methods/automatic`(빌링키 발급)을 그대로 재사용한다. 구매자 쪽은 바뀌는 것이 없다 — 수동구매·가격제안 결제는 지금처럼 토스 결제위젯으로 그때그때 카드를 입력한다(사전 등록 불필요).
2. **페널티 청구와 환불은 완전히 독립이다.** 판매자 취소 시 카드 결제 취소(환불)는 페널티 청구 성패와 무관하게 항상 먼저·확실히 실행된다. 페널티 청구가 실패해도 구매자 환불은 막히지 않는다.
3. **페널티 청구는 기존 빌링 승인과 같은 복구 사다리를 그대로 쓴다.** 같은 `provider_idempotency_key`로 재시도(1차) → 판별 안 되면 `REVIEW_REQUIRED`로 관리자 확정. 새 복구 메커니즘을 만들지 않는다.
4. **포인트 적립은 페널티 청구가 확정 성공한 순간에만 일어난다.** 청구가 실패·보류 중이면 포인트도 적립되지 않는다 — 나중에 성공하면 그때 적립된다.
5. **포인트는 결제 금액의 일부로만 쓴다.** 수동구매·가격제안 결제 요청에 `pointsUsed`(선택, 기본 0)를 추가하고, 실제 카드 청구액은 `총액 - pointsUsed`다(0까지 가능 — 카드 결제 자체를 생략할 수 있다).
6. **환불되면 그 주문에 쓴 포인트도 그대로 복원된다.** 카드 쪽은 애초에 차감된 금액만 결제됐으므로 그 금액만 토스 취소하면 끝이고, 포인트와 카드 금액이 서로 겹치지 않아 계산이 꼬이지 않는다.

## 데이터 모델

**`user`에 컬럼 추가**
- `point_balance INT NOT NULL DEFAULT 0` — `point_transaction` 합계의 캐시. `review_score`·`encore_vibe_score`와 같은 패턴(원장은 별도 테이블, `user`엔 캐시값만).

**`point_transaction`(신규)**
| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | `BIGINT` PK | |
| `user_id` | `BIGINT` FK → `user.id` | 적립·차감 대상 |
| `amount` | `INT` | 양수=적립, 음수=사용/취소 |
| `reason` | `VARCHAR(30)` | `PENALTY_COMPENSATION`\|`PURCHASE_REDEMPTION`\|`REDEMPTION_REVERSED` |
| `ref_id` | `BIGINT` | 논리 참조. `PENALTY_COMPENSATION`은 `cancellation_penalty.id`, 나머지는 `order.id` |
| `created_at` | `DATETIME(6)` | |

수정·삭제 없는 순수 원장이다. 잔액은 이 테이블의 합이며 `user.point_balance`는 그 캐시다(리뷰의 `review_score`와 동일 패턴).

**`cancellation_penalty`(신규)**
| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | `BIGINT` PK | |
| `order_id` | `BIGINT` FK → `order.id` | 대상 주문(판매자 취소로 종결된 건) |
| `seller_id` | `BIGINT` FK → `user.id` | 페널티 대상 판매자 |
| `amount` | `INT` | `order.total_amount`의 10%(반올림 규칙은 §추가결정) |
| `provider_idempotency_key` | `VARCHAR(80)` | 토스 빌링 청구 호출의 멱등키 |
| `provider_payment_key` | `VARCHAR(64)` NULL | 청구 성공 시 토스가 반환하는 `paymentKey` |
| `status` | `VARCHAR(30)` | `REQUESTED`\|`UNKNOWN`\|`SUCCEEDED`\|`FAILED`\|`REVIEW_REQUIRED`(기존 결제 상태 어휘 재사용) |
| `created_at`/`updated_at` | `DATETIME(6)` | |

`payment` 테이블을 재사용하지 않는 이유: `payment`는 "구매자가 매물에 결제"라는 의미로 `listing_id`·`buyer_id`가 고정 개념인데, 이건 판매자가 플랫폼(정확히는 페널티 청구 채널)에 내는 돈이라 의미가 다르다.

## API 변경

- `POST /api/listings` — 선행조건에 "활성 결제수단 보유"를 추가(기존 "인증 계좌 보유"에 AND). 없으면 409 `PAYMENT_METHOD_NOT_REGISTERED`(계좌 쪽과 별개 오류코드).
- `POST /api/orders/{orderId}/cancel` — 부수 효과에 페널티 청구 단계 추가(환불 이후, 별도 트랜잭션). 응답에 `penalty: { status, amount }` 필드 추가(선택적 표시, 실패해도 취소 자체는 200).
- `POST /api/listings/{listingId}/purchase`, `POST /api/price-offers/{priceOfferId}/purchase` — 요청에 `pointsUsed`(선택, 기본 0, `0 <= pointsUsed <= min(총액, 보유 포인트)`) 추가. 위반 시 422. 실제 토스 청구액 = `총액 - pointsUsed`.
- `GET /api/users/me` — 응답에 `pointBalance` 필드 추가(이미 있는 프로필 조회에 얹는다, 새 엔드포인트 없음).
- 새 조회 `GET /api/users/me/points` — 포인트 내역(원장) 커서 조회. 지금까지 이 프로젝트의 관례대로 목록 조회 하나는 필요하다(알림함·리뷰 목록과 같은 패턴).

## 요구사항 배치

새 최상위 요구사항 문서를 만들지 않는다(8번째 도메인 문서 추가는 이 기능 규모에 비해 과하다). 대신:
- 페널티·포인트 원장·환불 시 복원 규칙은 `escrow-order-requirements.md`에 새 그룹 `ESCROW-PT-*`로 추가한다(주문 취소·환불 도메인이 이미 그 문서 소유).
- 매물 등록에 결제수단을 요구하는 조건은 `listing-requirements.md`의 `LIST-REG-007`을 확장한다(계좌 조건과 같은 자리).
- 포인트 사용(`pointsUsed`) 검증 규칙은 `escrow-order-requirements.md`의 결제 금액 계산(`ESCROW-AMT-*`) 그룹 근처에 추가한다.

## 추가 결정(원본 근거 없음, 이 스펙에서 확정)

- **10% 계산의 반올림**: `floor(order.total_amount × 0.1)`, 1,000원 단위로 추가 맞춤은 하지 않는다(페널티는 판매 가격 눈금 제약과 무관).
- **`pointsUsed` 상한**: 총액을 넘을 수 없고 보유 잔액을 넘을 수 없다. 총액과 정확히 같으면 카드 결제 자체가 생략되고 토스 호출이 없다(그 경우 `paymentKey` 없이 바로 `PAID`로 확정 — 기존 결제 상태 모델에 `PAID`로 가는 경로가 하나 늘어난다는 뜻).
- **같은 주문에 페널티가 두 번 청구되는 경합**: `ux_cancellation_penalty_order`(주문당 유일) 제약으로 막는다. 취소 API의 멱등 재요청과 같은 패턴.

## 영향받는 문서

- `docs/requirements/escrow-order-requirements.md` — `ESCROW-PT-*` 신설, `pointsUsed` 검증 규칙 추가
- `docs/requirements/listing-requirements.md` — `LIST-REG-007` 확장(계좌 + 결제수단)
- `docs/erd/getit-erd.md` — `user.point_balance`, `point_transaction`, `cancellation_penalty` 추가
- `docs/api/trade-api.md` — `POST /api/orders/{orderId}/cancel` 부수효과 확장, 구매 두 엔드포인트에 `pointsUsed` 추가
- `docs/api/listing-api.md` — `POST /api/listings` 선행조건 확장
- `docs/api/account-api.md` — `GET /api/users/me` 응답 필드, 새 `GET /api/users/me/points`
- 각 리뷰표, `README.md`
