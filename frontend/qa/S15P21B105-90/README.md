# #90 모바일·접근성·라우팅 최종 통합 QA

2026-09-08. 최신 `origin/develop`의 #85 관리자 분쟁, #93 홈 DUTCH 실제 API 연결 및 주요 FE/BE 병합 내용을 포함해 최종 통합 QA를 수행했다. **MR 병합 전이므로 Jira #90은 진행 중으로 유지한다.**

- 브랜치: `feature/S15P21B105-90-mobile-accessibility-routing`
- 최신화 기준: `origin/develop` `0447979459fa494d438535bff6b54112f006759f`
- develop 병합 커밋: `4222eb06404652e4b0cf53ea05eadbb63e7ed720`
- 충돌: 없음
- 라우트: `App.tsx`의 51개 선언(조건부 preview 2개와 wildcard 포함), 구체 경로 51개 검증

## 검증 환경과 근거

- 로컬 Vite mock/preview 서버와 인앱 브라우저에서 360×800, 393×852, 1440×900을 확인했다.
- 51개 구체 경로를 각 폭에서 직접 URL로 열어 총 153회 초기 렌더와 문서 가로 overflow를 측정했다. 비동기 화면은 500ms 후 재확인했다.
- 모든 경로에서 문서 가로 overflow가 없었고, 지연 렌더링 경로도 `main` 영역을 정상 표시했다.
- preview 인증 세션 때문에 `/login`, `/signup`은 홈으로 이동했다. 실제 로그인 폼과 서버 인증 성공을 뜻하지 않는다.
- [route-measurements.json](route-measurements.json), [final-browser.json](final-browser.json), [preview-interactions.json](preview-interactions.json), [auth-error-scenarios.json](auth-error-scenarios.json)은 1차 QA 원본 증거다. 이번 최종 통합 QA 결과는 이 문서와 최신 자동 테스트 결과로 갱신했다.
- 실제 backend 서버, ADMIN/USER 테스트 계정, Toss·계좌·SSAFY API, 보호 파일 저장소, 물리적 모바일과 스크린리더는 제공되지 않았다. 구현 존재와 실제 환경 통합 검증을 구분했다.

## 최종 검증 대상

| 영역 | 경로/기능 | 최종 확인 |
| --- | --- | --- |
| 인증 | `/login`, `/signup`, 보호 경로 | mock 인증, 401/403 처리, 관리자 가드 자동 테스트. 실계정 미검증 |
| 홈 | `/` | 일반 매물, 인기차트 preview, 홈 DUTCH loader·상태·상세 이동 |
| 검색 | `/search` | preview/실 API 화면, 자연어 해석 계약 및 fallback 테스트 |
| 라스트콜 | `/lastcall` | 달력/목록, 월·날짜 query 복귀, 오류 재시도 |
| 공개 상세 | `/tickets/:ticketId`, `/performances/:performanceId` | 정상/잘못된 ID, 상세 이동과 반응형 |
| 프로필·리뷰 | `/users/:userId`, `/users/:userId/reviews`, 리뷰 작성 경로 | 공개 정보, 목록·작성 상태, 잘못된 ID |
| 구매·가격제안 | `/checkout/:ticketId`, `/tickets/:ticketId/offers`, `/my/offers` | create/list/accept/reject/withdraw 상태와 409 자동 테스트 |
| 자동구매 | `/agents` 이하 5개 경로 | 목록·생성·대화·매칭 화면과 경로 이동 |
| 주문 채팅 | `/chat`, `/chat/:threadId` | 목록, 메시지·첨부·중복 제거·구독/재연결 자동 테스트 |
| 거래·분쟁 | `/trade/:orderId` 및 분쟁 경로 | 상태별 화면, 오류, 파일 첨부, 상세 이동 |
| 판매·OCR | `/sell`, `/sell/:listingId/edit`, `/my/listings` | 등록/수정/목록, OCR 정상·부분·빈 결과·오류 |
| 마이페이지 | `/my` 이하 14개 경로 | 프로필, 위반, 포인트, 주문·판매·리뷰·설정 화면 |
| 관리자 | `/admin/disputes`, 상세, `/admin/performance-sync-runs` | ADMIN 가드, 목록·상세·증빙·판정·모달 자동/preview 검증 |
| 오류 경로 | 없는 ID와 wildcard | 오류/복귀 상태, wildcard 홈 이동 |

## 반응형 및 모바일 하단 네비게이션

