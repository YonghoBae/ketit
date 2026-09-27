# 거래 리뷰 (#76)

기준: Jira S15P21B105-76, ACC-REV-001~006 및 대응 AC, ACC-VIBE-001~002, account-api.md §5, trade-api.md 주문 상세, order-api.md 구매자 목록, ERD §3.25.

## 범위

- `/my/reviews/write`: 인증된 구매자의 CONFIRMED 주문 목록을 커서로 조회한다. 목록 응답을 받은 뒤에도 상태를 확인하여 작성 진입을 제한한다.
- `/trade/{orderId}/review`: 조회 및 제출 직전에 `/me`와 주문 상세로 구매자·CONFIRMED 여부를 확인한다. 최종 권한과 중복 보장은 서버 책임이다.
- 작성 폼 위에 `리뷰 대상 · 공연명 · 회차 · 판매자 닉네임` 한 줄 카드를 둔다. 주문 상세는 `listing.performanceId`·`sessionStartsAt`·`sellerId`만 주므로 제목은 `GET /api/performances/{performanceId}`, 닉네임은 `GET /api/users/{userId}`로 읽고, 실패한 칸만 뺀다(폼은 막지 않는다).
- 평균 평점은 소수 한 자리(`4.0 / 5`)로 표시한다. 평점은 `Stars.tsx`로 그린다 — 표시(`StarRating`)는 평균을 별 폭 비율로 칠하고, 입력(`StarInput`)은 별을 누르면 그 별까지 칠한다(라디오 그룹이라 키보드로도 고른다). Encore Vibe는 화면에 그리지 않는다. `SellerReviews`의 `showSummary={false}`는 판매자 요약을 빼고 `받은 리뷰 N개` 제목만 둔다(공개 프로필 전용 — 위 카드와 겹친다). `판매자 리뷰 보기` 링크는 없다.
- 빈 목록은 `첫 거래 리뷰를 기다리고 있어요.`이고, 첫 페이지에 다음 페이지도 없으면 페이지 이동을 그리지 않는다.
- POST 본문은 score(1~5 정수), 선택 comment(최대 1000자)뿐이다. version이나 Idempotency-Key를 추가하지 않는다.
- 성공·REVIEW_ALREADY_EXISTS 응답 후에는 입력을 닫고 판매자 프로필과 리뷰 첫 페이지를 다시 조회한다. 재조회 실패가 성공한 작성을 취소하지 않는다. 다른 오류 후 자동 재전송하지 않으며 주문 재조회 후에만 다시 입력한다.
- `/users/{userId}/reviews`: 공개 리뷰, 이전/다음 커서 이동. 닉네임·평점·내용·작성일만 표시한다. 주문/구매자 식별자·관람 공연은 노출하지 않는다.
- `/my/reviews`: 기존 임의 레벨/관람 내역 UI를 제거하고 본인의 받은 리뷰로 연결한다.
- 리뷰 수정·삭제 API나 Vibe 계산/활동 적립은 없다. 평점·Vibe는 서버 조회값을 사용한다.

## 연결 제약

최신 origin/develop `b86aef7`에서 시작했다. #73/#75 작업 커밋을 가져오지 않았다.

#75가 병합된 origin/develop e6ff2bd를 반영했다. 공개 프로필과 MY의 SellerReviewSection은 실제 목록을 표시하며, /users/:userId/reviews는 SellerReviewsPage로 연결한다. 중복 라우트와 준비 안내 분기를 제거했다. 공개 프로필의 실제 리뷰 표시를 통합 테스트로 확인한다. 실제 서버 연동 검증은 별도다.

주문 상세·목록에는 hasReview/reviewId가 없고, 공개 리뷰에는 orderId가 없다. 따라서 **다른 세션에서 작성한 주문의 리뷰 여부를 사전에 확정할 수 없다.** 이번 세션에서 성공/중복 응답을 받은 주문은 작성 완료로 표시한다. 그 밖에는 서버의 409 REVIEW_ALREADY_EXISTS로 처리한다. 리뷰를 닉네임으로 매칭하거나 존재하지 않는 조회 API를 만들지 않았다. 세션 간 작성 버튼을 미리 숨기려면 주문 응답의 작성 여부 계약이 필요하다.

기존 구매 내역/거래 페이지는 별도 프로토타입이므로 리뷰 링크는 확정 주문 선택 화면으로 연결한다. 숫자 주문 ID를 확보한 후속 주문 화면은 `/trade/{orderId}/review`로 직접 연결할 수 있다.

## 미리보기

VITE_USE_MOCK_API=false이면 실제 API, 그 외에는 메모리 예시다. 로그인 없이 확인 가능하고 새로고침하면 초기화된다.

- `/my/reviews/write`: 예시 확정 주문 9107 선택 → 리뷰 작성.
- `/trade/9108/review`: 미확정 주문, 작성 차단.
- `/trade/9109/review`: 타인 주문, 작성 차단.
- `/users/733/reviews`: 21건의 예시 리뷰와 페이지 이동.
- `/users/734/reviews`: 리뷰 0건·평점 null.
- 미리보기 작성 후 프로필 수치는 고정 예시 응답이다. 실제 Vibe/평균 계산을 흉내 내지 않는다.

## 검증

frontend에서 실행:

- `npm test -- --maxWorkers=1 --testTimeout=15000 --reporter=dot src/pages/ReviewWritePage.test.tsx src/pages/SellerReviewsPage.test.tsx src/api/reviews.test.ts src/pages/my/MyPages.test.tsx`: 4개 파일 54개 통과.
- `npm test -- --maxWorkers=1 --testTimeout=15000 --reporter=dot`: 전체 30개 파일 360개 통과.
- `npm run build`: 통과.
- `npm run lint`: 오류 없음, 기존 Fast Refresh 경고 3건.
- 브라우저: 확정 주문 선택 → 필수 평점 오류 → 방향키 평점 선택 → Tab 이동·포커스 링 → Enter 등록 → 작성 완료 및 리뷰/프로필 재조회 → 커서 다음/이전 확인. 393px 작성 화면·360px 목록 가로 넘침 없음.
- 문서 검증: ID/AC 불일치 0, API 제목 중복 0. 금지어 검색은 기존 계획 문서의 검증 명령 2행만 검출. git diff --check 통과.

실제 인증 서버/백엔드 연동, DB 중복·동시성 및 점수 트랜잭션은 미검증이다. 프론트 테스트는 서버 인수조건을 보장하지 않는다. 요구사항/API/ERD 계약은 변경하지 않았다.

## develop 통합 검증 (2026-09-03)

- origin/develop e6ff2bd 반영 후 전체 테스트 45개 파일 456개 통과 (위 전체 테스트 명령 재실행).
- build 성공 (번들 500kB 초과 경고), lint 오류 없음 (기존 Fast Refresh 경고 3개).
- 공개 프로필 실제 리뷰 빈 목록·페이지 컨트롤 연결 테스트 및 기존 리뷰 작성·커서 테스트 통과.
- 이번 브라우저 수동 검증은 로컬 연결 오류로 미완료. 위 브라우저 결과는 통합 이전 기록이다.
- 문서 검증: ID/AC 불일치 0, API 제목 중복 0, 금지어는 기존 계획 검사 명령 2행뿐이다.
