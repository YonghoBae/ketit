# 계정·프로필·리뷰·알림 API 명세

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§7.7, §9.4, §10, §11.3)
> 요구사항: `docs/requirements/account-requirements.md` (동결된 32개 `ACC-*` ID)
> ERD: `docs/erd/getit-erd.md` (`user`, `linked_account`, `notification`, `seller_violation` 컬럼의 정본)
> 형식 정본: `docs/api/automatic-purchase-api.md` §1 (공통 규약). 이 문서는 그 규약을 그대로 따르고 다시 정의하지 않는다.
> 작성일: 2026-08-27 · 상태: 동결(freeze)

## 목차

- [1. 범위와 경계](#1-범위와-경계)
- [2. 인증 API](#2-인증-api)
  - [POST /api/auth/signup](#post-apiauthsignup)
  - [POST /api/auth/login](#post-apiauthlogin)
- [3. 휴대전화 인증 API](#3-휴대전화-인증-api)
  - [POST /api/phone-verifications](#post-apiphone-verifications)
  - [POST /api/phone-verifications/{phoneVerificationId}/verify](#post-apiphone-verificationsphoneverificationidverify)
- [4. 프로필 API](#4-프로필-api)
  - [GET /api/users/me](#get-apiusersme)
  - [PATCH /api/users/me](#patch-apiusersme)
  - [GET /api/users/{userId}](#get-apiusersuserid)
  - [GET /api/admin/users/{userId}](#get-apiadminusersuserid)
- [5. 리뷰 API](#5-리뷰-api)
  - [POST /api/orders/{orderId}/reviews](#post-apiordersorderidreviews)
  - [GET /api/users/{userId}/reviews](#get-apiusersuseridreviews)
- [6. 판매자 위반 기록 API](#6-판매자-위반-기록-api)
  - [GET /api/users/{userId}/violations](#get-apiusersuseridviolations)
- [7. 알림함 API](#7-알림함-api)
  - [GET /api/notifications](#get-apinotifications)
  - [POST /api/notifications/{notificationId}/read](#post-apinotificationsnotificationidread)
- [8. 연결 계좌 읽기 API와 기존 엔드포인트에 부가되는 ACC 규칙](#8-연결-계좌-읽기-api와-기존-엔드포인트에-부가되는-acc-규칙)
  - [GET /api/linked-accounts](#get-apilinked-accounts)
- [9. 추가 결정](#9-추가-결정)
- [10. 요구사항 추적성](#10-요구사항-추적성)
- [11. 내부 트리거 (엔드포인트 없음)](#11-내부-트리거-엔드포인트-없음)

## 1. 범위와 경계

### 1.1 이 문서가 정의하는 것

회원가입·로그인·토큰(`ACC-AUTH-*`), 휴대전화 인증(`ACC-PHONE-*`), 본인 프로필과 공개 프로필(`ACC-PROF-*`), 주문 리뷰(`ACC-REV-*`), 알림함(`ACC-NOTIF-*`), 판매자 제재 상태의 노출과 위반 기록 조회(`ACC-SANCT-*`), 그리고 연결 계좌의 **읽기 표면**(`ACC-BANK-*` 중 조회에 해당하는 부분)이다. 이 문서가 정의하는 엔드포인트는 정확히 14개다.

### 1.2 다른 문서가 정본인 것 (여기서 다시 정의하지 않는다)

| 대상 | 정본 |
|---|---|
| 공통 규약(인증 헤더, 커서 페이지네이션, `version`, `Idempotency-Key`, 시각·금액, 비노출 규칙, 오류 응답 형태) | `docs/api/automatic-purchase-api.md` §1 |
| 계좌 연결 생성과 1원 인증 개시 | `docs/api/automatic-purchase-api.md`의 `POST /api/linked-accounts`가 정본 |
| 1원 인증코드 검증 | `docs/api/automatic-purchase-api.md`의 `POST /api/linked-accounts/{linkedAccountId}/verify`가 정본 |
| 결제수단(정기결제 카드) 등록·목록·교체·해지 | `docs/api/automatic-purchase-api.md` §2의 네 엔드포인트가 정본 |
| SMS 발송 절차(웹 알림 선저장, 커밋 후 발송) | `AP-NOTIFY-001~003` |
| 정산·환불 이체의 실행과 보류 해소 | `AP-ORDER-004`·`AP-ORDER-007` |
| 판매자 제재의 발생 조건·기간 산정·판정 | `AP-ORDER-006`과 에스크로 주문 요구사항 문서 |
| 매물·주문·분쟁 상태 전이 | 자동구매 API 문서 §4·§5와 에스크로 주문 요구사항 문서 |

### 1.3 이 문서에서 갈리는 두 규율

- **소유 불일치는 403이다.** 오류 코드 규율의 정본은 `docs/requirements/escrow-order-requirements.md` §1.2이며, 타인 소유 리소스에 대한 행위는 존재를 은닉하지 않고 403으로 응답한다(`ACC-AUTH-004`, `AC-ACC-NOTIF-001`, `AC-ACC-REV-001`, `AC-ACC-SANCT-005`). 자동구매 API 문서 §1.1이 자기 금융 리소스에 대해 404를 쓰는 것은 그 문서 소관 리소스의 국소 규칙이며, 이 문서의 계정·알림·리뷰·위반 리소스에는 403을 적용한다.
- **공개 읽기 엔드포인트는 본인 리소스 제한의 대상이 아니다.** `GET /api/users/{userId}`와 `GET /api/users/{userId}/reviews`는 토큰이 없어도 401이 아니고 타인을 조회해도 403이 아니라 200이다(`ACC-AUTH-004`, `ACC-PROF-004`). 나머지 12개 엔드포인트는 모두 `Authorization: Bearer <access-token>`을 요구한다.

### 1.4 전역으로 적용되어 엔드포인트마다 반복하지 않는 두 규칙

- **`ACC-AUTH-005`** 액세스 토큰은 발급 후 24시간에 만료된다. 리프레시 토큰, 세션 목록, 서버측 강제 폐기 엔드포인트는 **존재하지 않으므로 그 경로 호출은 404**다. 로그아웃은 클라이언트가 토큰을 버리는 것으로 끝나며 서버 호출이 없다. 비밀번호 재설정 흐름도 같은 이유로 존재하지 않는다(404).
- **`ACC-SANCT-002`** 구매자 측 엔드포인트는 `seller_status`를 읽지 않는다. 이 문서의 어떤 엔드포인트도 제재 검사를 하지 않으며, 제재 검사가 걸리는 판매자 행위 엔드포인트의 목록은 `AP-ORDER-006`이 정본이다.

### 1.5 제재로 인한 권한 거부 응답의 형태 (`ACC-SANCT-003`)

`AP-ORDER-006`이 금지한 판매자 행위가 거부될 때, 응답 본문은 공통 오류 형태에 두 필드를 더한다. **이 형태는 이 문서 밖의 판매자 행위 엔드포인트에도 그대로 적용되는 전역 규칙이며, 거부는 어떤 상태도 바꾸지 않는다.**

```json
{
  "code": "SELLER_SUSPENDED",
  "message": "판매 정지 상태에서는 이 작업을 할 수 없습니다.",
  "fieldErrors": [],
  "sellerStatus": "TEMPORARILY_SUSPENDED",
  "sellSuspendedUntil": "2026-09-03T18:00:00+09:00"
}
```

`seller_status = PERMANENTLY_SUSPENDED`인 경우 `sellSuspendedUntil`은 `null`이다(`ACC-SANCT-001`).

### 1.6 프로필 표현 두 가지 (`ACC-PROF-004` 정본)

프로필 읽기는 **필드 집합이 다른 두 표현**으로 갈린다. 같은 응답에서 요청자 신원에 따라 필드를 빼지 않는다.

| 표현 | 필드 | 쓰이는 곳 |
|---|---|---|
| 공개 표현 | `id`, `nickname`, `trustScore`, `sellerStatus`, `sellerCancelledOrderCount` | `GET /api/users/{userId}` |
| 본인 표현 | 공개 표현의 다섯 필드 + `email`, `phoneNumber`, `phoneVerified`, `sellSuspendedUntil`, `reactivationPendingListingCount`, `version` | `GET /api/users/me`, `PATCH /api/users/me`, `GET /api/admin/users/{userId}` |

- `trustScore`는 리뷰가 하나도 없으면 `null`이다(`ACC-REV-006`). 값이 있으면 소수점 둘째 자리까지의 숫자다(`user.trust_score`, `DECIMAL(3,2)`).
- `sellerCancelledOrderCount`는 그 판매자의 `CANCELLED` 주문 집계이며 별도 컬럼이 아니다(`ACC-PROF-005`).
- `reactivationPendingListingCount`는 그 판매자의 `SUSPENDED_BY_POLICY` 매물 수 집계다(`ACC-SANCT-004`).
- **계좌 정보, 결제수단, 주문 내역, 위반 기록은 두 표현 어디에도 넣지 않는다**(`ACC-PROF-004`). 위반 기록은 §6의 전용 엔드포인트로만 읽는다.
- 비밀번호 원문과 해시는 어떤 응답에도 없다(`ACC-AUTH-002`).

### 1.7 추가 컬럼과 추가 테이블 (근거 명시)

기존 ERD에 없지만 이 문서의 엔드포인트가 요구하는 것들이다. 관례는 기존 ERD와 같다(PK는 `id BIGINT AUTO_INCREMENT`, 시각은 `DATETIME(6)`, enum은 `VARCHAR` + 애플리케이션 검증).

| 대상 | 변경 | 근거 |
|---|---|---|
| `user.email` | `VARCHAR(120) NOT NULL`, `ux_user_email` | `ACC-AUTH-001`(유일한 이메일), `ACC-AUTH-003`(로그인 식별자) |
| `user.password_hash` | `VARCHAR(100) NOT NULL`, 비노출 | `ACC-AUTH-002`(솔트 포함 단방향 해시만 저장) |
| `user.phone_number` | ERD의 `NOT NULL`을 **NULL 허용으로 바꾼다** | `ACC-AUTH-001`(가입 시 휴대전화 인증을 요구하지 않는다) |
| `user.phone_verified_at` | `DATETIME(6) NULL`, `ux_user_phone_verified (phone_number)`는 `phone_verified_at`이 non-null인 행에만 적용되는 애플리케이션 유일성 | `ACC-PHONE-001`(검증 성공 시각 기록), `ACC-PHONE-003`(인증된 번호는 계정 하나에만 속한다) |
| `user.trust_score` | ERD의 `NOT NULL DEFAULT 0.00`을 **NULL 허용으로 바꾸고 기본값을 NULL로 한다** | `ACC-PROF-001`·`ACC-REV-006`. 0.00으로 초기화하면 신규 판매자가 최저 평점으로 보이고 `min_seller_trust_score` 비교가 오염된다 |
| `user.version` | `INT NOT NULL DEFAULT 0` | `ACC-PROF-002`(닉네임 변경은 정수 `version` 동반). ERD §3.1은 `seller_status`만 보고 `version`을 두지 않았으나, 닉네임이 사용자 변경 대상이 되면서 필요해졌다. `seller_status`·`sell_suspended_until`을 바꾸는 경로(제재 판정, 만료 스케줄러)는 이 토큰을 요구하지 않으며 증가시키지도 않는다 |
| `phone_verification` (신규 테이블) | `id`, `user_id`, `phone_number`, `code_hash`, `expires_at`, `attempt_count INT NOT NULL DEFAULT 0`, `consumed_at?`, `created_at`, 인덱스 `ix_phone_verification_user (user_id, created_at)` | `ACC-PHONE-002`(6자리·3분 만료·5회 실패 후 폐기)를 성립시키려면 코드·만료·시도 횟수를 영속해야 한다. 코드 원문은 저장하지 않고 해시만 둔다. 수정 대상이 아니므로 `version`과 `updated_at`을 두지 않는다 |
| `review` (신규 테이블) | `id`, `order_id`, `reviewer_id`, `seller_id`, `score`, `comment?`, `created_at`. `ux_review_order (order_id)` | 공유 계약 §3이 이름과 컬럼을 고정한 테이블이다. 수정·삭제가 없으므로 `version`과 `updated_at`을 두지 않는다(`ACC-REV-004`) |

---

## 2. 인증 API

### POST /api/auth/signup

이메일·비밀번호·닉네임으로 회원 1건을 만든다.

- **목적**: 계정 생성.
- **액터**: 비로그인 방문자. 인증 불필요.
- **소유 조건**: 없음(새 계정을 만드는 요청이다). `seller_status`·`trust_score`를 요청으로 지정하는 파라미터는 존재하지 않는다.
- **헤더**: 없음. `Idempotency-Key`를 요구하지 않는다(외부 금융망 호출이 없다).
- **`version`**: 없음(새 행은 `version = 0`).

요청

```json
{
  "email": "buyer01@example.com",
  "password": "getit-demo-2026",
  "nickname": "김구매"
}
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `email` | Y | 이메일 형식, 최대 120자. 위반 시 422 `VALIDATION_FAILED` |
| `password` | Y | 8–72자. **저장·응답·알림·로그 어디에도 원문을 남기지 않는다**(`ACC-AUTH-002`) |
| `nickname` | Y | 1–30자. 위반 시 422 `VALIDATION_FAILED` |

응답 `201 Created` — §1.6의 본인 표현

```json
{
  "id": 501,
  "nickname": "김구매",
  "email": "buyer01@example.com",
  "phoneNumber": null,
  "phoneVerified": false,
  "trustScore": null,
  "sellerStatus": "ACTIVE",
  "sellSuspendedUntil": null,
  "sellerCancelledOrderCount": 0,
  "reactivationPendingListingCount": 0,
  "version": 0
}
```

액세스 토큰은 이 응답에 담지 않는다. 가입 직후 클라이언트는 `POST /api/auth/login`을 호출한다. 토큰 발급 경로를 하나로 두어 만료 계산과 실패 처리를 한 곳에 모은다.

상태·`version` 선행조건: 없음.

멱등성: 해당 없음. 같은 이메일·닉네임의 재요청은 409이며 `user`를 만들지 않는다.

부수 효과

1. `user` 1건을 `seller_status = 'ACTIVE'`, `sell_suspended_until = NULL`, `trust_score = NULL`, `phone_number = NULL`, `phone_verified_at = NULL`, `version = 0`으로 커밋한다(`ACC-AUTH-001`, `ACC-PROF-001`).
2. `password_hash`에 솔트를 포함한 단방향 해시만 기록한다(`ACC-AUTH-002`).
3. 알림·SMS·외부 호출이 없다. 휴대전화 인증, 계좌 연결, 결제수단 등록을 요구하지 않는다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드 |
| `EMAIL_DUPLICATE` | 409 | 이미 사용 중인 이메일(`ux_user_email`) |
| `NICKNAME_DUPLICATE` | 409 | 이미 사용 중인 닉네임(`ux_user_nickname`) |
| `VALIDATION_FAILED` | 422 | 이메일 형식·비밀번호 길이·닉네임 길이 위반. `user` 미생성 |
| `RATE_LIMITED` | 429 | 가입 시도 제한 초과 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-AUTH-001, ACC-AUTH-002, ACC-PROF-001

### POST /api/auth/login

이메일·비밀번호를 검증해 액세스 토큰 1개를 발급한다.

- **목적**: 토큰 발급.
- **액터**: 비로그인 방문자. 인증 불필요.
- **소유 조건**: 없음.
- **헤더**: 없음.
- **`version`**: 없음.

요청

```json
{
  "email": "buyer01@example.com",
  "password": "getit-demo-2026"
}
```

응답 `200 OK`

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1MDEiLCJyb2xlIjoiVVNFUiJ9.4Qc0m1zVn8Hh3Yk",
  "tokenType": "Bearer",
  "expiresAt": "2026-08-28T18:00:00+09:00",
  "userId": 501,
  "role": "USER"
}
```

- `expiresAt`은 발급 시각 + 24시간이다(`ACC-AUTH-005`).
- `role`은 `USER` 또는 `ADMIN`이다. `ADMIN`은 초기 데이터로만 부여하며 **권한 승격 엔드포인트는 존재하지 않는다**(그 경로 호출은 404, `ACC-AUTH-004`).
- 리프레시 토큰 필드는 응답에 없다. 서버는 세션 레코드를 저장하지 않는다.

상태·`version` 선행조건: 없음.

멱등성: 해당 없음. 같은 자격증명으로 두 번 로그인하면 서로 다른 토큰 두 개가 발급되고 둘 다 각자의 만료까지 유효하다.

부수 효과: 없다. DB 쓰기, 알림, 외부 호출이 모두 없다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드 |
| `AUTHENTICATION_FAILED` | 401 | **존재하지 않는 이메일과 틀린 비밀번호를 구분하지 않는 단일 응답.** 본문과 응답 시간 어느 쪽으로도 계정 존재 여부를 알 수 없다(`ACC-AUTH-003`) |
| `RATE_LIMITED` | 429 | 로그인 시도 제한 초과 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

계정 열거를 막기 위해 존재하지 않는 이메일에 대해서도 비밀번호 해시 비교와 같은 비용의 더미 연산을 수행한 뒤 같은 본문을 반환한다.

- **요구사항**: ACC-AUTH-002, ACC-AUTH-003, ACC-AUTH-004, ACC-AUTH-005

---

## 3. 휴대전화 인증 API

SMS 보조 알림은 `phone_verified_at`이 기록된 번호로만 발송한다(`ACC-PHONE-004`). 인증된 번호가 없는 회원에게도 `notification` 행은 항상 저장되며 SMS 발송 API만 호출하지 않는다. 발송 절차 자체는 `AP-NOTIFY-001~003`이 정본이다.

### POST /api/phone-verifications

휴대전화번호를 제출해 6자리 인증코드 발송을 요청한다.

- **목적**: 인증코드 발급과 SMS 발송.
- **액터**: `USER`(본인).
- **소유 조건**: 생성되는 `phone_verification.user_id`는 인증 사용자로 고정한다. 다른 사용자를 지정하는 파라미터는 없다.
- **헤더**: `Authorization` 필수.
- **`version`**: 없음(`phone_verification`은 사용자가 상태를 바꾸는 리소스가 아니다).

요청

```json
{ "phoneNumber": "01012345678" }
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `phoneNumber` | Y | 숫자 10–11자. 위반 시 422 `VALIDATION_FAILED` |

응답 `201 Created`

```json
{
  "id": 88,
  "phoneNumber": "01012345678",
  "expiresAt": "2026-08-27T18:03:00+09:00",
  "remainingAttempts": 5
}
```

**인증코드는 응답·알림·로그 어디에도 넣지 않는다.** 코드는 SMS 본문으로만 전달되며 DB에는 해시만 남는다.

상태·`version` 선행조건

- 이미 다른 계정이 인증을 마친 번호이면 409 `PHONE_NUMBER_TAKEN`이고 **어떤 상태도 바꾸지 않는다**(`ACC-PHONE-003`).
- 본인이 이미 인증한 번호와 같은 번호를 다시 제출하는 것은 허용한다. 새 코드가 발급되고 검증에 성공할 때까지 기존 `phone_verified_at`은 그대로다.
- 같은 사용자의 이전 미검증 `phone_verification` 행은 이 요청으로 즉시 폐기(`consumed_at = now`)되어 더 이상 검증에 쓸 수 없다. 유효한 코드는 항상 최대 1개다.

멱등성: 해당 없음. 같은 번호로 다시 요청하면 새 코드가 발급되고 이전 코드는 폐기된다.

부수 효과와 순서

1. 트랜잭션 안에서 이전 미검증 행을 폐기하고 `phone_verification`을 `code_hash`, `expires_at = now + 3분`, `attempt_count = 0`으로 커밋한다(`ACC-PHONE-002`).
2. **커밋 이후, DB 트랜잭션 밖에서** SMS 제공자를 1회 호출한다(`ACC-PHONE-001`). 발송 실패는 인증을 성립시키지 않으며 회원은 같은 번호로 다시 요청할 수 있다.
3. `user.phone_number`와 `phone_verified_at`은 이 시점에 바뀌지 않는다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `PHONE_NUMBER_TAKEN` | 409 | 다른 계정이 이미 인증한 번호 |
| `VALIDATION_FAILED` | 422 | `phoneNumber` 형식 위반 |
| `RATE_LIMITED` | 429 | 발송 요청 제한 초과(SMS 비용 남용 차단) |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

SMS 제공자 호출 실패는 이 엔드포인트의 오류가 아니다. 행은 이미 커밋되었고 회원은 재요청할 수 있다.

- **요구사항**: ACC-PHONE-001, ACC-PHONE-002, ACC-PHONE-003

### POST /api/phone-verifications/{phoneVerificationId}/verify

받은 인증코드를 제출해 검증하고, 성공하면 번호와 `phone_verified_at`을 기록한다.

- **목적**: 인증 성립.
- **액터**: `USER`(본인).
- **소유 조건**: `phone_verification.id = :phoneVerificationId AND user_id = :authUserId`. 불일치는 403 `FORBIDDEN`이다(§1.3).
- **헤더**: `Authorization` 필수.
- **`version`**: 없음.

요청

```json
{ "code": "402917" }
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `code` | Y | 숫자 6자. **저장하지 않고 검증 후 즉시 폐기한다** |

응답 `200 OK`

```json
{
  "phoneNumber": "01012345678",
  "phoneVerified": true,
  "phoneVerifiedAt": "2026-08-27T18:01:42+09:00"
}
```

상태 선행조건

- `consumed_at IS NULL`이어야 한다. 검증 성공·폐기·교체로 소모된 행은 409 `PHONE_CODE_DISCARDED`다.
- `expires_at > now`여야 한다. 지났으면 409 `PHONE_CODE_EXPIRED`이고 회원은 새 코드를 요청한다(`ACC-PHONE-002`).
- `attempt_count < 5`여야 한다. 5회 실패한 코드는 폐기되어 **정답을 넣어도 통과하지 않는다**(409 `PHONE_CODE_DISCARDED`).
- 검증 성공 직전에 다른 계정이 같은 번호를 인증했다면 409 `PHONE_NUMBER_TAKEN`이고 `phone_verified_at`을 쓰지 않는다.

멱등성: 해당 없음. 성공한 행은 소모되므로 같은 요청의 재전송은 409 `PHONE_CODE_DISCARDED`다.

부수 효과

1. 실패 시 같은 트랜잭션에서 `attempt_count`를 1 증가시키고, 5에 도달하면 `consumed_at = now`로 폐기한다. `user`는 바뀌지 않는다.
2. 성공 시 같은 트랜잭션에서 `consumed_at = now`, `user.phone_number = phone_verification.phone_number`, `user.phone_verified_at = now`를 기록한다(`ACC-PHONE-001`).
3. **번호 교체의 의미**: 회원이 다른 번호로 인증을 시작한 순간부터 성공 커밋 전까지 `user.phone_verified_at`은 아직 이전 값이다. 성공 커밋에서 번호와 시각이 함께 새 값으로 바뀐다. 교체가 성공하기 전에 `POST /api/phone-verifications`로 새 번호를 제출한 것만으로는 기존 인증이 지워지지 않으며, **다른 번호에 대한 검증이 성공하는 시점에 이전 번호의 인증은 사라진다**(`ACC-PHONE-003`). 인증된 번호가 없는 동안 그 회원은 SMS 대상이 아니다(`ACC-PHONE-004`).
4. 외부 호출이 없다. 알림을 만들지 않는다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `FORBIDDEN` | 403 | 타인 소유 `phone_verification` |
| `PHONE_VERIFICATION_NOT_FOUND` | 404 | 그런 인증 요청이 없음 |
| `PHONE_CODE_EXPIRED` | 409 | 발급 후 3분 경과 |
| `PHONE_CODE_DISCARDED` | 409 | 5회 실패로 폐기됨, 또는 이미 소모됨 |
| `PHONE_NUMBER_TAKEN` | 409 | 검증 중 다른 계정이 같은 번호를 선점 |
| `PHONE_CODE_MISMATCH` | 422 | 코드 불일치. `attempt_count` 1 증가 |
| `VALIDATION_FAILED` | 422 | `code` 형식 위반(숫자 6자 아님). `attempt_count` 1 증가 |
| `RATE_LIMITED` | 429 | 검증 시도 제한 초과 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-PHONE-001, ACC-PHONE-002, ACC-PHONE-003, ACC-PHONE-004

---

## 4. 프로필 API

### GET /api/users/me

본인 프로필을 조회한다. 판매자 본인 화면이 제재 상태와 재활성화 대기 매물 수를 함께 받는 경로다.

- **목적**: 본인 표현 조회.
- **액터**: `USER`·`ADMIN`(본인 자신).
- **소유 조건**: 인증 사용자 자신. 경로에 사용자 식별자가 없으므로 타인을 지정할 방법이 없다.
- **헤더**: `Authorization` 필수.
- **쿼리**: 없음.

응답 `200 OK` — §1.6의 본인 표현

```json
{
  "id": 733,
  "nickname": "박판매",
  "email": "seller07@example.com",
  "phoneNumber": "01098765432",
  "phoneVerified": true,
  "trustScore": 4.00,
  "sellerStatus": "TEMPORARILY_SUSPENDED",
  "sellSuspendedUntil": "2026-09-03T18:00:00+09:00",
  "sellerCancelledOrderCount": 2,
  "reactivationPendingListingCount": 3,
  "version": 5
}
```

- `sellSuspendedUntil`은 `sellerStatus = TEMPORARILY_SUSPENDED`일 때만 non-null이다(`ACC-SANCT-001`).
- `reactivationPendingListingCount`는 `SUSPENDED_BY_POLICY` 매물 수다. **정지 기간이 끝나도 매물은 자동으로 다시 팔리지 않으며**, `AVAILABLE` 복귀는 `LIST-STATE-006`의 판매자 직접 재활성화 요청뿐이다(`ACC-SANCT-004`).
- `version`은 `PATCH /api/users/me`가 요구하는 동시성 토큰이다.

상태·`version` 선행조건: 없음(조회).

멱등성: 해당 없음(조회).

부수 효과: 없다. **조회로 인한 상태 변경 0건이며 매물도 자동 재활성화되지 않는다**(`ACC-SANCT-004`).

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-PROF-001, ACC-PROF-004, ACC-PROF-005, ACC-SANCT-001, ACC-SANCT-004, ACC-REV-006

### PATCH /api/users/me

본인 닉네임을 변경한다.

- **목적**: 닉네임 변경.
- **액터**: `USER`·`ADMIN`(본인 자신). 타인의 닉네임을 바꾸는 경로는 존재하지 않는다(`ACC-PROF-002`).
- **소유 조건**: 인증 사용자 자신.
- **헤더**: `Authorization` 필수. `Idempotency-Key`를 요구하지 않는다(외부 금융망 호출이 없다).
- **`version`**: 필수.

요청

```json
{ "version": 5, "nickname": "박판매자" }
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `version` | Y | 불일치 시 409 `VERSION_CONFLICT`이고 `nickname` 불변 |
| `nickname` | Y | 1–30자, 계정 간 유일 |

`seller_status`·`sell_suspended_until`·`trust_score`·`email`·`phoneNumber`는 이 요청의 스키마에 없다. 본문에 넣으면 400 `MALFORMED_REQUEST`다. **`trust_score`와 `seller_status`를 직접 쓰는 엔드포인트는 이 API 전체에 존재하지 않는다**(`ACC-PROF-003`, `ACC-SANCT-001`, `AC-ACC-PROF-001`).

응답 `200 OK` — §1.6의 본인 표현, `version`이 1 증가한 상태

```json
{
  "id": 733,
  "nickname": "박판매자",
  "email": "seller07@example.com",
  "phoneNumber": "01098765432",
  "phoneVerified": true,
  "trustScore": 4.00,
  "sellerStatus": "TEMPORARILY_SUSPENDED",
  "sellSuspendedUntil": "2026-09-03T18:00:00+09:00",
  "sellerCancelledOrderCount": 2,
  "reactivationPendingListingCount": 3,
  "version": 6
}
```

상태·`version` 선행조건

- `version`이 일치해야 한다. 불일치는 409 `VERSION_CONFLICT`이며 어떤 상태도 바꾸지 않는다.
- 제재 상태는 닉네임 변경을 막지 않는다. 닉네임 변경은 `AP-ORDER-006`이 금지한 판매자 행위가 아니다.

멱등성: 해당 없음. `version`이 재전송을 막는다.

부수 효과

1. `user.nickname`을 갱신하고 `version`을 1 증가시킨다.
2. 변경 이력을 저장하지 않는다(`ACC-PROF-002`). 알림과 외부 호출이 없다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드(`trustScore`·`sellerStatus` 등) |
| `VERSION_REQUIRED` | 400 | `version` 누락 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `VERSION_CONFLICT` | 409 | `version` 불일치. `nickname` 불변 |
| `NICKNAME_DUPLICATE` | 409 | 이미 사용 중인 닉네임(`ux_user_nickname`) |
| `VALIDATION_FAILED` | 422 | 닉네임 길이 위반 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-PROF-002, ACC-PROF-003

### GET /api/users/{userId}

공개 프로필을 조회한다. **인증이 필요하지 않다.**

- **목적**: 구매자가 판매자를 판단하는 데 필요한 최소 항목 노출.
- **액터**: 누구나(비로그인 방문자 포함).
- **소유 조건**: 없다. `ACC-AUTH-004`의 "본인 소유 리소스만" 제한은 **이 엔드포인트에 적용되지 않는다.** 토큰 없이 호출해도 401이 아니고 타인을 조회해도 403이 아니라 200이다(`ACC-PROF-004`).
- **헤더**: 없음. `Authorization`을 보내도 응답 필드 집합은 달라지지 않는다.
- **경로 파라미터**: `userId`(BIGINT).

응답 `200 OK` — §1.6의 공개 표현

```json
{
  "id": 733,
  "nickname": "박판매",
  "trustScore": 4.00,
  "sellerStatus": "TEMPORARILY_SUSPENDED",
  "sellerCancelledOrderCount": 2
}
```

- 리뷰가 없는 판매자는 `"trustScore": null`이다(`ACC-REV-006`).
- `sellSuspendedUntil`·이메일·휴대전화번호는 **이 응답에 없다**(`ACC-PROF-004`). 계좌·결제수단·주문 내역·위반 기록도 없다.

상태·`version` 선행조건: 없음(조회).

멱등성: 해당 없음(조회).

부수 효과: 없다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `USER_NOT_FOUND` | 404 | 그런 회원이 없음 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

401과 403은 이 엔드포인트에 존재하지 않는다.

- **요구사항**: ACC-AUTH-004, ACC-PROF-004, ACC-PROF-005, ACC-REV-006

### GET /api/admin/users/{userId}

관리자가 임의 회원의 본인 표현을 조회한다.

- **목적**: `ACC-PROF-004`가 정한 "`ADMIN`은 본인 조회와 같은 항목 집합을 임의 회원에 대해 받는다"를 성립시키는 유일한 경로.
- **액터**: `ADMIN`. `USER`의 호출은 403 `FORBIDDEN`이다(역할 불일치).
- **소유 조건**: 없음(관리자 권한이 소유를 대신한다).
- **헤더**: `Authorization` 필수.
- **경로 파라미터**: `userId`(BIGINT).

응답 `200 OK` — §1.6의 본인 표현(필드 집합이 `GET /api/users/me`와 동일하다)

```json
{
  "id": 733,
  "nickname": "박판매",
  "email": "seller07@example.com",
  "phoneNumber": "01098765432",
  "phoneVerified": true,
  "trustScore": 4.00,
  "sellerStatus": "TEMPORARILY_SUSPENDED",
  "sellSuspendedUntil": "2026-09-03T18:00:00+09:00",
  "sellerCancelledOrderCount": 2,
  "reactivationPendingListingCount": 3,
  "version": 6
}
```

`version`은 참고용이며 관리자가 이 값으로 `user`를 바꾸는 엔드포인트는 없다.

상태·`version` 선행조건: 없음(조회).

멱등성: 해당 없음(조회).

부수 효과: 없다. 관리자 조회도 어떤 상태도 바꾸지 않으며, 특히 `seller_status`·`sell_suspended_until`·`trust_score`를 쓰지 않는다(`ACC-PROF-003`, `ACC-SANCT-001`).

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `FORBIDDEN` | 403 | `USER` 역할의 `/api/admin/**` 접근 |
| `USER_NOT_FOUND` | 404 | 그런 회원이 없음 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-AUTH-004, ACC-PROF-004

---

## 5. 리뷰 API

### POST /api/orders/{orderId}/reviews

구매확정된 주문 하나에 대해 리뷰 1건을 작성하고, 같은 트랜잭션에서 판매자 `trust_score`를 재계산한다.

- **목적**: 주문당 1건의 판매자 평가.
- **액터**: `USER`(그 주문의 구매자).
- **소유 조건**: `order.id = :orderId AND order.buyer_id = :authUserId`. 판매자와 제3자의 요청은 403 `FORBIDDEN`이다(`ACC-REV-001`).
- **헤더**: `Authorization` 필수. `Idempotency-Key`를 요구하지 않는다(외부 금융망 호출이 없고 `ux_review_order`가 중복을 막는다).
- **`version`**: 없음. `review`는 새 행이며 `order`의 상태를 바꾸지 않으므로 주문 `version`을 요구하지 않는다.

요청

```json
{
  "score": 5,
  "comment": "좌석 정보가 정확했고 발송도 빨랐습니다."
}
```

| 필드 | 필수 | 검증 |
|---|---|---|
| `score` | Y | **1 이상 5 이하의 정수.** 0·6·3.5는 422 `VALIDATION_FAILED`이고 `review` 미생성 |
| `comment` | N | 최대 1000자. 생략 가능하며 생략해도 정상 생성된다 |

응답 `201 Created`

```json
{
  "id": 154,
  "orderId": 9107,
  "sellerId": 733,
  "reviewerNickname": "김구매",
  "score": 5,
  "comment": "좌석 정보가 정확했고 발송도 빨랐습니다.",
  "createdAt": "2026-08-27T18:20:05+09:00",
  "sellerTrustScore": 4.20
}
```

`sellerTrustScore`는 이 리뷰를 반영한 재계산 결과이며 `user.trust_score`의 값이다. `reviewerId`는 응답에 넣지 않고 `reviewerNickname`만 노출한다(공개 표현의 식별 값은 닉네임이다).

상태 선행조건

- 주문이 `CONFIRMED`여야 한다. `PAID`·`TICKET_SENT`·`DISPUTED`·`REFUND_PENDING`·`CANCELLED`·`REFUNDED`는 409 `ORDER_NOT_REVIEWABLE`이고 `review` 미생성, `trust_score` 불변이다(`ACC-REV-002`).
- 구매확정과 자동확정 모두 `CONFIRMED`이므로 두 경로 다 리뷰 대상이다.
- 분쟁이 `SELLER_WON`(환불 거절)으로 끝나 주문이 `CONFIRMED`가 된 경우도 리뷰 대상이다. **심사 결과는 리뷰 작성 권한을 제한하지 않는다**(`ACC-REV-002`).
- 그 주문에 이미 리뷰가 있으면 409 `REVIEW_ALREADY_EXISTS`다(`ux_review_order`, `ACC-REV-001`).

멱등성: `ux_review_order (order_id)`가 주문당 1건을 보장한다. 재전송은 409 `REVIEW_ALREADY_EXISTS`이며 새 행을 만들지 않는다.

부수 효과

1. 한 트랜잭션에서 `review`(`order_id`, `reviewer_id = 구매자`, `seller_id = 판매자`, `score`, `comment`)를 커밋한다.
2. **같은 트랜잭션에서** 그 판매자가 받은 전체 리뷰 점수의 평균을 다시 계산해 `user.trust_score`에 기록한다. 증분 갱신이 아니라 전체 평균 재계산이다(`ACC-REV-005`). 롤백되면 `review`와 `trust_score`가 함께 롤백된다.
3. `user.version`은 증가하지 않는다. `trust_score`는 사용자 변경 대상이 아니며 닉네임 동시성과 경쟁하지 않는다.
4. `seller_status`·`sell_suspended_until`을 건드리지 않고 알림도 만들지 않는다. 외부 호출이 없다.

**수정·삭제 엔드포인트는 존재하지 않는다.** `PATCH`/`DELETE /api/orders/{orderId}/reviews`와 `/api/reviews/{reviewId}`에 대한 어떤 요청도 404이며 리뷰 내용과 `trust_score`는 불변이다(`ACC-REV-004`).

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 본문 파싱 실패, 스키마에 없는 필드 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `FORBIDDEN` | 403 | 그 주문의 구매자가 아님(판매자·제3자) |
| `ORDER_NOT_FOUND` | 404 | 그런 주문이 없음 |
| `ORDER_NOT_REVIEWABLE` | 409 | 주문이 `CONFIRMED`가 아님 |
| `REVIEW_ALREADY_EXISTS` | 409 | 그 주문에 이미 리뷰 1건 존재 |
| `VALIDATION_FAILED` | 422 | `score`가 1–5 정수가 아님, `comment` 길이 초과 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-REV-001, ACC-REV-002, ACC-REV-003, ACC-REV-004, ACC-REV-005, ACC-PROF-003

### GET /api/users/{userId}/reviews

한 판매자가 받은 리뷰를 최신순으로 조회한다. **인증이 필요하지 않다.**

- **목적**: 공개 프로필의 `trustScore` 하나만으로는 판단할 수 없는 근거(점수 분포와 코멘트)를 읽는 경로.
- **액터**: 누구나(비로그인 방문자 포함). `GET /api/users/{userId}`와 같은 공개 읽기 경계다(`ACC-AUTH-004`, `ACC-PROF-004`).
- **소유 조건**: 없다.
- **헤더**: 없음.
- **경로 파라미터**: `userId`(BIGINT, 리뷰를 받은 판매자).
- **쿼리**: `cursor`(불투명 문자열, 생략 가능), `limit`(기본 20, 최대 100).
- **정렬**: `created_at DESC, id DESC`.

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 154,
      "reviewerNickname": "김구매",
      "score": 5,
      "comment": "좌석 정보가 정확했고 발송도 빨랐습니다.",
      "createdAt": "2026-08-27T18:20:05+09:00"
    },
    {
      "id": 121,
      "reviewerNickname": "이관람",
      "score": 3,
      "comment": null,
      "createdAt": "2026-08-25T11:02:40+09:00"
    }
  ],
  "nextCursor": null,
  "hasNext": false,
  "trustScore": 4.00,
  "reviewCount": 2
}
```

- `orderId`와 `reviewerId`는 공개 응답에 넣지 않는다. 누가 무엇을 언제 샀는지가 공개되면 안 되기 때문이다.
- 리뷰가 0건이면 `items`는 빈 배열, `trustScore`는 `null`, `reviewCount`는 0이다(`ACC-REV-006`).

상태·`version` 선행조건: 없음(조회).

멱등성: 해당 없음(조회).

부수 효과: 없다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `cursor` 해석 실패 |
| `USER_NOT_FOUND` | 404 | 그런 회원이 없음 |
| `VALIDATION_FAILED` | 422 | `limit > 100` 또는 정수가 아님 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-REV-003, ACC-REV-006, ACC-PROF-004 (§9의 추가 결정 D1 참조)

---

## 6. 판매자 위반 기록 API

### GET /api/users/{userId}/violations

확정된 허위 연석 위반 기록을 조회한다. 해당 판매자 본인과 `ADMIN`만 읽을 수 있다.

- **목적**: `ACC-SANCT-005`가 요구하는 위반 기록의 조회 표면.
- **액터**: `USER`(본인) 또는 `ADMIN`.
- **소유 조건**: `userId = :authUserId` **또는** 인증 사용자의 역할이 `ADMIN`. 그 외 제3자는 403 `FORBIDDEN`이다.
- **헤더**: `Authorization` 필수.
- **경로 파라미터**: `userId`(BIGINT, 제재 대상 판매자).
- **쿼리**: `cursor`, `limit`(기본 20, 최대 100).
- **정렬**: `sequence_no DESC, id DESC`.

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 31,
      "type": "FALSE_ADJACENCY",
      "sequenceNo": 2,
      "disputeId": 4410,
      "resolvedBy": 2,
      "suspendedUntil": "2026-09-03T18:00:00+09:00",
      "createdAt": "2026-08-04T18:00:00+09:00"
    },
    {
      "id": 12,
      "type": "FALSE_ADJACENCY",
      "sequenceNo": 1,
      "disputeId": 3980,
      "resolvedBy": 2,
      "suspendedUntil": "2026-07-11T09:30:00+09:00",
      "createdAt": "2026-07-04T09:30:00+09:00"
    }
  ],
  "nextCursor": null,
  "hasNext": false,
  "sellerStatus": "TEMPORARILY_SUSPENDED",
  "sellSuspendedUntil": "2026-09-03T18:00:00+09:00"
}
```

- `disputeId`는 근거 분쟁이고 `resolvedBy`는 그 분쟁의 `dispute.resolved_by`, 즉 판정한 관리자다(`ACC-SANCT-005`). 위반 하나가 어느 분쟁의 `BUYER_WON` 판정에서 나왔는지 되짚을 수 있다.
- `type`은 `FALSE_ADJACENCY` 하나뿐이다(ERD §3.18).
- 영구 정지를 만든 위반 기록의 `suspendedUntil`은 `null`이다.
- **같은 기록은 공개 프로필 응답(`GET /api/users/{userId}`)에 나가지 않는다**(`ACC-PROF-004`, `ACC-SANCT-005`).

상태·`version` 선행조건: 없음(조회).

멱등성: 해당 없음(조회).

부수 효과: 없다. 조회는 제재 상태를 바꾸지 않는다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `cursor` 해석 실패 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `FORBIDDEN` | 403 | 본인도 `ADMIN`도 아닌 제3자 |
| `USER_NOT_FOUND` | 404 | 그런 회원이 없음 |
| `VALIDATION_FAILED` | 422 | `limit > 100` 또는 정수가 아님 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-SANCT-001, ACC-SANCT-005 (§9의 추가 결정 D2 참조)

---

## 7. 알림함 API

`notification`은 결과 트랜잭션 안에서 저장되고 SMS는 커밋 이후에 발송된다(`AP-NOTIFY-001~003`이 정본). 이 절은 **저장된 알림을 사용자가 읽는 표면만** 정의한다. 알림 삭제와 읽음 취소는 만들지 않으므로 그 경로 호출은 404다(`ACC-NOTIF-001`).

### GET /api/notifications

본인 알림을 최신순으로 조회한다.

- **목적**: 알림함 목록과 안 읽은 수.
- **액터**: `USER`·`ADMIN`(본인 자신).
- **소유 조건**: `notification.user_id = :authUserId`인 행만 반환한다. 타인의 알림을 지정하는 파라미터는 없다.
- **헤더**: `Authorization` 필수.
- **쿼리**: `unreadOnly`(`true`·`false`, 기본 `false`), `cursor`, `limit`(기본 20, 최대 100).
- **정렬**: `created_at DESC, id DESC`(`ix_notification_user`).

응답 `200 OK`

```json
{
  "items": [
    {
      "id": 9021,
      "type": "AGENT_MATCHED",
      "refId": 9107,
      "title": "자동구매가 체결되었습니다",
      "body": "요청하신 조건의 매물을 결제했습니다. 주문 상세에서 확인해 주세요.",
      "readAt": null,
      "createdAt": "2026-08-27T18:10:31+09:00"
    },
    {
      "id": 8804,
      "type": "SETTLEMENT_SUCCEEDED",
      "refId": 9088,
      "title": "정산이 완료되었습니다",
      "body": "구매확정된 주문의 정산 이체가 완료되었습니다.",
      "readAt": "2026-08-27T09:14:02+09:00",
      "createdAt": "2026-08-26T22:41:18+09:00"
    }
  ],
  "nextCursor": null,
  "hasNext": false,
  "unreadCount": 3
}
```

- `unreadCount`는 그 회원의 `read_at IS NULL` 전체 개수이며 현재 페이지에 한정되지 않는다.
- `refId`는 관련 리소스의 PK(주로 `order.id` 또는 `agent.id`)이고 논리 참조다.
- `body`에는 제공자 원문 payload, 카드번호 전체, CVC, 기관 인증정보, 내부 정기결제 식별자가 들어가지 않는다(공통 비노출 규칙).

상태·`version` 선행조건: 없음(조회).

멱등성: 해당 없음(조회).

부수 효과: 없다. **목록 조회는 `read_at`을 쓰지 않는다.** 읽음은 다음 엔드포인트의 명시적 호출로만 기록된다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `cursor` 해석 실패 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `VALIDATION_FAILED` | 422 | `limit > 100` 또는 정수가 아님, `unreadOnly`가 boolean이 아님 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-NOTIF-001

### POST /api/notifications/{notificationId}/read

알림 1건을 읽음 처리한다.

- **목적**: `read_at` 기록.
- **액터**: `USER`·`ADMIN`(그 알림의 수신자).
- **소유 조건**: `notification.id = :notificationId AND user_id = :authUserId`. 타인의 알림에 대한 요청은 403 `FORBIDDEN`이다(§1.3, `AC-ACC-NOTIF-001`).
- **헤더**: `Authorization` 필수.
- **`version`**: 없음(`notification`은 `version`을 두지 않는다).

요청 본문 없음. 예: `POST /api/notifications/9021/read`

응답 `200 OK`

```json
{
  "id": 9021,
  "readAt": "2026-08-27T18:12:00+09:00",
  "unreadCount": 2
}
```

상태 선행조건: 없다. 이미 읽은 알림에 대한 요청도 200이다.

멱등성: **자연 멱등이다.** `read_at IS NULL`인 행에만 값을 쓰고, 이미 값이 있으면 **처음 읽은 시각을 덮어쓰지 않고** 그 값을 그대로 반환한다(`ACC-NOTIF-001`). `Idempotency-Key`를 요구하지 않는다.

부수 효과

1. `read_at IS NULL`이면 `read_at = now`를 커밋한다. 그 외에는 DB 쓰기가 없다.
2. `read_at`은 그 회원이 읽은 시각을 뜻할 뿐이며 **알림의 저장·발송 여부와 무관하다.** 읽음 처리는 SMS 재발송을 유발하지 않고 어떤 외부 호출도 하지 않는다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `FORBIDDEN` | 403 | 타인의 알림 |
| `NOTIFICATION_NOT_FOUND` | 404 | 그런 알림이 없음 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

- **요구사항**: ACC-NOTIF-001

---

## 8. 연결 계좌 읽기 API와 기존 엔드포인트에 부가되는 ACC 규칙

계좌 연결(`POST /api/linked-accounts`)과 1원 인증코드 검증(`POST /api/linked-accounts/{linkedAccountId}/verify`)은 **자동구매 API 문서 §2가 정본이며 이 문서가 다시 정의하지 않는다.** 이 절은 그 두 엔드포인트가 다루지 않는 **읽기 표면** 하나를 정의하고, `ACC-BANK-*`가 그 두 엔드포인트의 동작에 부가하는 규칙을 명시한다.

### GET /api/linked-accounts

본인 계좌 연결 상태를 조회한다.

- **목적**: 인증 완료 계좌와 인증 진행 중 계좌를 한 번에 확인.
- **액터**: `USER`(본인). 판매자 정산 수취와 구매자 환불 수취가 같은 계좌 하나이므로 역할을 구분하지 않는다(`ACC-BANK-001`).
- **소유 조건**: `linked_account.user_id = :authUserId`인 행만 반환한다. 타인의 계좌를 지정하는 파라미터는 없다.
- **헤더**: `Authorization` 필수.
- **쿼리**: 없다. **커서 페이지네이션을 쓰지 않는다** — 인증 완료 계좌는 사용자당 최대 1건이고 인증 대기 계좌도 최신 1건만 의미가 있으므로 목록이 아니라 고정 스키마 객체로 응답한다.

응답 `200 OK`

```json
{
  "verified": {
    "id": 12,
    "bankCode": "001",
    "maskedAccountNo": "001617******8792",
    "holderName": "김구매",
    "verified": true,
    "verifiedAt": "2026-08-26T18:03:11+09:00",
    "purpose": ["SETTLEMENT", "REFUND"]
  },
  "pending": {
    "id": 15,
    "bankCode": "088",
    "maskedAccountNo": "088201******4413",
    "holderName": "김구매",
    "verified": false,
    "verifiedAt": null,
    "purpose": ["SETTLEMENT", "REFUND"]
  }
}
```

- 각 객체의 필드 집합은 자동구매 API 문서 §2의 `linked_account` 표현과 정확히 같다. 필드를 더하지 않는다.
- 인증 완료 계좌가 없으면 `"verified": null`이다. 인증 진행 중 계좌가 없으면 `"pending": null`이다.
- `verified`와 `pending`이 동시에 non-null인 상태가 **계좌 교체 진행 중**이다(`ACC-BANK-004`). 이때도 정산·환불의 수취 계좌는 여전히 `verified` 쪽이다.
- 계좌번호 원문, `authText`, `authCode`, 기관 인증정보, 제공자 원문 payload는 이 응답에 없다.

상태·`version` 선행조건: 없음(조회). `linked_account`는 `version`을 두지 않는다.

멱등성: 해당 없음(조회).

부수 효과: 없다. 제공자 호출과 `financial_operation`이 없다.

오류

| `code` | HTTP | 발생 조건 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `INTERNAL_ERROR` | 500 | 그 외 서버 실패 |

계좌가 하나도 없는 회원도 404가 아니라 `{"verified": null, "pending": null}`과 함께 200이다. 계좌 미연결은 정상 상태이며 매물 등록과 구매를 막지 않는다(`ACC-BANK-005`).

- **요구사항**: ACC-BANK-001, ACC-BANK-004, ACC-BANK-005

### 8.1 기존 두 엔드포인트에 부가되는 규칙 (새 엔드포인트 없음)

| 규칙 | 적용 대상 | 내용 |
|---|---|---|
| `ACC-BANK-001` | `POST /api/linked-accounts/{linkedAccountId}/verify` | 인증 완료 계좌는 사용자당 **정확히 1건**이다. 판매자 정산과 구매자 환불이 같은 계좌를 쓰며 역할별로 나누지 않는다. 여러 계좌 중 하나를 고르는 기능은 존재하지 않으므로 그런 선택 파라미터·엔드포인트 호출은 404다 |
| `ACC-BANK-002` | 두 엔드포인트 모두 | 인증은 1원 송금 적요의 **4자리 코드**를 사용자가 되돌려 제출해 성공한 경우에만 `verified_at`을 기록한다. `holder_name`은 금융망 응답값을 저장하며 사용자 지정값은 반영하지 않는다 |
| `ACC-BANK-003` | `POST /api/linked-accounts/{linkedAccountId}/verify` | 인증코드는 발급 후 **10분**에 만료하고(409 `ACCOUNT_AUTH_EXPIRED`) **5회 실패 후 폐기**된다(429 `RATE_LIMITED` 이후 재제출은 409 `ACCOUNT_AUTH_NOT_ISSUED`로 귀결되며 사용자는 계좌 연결부터 다시 시작한다). **폐기·만료는 이전에 인증된 계좌에 아무 영향을 주지 않는다** |
| `ACC-BANK-004` | `POST /api/linked-accounts/{linkedAccountId}/verify` | 새 계좌의 검증이 **성공하는 그 트랜잭션에서만** 이전 인증 계좌의 `verified_at`을 `NULL`로 되돌려 인증 완료 계좌를 1건으로 유지한다. 교체를 시작했다는 이유만으로 기존 인증을 비우지 않는다 — 비우면 교체 도중 발생한 정산·환불이 사용자가 아무것도 하지 않았는데 멈춘다 |
| `ACC-BANK-005` | 매물 등록·구매 경로 전체 | 계좌 연결은 매물 등록의 전제도 구매의 전제도 아니다. 인증 계좌가 없으면 `settlement`는 `AP-ORDER-004`에 따라, `refund`는 `AP-ORDER-007`에 따라 `REQUESTED`로 보류될 뿐이며, 보류 해소 경로는 위 verify 엔드포인트다. **계좌 미연결을 이유로 등록·구매를 거부하는 오류코드는 이 API에 존재하지 않는다** |

---

## 9. 추가 결정

요구사항 문서에 엔드포인트로 명시되지 않았으나 이 문서가 정의한 두 가지와 그 근거다.

- **D1. `GET /api/users/{userId}/reviews`.** `ACC-REV-003`이 코멘트를 저장하도록 정했지만 그것을 읽는 경로가 요구사항에 없다. 읽는 경로가 없으면 저장된 코멘트가 죽은 데이터가 되고, 구매자는 `trustScore` 숫자 하나로만 판매자를 판단하게 된다. 공개 프로필과 같은 공개 읽기 경계(`ACC-PROF-004`)에 두고, 주문 식별자와 리뷰어 식별자는 노출하지 않아 공개 범위를 프로필과 동일하게 유지했다.
- **D2. `GET /api/users/{userId}/violations`.** `ACC-SANCT-005`는 위반 기록이 **본인과 `ADMIN`에게만** 조회된다고 규정하지만, `ACC-PROF-004`는 위반 기록을 **어느 프로필 응답에도 넣지 않는다**고 규정한다. 두 규칙을 동시에 만족시키는 방법은 프로필과 분리된 전용 조회 경로뿐이다. 본인용과 관리자용을 두 경로로 나누지 않고 하나로 둔 것은, 반환 필드가 완전히 같고 접근 판정이 `본인 또는 ADMIN` 한 줄이기 때문이다.

이 두 경우를 제외하면 이 문서의 모든 엔드포인트는 §10의 표에서 하나 이상의 `ACC-*` ID에 직접 대응한다.

---

## 10. 요구사항 추적성

### 10.1 엔드포인트 → 요구사항

| 엔드포인트 | 요구사항 |
|---|---|
| `POST /api/auth/signup` | ACC-AUTH-001, ACC-AUTH-002, ACC-PROF-001 |
| `POST /api/auth/login` | ACC-AUTH-002, ACC-AUTH-003, ACC-AUTH-004, ACC-AUTH-005 |
| `POST /api/phone-verifications` | ACC-PHONE-001, ACC-PHONE-002, ACC-PHONE-003 |
| `POST /api/phone-verifications/{phoneVerificationId}/verify` | ACC-PHONE-001, ACC-PHONE-002, ACC-PHONE-003, ACC-PHONE-004 |
| `GET /api/users/me` | ACC-PROF-001, ACC-PROF-004, ACC-PROF-005, ACC-REV-006, ACC-SANCT-001, ACC-SANCT-004 |
| `PATCH /api/users/me` | ACC-PROF-002, ACC-PROF-003 |
| `GET /api/users/{userId}` | ACC-AUTH-004, ACC-PROF-004, ACC-PROF-005, ACC-REV-006 |
| `GET /api/admin/users/{userId}` | ACC-AUTH-004, ACC-PROF-004 |
| `POST /api/orders/{orderId}/reviews` | ACC-REV-001, ACC-REV-002, ACC-REV-003, ACC-REV-004, ACC-REV-005, ACC-PROF-003 |
| `GET /api/users/{userId}/reviews` | ACC-REV-003, ACC-REV-006, ACC-PROF-004 (추가 결정 D1) |
| `GET /api/users/{userId}/violations` | ACC-SANCT-001, ACC-SANCT-005 (추가 결정 D2) |
| `GET /api/notifications` | ACC-NOTIF-001 |
| `POST /api/notifications/{notificationId}/read` | ACC-NOTIF-001 |
| `GET /api/linked-accounts` | ACC-BANK-001, ACC-BANK-004, ACC-BANK-005 |

### 10.2 요구사항 → 구현 지점 (32개 전수)

| ID | 구현 지점 |
|---|---|
| ACC-AUTH-001 | `POST /api/auth/signup` — `user` 1건 생성, 기본값 세 개, 409 `EMAIL_DUPLICATE`·`NICKNAME_DUPLICATE` |
| ACC-AUTH-002 | `POST /api/auth/signup`(`password_hash`만 저장), `POST /api/auth/login`, §1.6(어떤 프로필 응답에도 비밀번호 없음) |
| ACC-AUTH-003 | `POST /api/auth/login` — 단일 401 `AUTHENTICATION_FAILED`, 동일 비용 더미 연산 |
| ACC-AUTH-004 | §1.3 전역 인증 규율, `GET /api/users/{userId}`(공개 읽기 제외), `GET /api/admin/users/{userId}`(403 역할 불일치), 권한 승격 엔드포인트 부재(404) |
| ACC-AUTH-005 | §1.4, `POST /api/auth/login`의 `expiresAt` = 발급 + 24시간. 리프레시·세션 목록·강제 폐기 엔드포인트 부재(404) |
| ACC-PHONE-001 | `POST /api/phone-verifications`(커밋 후 트랜잭션 밖 SMS 1회), `POST .../verify`(성공 시에만 `phone_verified_at` 기록) |
| ACC-PHONE-002 | `phone_verification`(§1.7) — 6자리, `expires_at = now + 3분`, `attempt_count` 5회 후 `consumed_at` 폐기. 409 `PHONE_CODE_EXPIRED`·`PHONE_CODE_DISCARDED` |
| ACC-PHONE-003 | `POST /api/phone-verifications`의 409 `PHONE_NUMBER_TAKEN`, `POST .../verify` 부수효과 3(교체는 성공 커밋 시점에만 성립) |
| ACC-PHONE-004 | §3 도입부, `POST .../verify` 부수효과 3. 발송 절차 자체는 `AP-NOTIFY-001~003`이 정본 |
| ACC-BANK-001 | `GET /api/linked-accounts`(`verified` 최대 1건), §8.1 |
| ACC-BANK-002 | §8.1 — 정본은 `POST /api/linked-accounts/{linkedAccountId}/verify` |
| ACC-BANK-003 | §8.1 — 10분 만료, 5회 실패 후 폐기, 기존 인증 계좌 불변 |
| ACC-BANK-004 | §8.1, `GET /api/linked-accounts`의 `verified` + `pending` 동시 노출 |
| ACC-BANK-005 | §8.1, `GET /api/linked-accounts`가 계좌 0건에도 200. 보류는 `AP-ORDER-004`·`AP-ORDER-007` |
| ACC-NOTIF-001 | `GET /api/notifications`(최신순, `unreadCount`, 본인 한정), `POST /api/notifications/{notificationId}/read`(첫 시각 보존, 타인 403). 삭제·읽음 취소 부재(404) |
| ACC-PROF-001 | `POST /api/auth/signup` 부수효과 1, `GET /api/users/me` |
| ACC-PROF-002 | `PATCH /api/users/me` — `version` 필수, 409 `VERSION_CONFLICT`·`NICKNAME_DUPLICATE`, 타인 변경 경로 부재 |
| ACC-PROF-003 | `PATCH /api/users/me`(스키마에 `trustScore` 없음 → 400), `POST /api/orders/{orderId}/reviews`(유일한 쓰기 경로는 리뷰 평균 재계산) |
| ACC-PROF-004 | §1.6 두 표현, `GET /api/users/me` / `GET /api/users/{userId}` / `GET /api/admin/users/{userId}` |
| ACC-PROF-005 | §1.6 `sellerCancelledOrderCount`(`CANCELLED` 주문 집계, 별도 컬럼 없음) |
| ACC-REV-001 | `POST /api/orders/{orderId}/reviews` — 구매자만(403), `ux_review_order`로 주문당 1건(409) |
| ACC-REV-002 | 같은 엔드포인트 — `CONFIRMED`만 허용, 그 외 409 `ORDER_NOT_REVIEWABLE`. `SELLER_WON`으로 확정된 주문도 대상 |
| ACC-REV-003 | 같은 엔드포인트 — `score` 1–5 정수(422), `comment` 선택 |
| ACC-REV-004 | 같은 엔드포인트의 "수정·삭제 엔드포인트는 존재하지 않는다"(404) |
| ACC-REV-005 | 같은 엔드포인트 부수효과 2 — 같은 트랜잭션에서 전체 평균 재계산 |
| ACC-REV-006 | §1.6 `trustScore = null`, `GET /api/users/{userId}/reviews`의 0건 응답. 비교 규칙은 `AP-MATCH-005`·`AP-MATCH-006`이 정본 |
| ACC-SANCT-001 | §1.5 응답 형태, §1.6, `GET /api/users/{userId}/violations`. `sell_suspended_until`을 직접 쓰는 엔드포인트 부재(404) |
| ACC-SANCT-002 | §1.4 — 이 문서의 어떤 엔드포인트도 `seller_status`를 검사하지 않는다 |
| ACC-SANCT-003 | §1.5 — 거부 응답 본문에 `sellerStatus`와 `sellSuspendedUntil` 동봉, 상태 변경 0건 |
| ACC-SANCT-004 | `GET /api/users/me`의 `sellerStatus`·`sellSuspendedUntil`·`reactivationPendingListingCount` |
| ACC-SANCT-005 | `GET /api/users/{userId}/violations` — `disputeId`·`resolvedBy` 포함, 제3자 403, 공개 프로필 미노출 |
| ACC-SANCT-006 | §11 내부 트리거 T1 |

---

## 11. 내부 트리거 (엔드포인트 없음)

| 트리거 | 주기 | 동작 | 요구사항 |
|---|---|---|---|
| T1. 판매 정지 만료 스케줄러 | 1분 | `ix_user_suspension (seller_status, sell_suspended_until)`로 `seller_status = 'TEMPORARILY_SUSPENDED' AND sell_suspended_until <= now`인 회원을 찾아 **같은 트랜잭션에서** `seller_status = 'ACTIVE'`, `sell_suspended_until = NULL`로 기록한다. `PERMANENTLY_SUSPENDED`는 `sell_suspended_until`이 NULL이므로 스캔 대상이 아니며 어떤 경과로도 `ACTIVE`가 되지 않는다. **`listing`은 한 행도 쓰지 않는다** — `SUSPENDED_BY_POLICY → AVAILABLE`을 기록하는 유일한 주체는 `LIST-STATE-006`의 판매자 직접 재활성화 요청이고, 그 요청은 `LIST-STATE-007`의 판매자 상태 확인을 지난다. `user.version`을 증가시키지 않는다. 밀린 주기를 되돌려 실행하는 보정 로직을 두지 않는다 | ACC-SANCT-006, ACC-SANCT-001 |

이 전이를 HTTP로 노출하는 엔드포인트는 존재하지 않는다. 사용자가 만료를 앞당기거나 `seller_status`를 직접 쓰는 경로를 호출하면 404다.