- 360px: 51개 경로 가로 overflow 0건. 지연 렌더링 화면 재확인 완료.
- 393px: 51개 경로 가로 overflow 0건. 지연 렌더링 화면 재확인 완료.
- 1440px: 51개 경로 가로 overflow 0건. 데스크톱 레이아웃 회귀 없음.
- 홈에서 모바일 하단 네비게이션 `nav[aria-label="주요 화면"]`은 `position: fixed`, 높이 72px, viewport 하단 고정을 유지했다.
- 360px와 393px에서 문서 최하단 → PageUp을 각각 3회 반복했다. 모든 단계에서 하단바의 `bottom`은 viewport 높이와 같고 `top`은 viewport 높이-72px로 유지되어 사라짐이나 밀림이 재현되지 않았다.
- `pb-[max(0.875rem,env(safe-area-inset-bottom))]`이 적용돼 있다. 실제 노치 기기의 safe-area 및 모바일 브라우저 overscroll은 환경 의존 미검증으로 남긴다.

## 접근성 및 라우팅

- 공통 Modal은 #85 병합본에서 Tab/Shift+Tab focus trap, Escape 닫기, 닫은 뒤 trigger focus 복귀를 테스트로 확인했다.
- 관리자 분쟁 preview에서 목록·상세·판정 모달의 키보드 경로와 긴 텍스트 반응형을 확인했다.
- 아이콘 전용 첨부/탐색 버튼의 accessible name, 폼 label, 오류 alert, loading/status, disabled 상태는 관련 테스트와 AX 트리로 점검했다.
- 51개 경로 직접 진입, 잘못된 ID, wildcard, 경로 간 이동을 확인했다. 비동기 상태가 다음 상세에 남는 문제는 관련 기능 테스트에서 재검증했다.
- `/admin/performance-sync-runs`는 이번 수정으로 렌더 전에 공통 `AdminGate`를 통과한다. USER는 관리자 API를 호출하기 전에 403 화면을 본다.
- 실제 브라우저의 새로고침 토큰 복구, 실계정 ADMIN 성공 접근, 스크린리더 읽기 순서는 환경 의존 미검증이다.

## 기능별 결과

### 홈 DUTCH (#93)

- production 모드에서 `GET /api/home/dutch-listings`를 호출하고 preview 데이터는 production fallback으로 사용하지 않는다.
- `{items, pricedAt}` 응답 검증, 현재가·다음가·다음 하락 시각·최저가, 0초 재조회, loading/empty/error/retry, 상세 이동 테스트가 통과했다.
- backend controller/service/repository/security/test가 develop에 존재한다. 실제 HTTP의 public access와 `Cache-Control: no-store`는 서버 미기동으로 실측하지 못했다.

### 인기차트

- `PopularChart`는 현재 `!USE_REAL_API`에서만 표시된다. production 집계/조회 API 연결은 없다.
- 이는 새 회귀가 아니라 기존 preview 전용 상태이며, 실제 연동이 MVP 범위라면 별도 FE/BE 후속 작업이 필요하다.

### 라스트콜

- 달력/목록 전환, 월 이동, 복수 티켓, 1매 가격, query 기반 날짜·보기 상태 복귀가 유지된다.
- 실제 API 조회 오류에 `다시 시도` 버튼을 추가했고 동일 조건으로 재조회하는 테스트를 추가했다.
- 검색 첫 페이지 `limit: 100`만 사용한다. 한 달에 100개를 초과하면 이후 매물이 누락될 수 있어 pagination/노출 정책 후속이 필요하다.

### 관리자 분쟁 (#85)

- 최신 develop의 목록 wrapper, 상세·주문·회원·증빙·판정 API 계약과 FE mapper를 대조했다.
- ADMIN 가드, 상태 필터, cursor, 401/403, 판정 중복 방지, Idempotency-Key, version/orderVersion 409 후 재조회 및 자동 재판정 금지는 자동 테스트 565개 집합에 포함돼 통과했다.
- 공통 Modal 포커스 수정이 병합돼 관련 테스트가 통과했다.
- 실제 ADMIN 계정, 보호 저장소, 환불/거절 실호출은 환경 의존 미검증이다.

### 가격제안 (#73)

- create/list/accept/reject/withdraw, cursor, 10분 예약 표현, listingVersion 409, STOMP 업데이트/중복 제거 테스트가 통과했다.
- 다른 PENDING 자동 거절과 예약 만료 처리는 서버 책임이며 backend 구현은 develop에 존재한다. 실제 STOMP 연결은 환경 의존 미검증이다.

### OCR (#72)

- backend 정본의 OCR `rowNo: number | null`과 달리 FE가 `string | null`로 선언한 실제 계약 오류를 수정했다.
- OCR 제안값은 입력 폼에 적용할 때만 문자열로 변환한다. JPEG/PNG, 5MB, 부분·빈 결과, 401/422/429 및 전송 오류 처리 테스트가 통과했다.
- 실제 OCR provider와 multipart HTTP 전송은 환경 의존 미검증이다.

### 자연어 검색 (#68)

- develop backend에서 회차·배송수단 DB 대조, `unresolvedValues`, 1~200자 검증, fallback 후 GET 검색 계약을 확인했다.
- FE 검색 화면과 관련 자동 테스트가 통과했다. 실제 SSAFY/OpenAI provider 호출은 환경 의존 미검증이다.

## 발견 및 수정

### A. 이번 MR에서 수정 완료

1. 라스트콜 상세 방문 뒤 달력/선택 날짜가 사라지는 문제: query에 보기·날짜 상태 보존.
2. AgentListPage의 `GETIT` 잔존 문구: `KETIT`으로 수정.
3. 알림/공연 적재 이력에서 조회 실패와 빈 목록이 함께 표시되는 문제: 성공 응답 전에 빈 상태를 표시하지 않게 수정.
4. 관리자 공연 적재 이력 사전 권한 누락: 공통 `AdminGate`로 USER의 관리자 API 호출을 렌더 전에 차단.
5. 라스트콜 실제 API 오류 재시도 진입점 누락: 공통 ErrorState와 동일 조건 재조회 추가.
6. OCR `rowNo` 계약 불일치: `number | null`로 맞추고 폼 적용 경계에서 문자열 변환.

### B. FE 후속 필요

- 라스트콜은 cursor를 소비하지 않아 월간 100개 초과 데이터의 완전성을 보장하지 못한다.
- 인기차트는 production API 연결 없이 preview 전용이다.
- `/my/accounts`는 준비 중 화면이며 실제 계좌 패널은 `/my/payments`에 있다. 진입점 정리가 필요하다.
- 주소록·알림 설정·기존 reverse 화면 일부는 local store/fixture 기반이다. 운영 연동 범위에 포함된다면 원래 기능 Jira에서 처리해야 한다.

### C. BE/API blocker

- #85 목록 wrapper와 #93 홈 DUTCH API를 막던 이전 blocker는 최신 develop에서 해소됐다.
- 이번 MR 변경 자체를 막는 새 BE 계약 불일치는 발견하지 못했다.
- 인기차트 production 계약과 라스트콜 100개 초과 노출 정책은 확정/연결이 필요하다.

### D. 환경 의존 미검증

- 실서버 USER/ADMIN 로그인, refresh와 원래 경로 복귀, 배포 CORS/preflight.
- 보호 파일 업로드/다운로드, OCR/SSAFY provider, 채팅 WebSocket/STOMP 실제 연결.
- Toss 테스트 결제, 카드 취소, 계좌 인증/정산 gateway와 안전한 관리자 판정 실호출.
- 물리적 Android/iOS 키보드·overscroll·노치 safe-area 및 스크린리더.

## 테스트 및 정적 검증

- 최종 핵심 기능 묶음: 16개 파일, **181개 통과**. App/AppShell, 라스트콜, 홈 DUTCH, 검색, 채팅, 가격제안, OCR, 관리자 분쟁, Modal 포함.
- 전체: `npm run test -- --maxWorkers=1` → 59개 파일, **565개 통과**, 실패 0.
- build: `npm run build` 통과. JS 587.73kB로 500kB chunk 경고가 남아 있다.
- lint: `npm run lint` → 오류 0, 기존 Fast Refresh 경고 3개(CategoryTabs, store, AuthProvider).
- `git diff --check`: 통과.

## 상태 판단

- 최신 develop 반영, 코드 충돌 없음, 관련·전체 테스트와 build/lint 통과, 51개 경로와 세 폭의 주요 반응형 검증을 완료했다.
- 이번 MR의 제품 코드 blocker는 없다. 실서버·외부 서비스·실기기 항목은 MR 본문에 미검증으로 남기고 **MR !85는 Ready for review로 전환 가능한 상태**다.
- B 항목은 별도 기능 완성도 후속이며 최종 배포 판단 전에 담당 Jira에서 확인해야 한다.
- 저장소 규칙상 작성자 외 1명의 승인과 모든 `must:` 대화 해결 후 squash merge해야 한다.
- Jira #90은 MR merge 전이므로 Done 처리하지 않는다. 병합 후 환경 의존 항목의 수행 여부와 후속 티켓 연결을 확인해 완료 판단한다.
