# 마이페이지 · 프로필 (#75)

기준은 `docs/requirements/account-requirements.md`의 ACC-PROF-002~005, ACC-VIBE-001~002, ACC-SANCT-004~005와 `docs/api/account-api.md`의 프로필·제재 이력 계약, `docs/erd/getit-erd.md`의 user/seller_violation 표현이다.

## 범위와 진입

- `/my`: 내 프로필, 판매 상태·평점·취소 횟수, 연락처·포인트 및 기능별 진입점.
  `/me` 조회가 로딩 중이거나 실패하면 프로필 카드 자리만 로딩·오류(재시도)로 바뀐다. 거래 현황·메뉴·로그아웃은 `/me` 값을 쓰지 않으므로 항상 그린다 — 조회가 실패해도 카드·정산·고객센터·로그아웃으로 갈 수 있어야 한다.
- `/my/profile`: 닉네임만 수정한다. `PATCH /api/users/me`에 nickname/version만 보낸다. 이메일·휴대전화는 읽기 전용이다.
- `/users/{userId}`: 비로그인 접근 가능한 공개 프로필. 공개 API만 호출하고 공개 6개 필드만 사용한다. 연락처·포인트·제재 상세·계좌·카드·주문을 포함하지 않는다.
  카드는 둘이다 — 요약(`ProfileSummary`: 닉네임·판매 상태 배지·평점(숫자+별)/판매자 취소 2칸), 받은 리뷰(`SellerReviewSection showSummary={false}`: `받은 리뷰 N개` 제목과 목록만). 닉네임·평점은 화면에 한 번씩만 나온다(S15P21B105-382). Encore Vibe는 별점과 구분이 잘 안 돼 2026-09-27에 화면에서 뺐다 — 서버 필드 `encoreVibeScore`는 타입에 남아 있고, 예전 `VibeCard`·`vibeTier.ts`는 git 기록에 있다. 리뷰 개수는 리뷰 목록 응답에만 있어 요약 카드가 아니라 리뷰 제목이 말한다. `판매자 리뷰 보기` 링크는 두지 않는다 — 같은 목록이 바로 아래 있다.
- `/my/violations`: `/me`에서 얻은 본인 ID로만 조회한다. 커서 페이지 중복을 제거하고 401/403 시 기존 내역도 숨긴다. 관리자 기능은 포함하지 않는다.
- 매물 상세는 응답에 sellerId가 있으면 해당 공개 프로필로 연결한다.

`VITE_USE_MOCK_API=false`이면 실제 API를 사용한다. 그 외에는 메모리 예시이며 로그인 없이 확인할 수 있고 새로고침하면 초기화된다. 내 예시 ID는 733, 다른 판매자 예시는 734다. 닉네임 `다른판매자`는 중복 오류 예시다.

## 상태와 후속 연결

- 평점 null을 0점으로 바꾸지 않는다. Encore Vibe 점수와 판매 상태를 프론트에서 계산하지 않는다. 정지 종료 시간이 지나도 서버 상태가 바뀌기 전에는 판매 가능으로 표시하지 않는다.
- `/my/profile`은 재조회 중 이전 프로필을 그린 채로 둔다(`useMyProfile({ keepData: true })`). 휴대전화 번호 변경 인증 뒤 재조회해도 폼을 다시 마운트하지 않아 인증 완료 안내와 입력 중인 닉네임이 남고, 닉네임 칸은 서버 닉네임이 바뀐 경우에만 따라간다(#354). "최신 정보로 다시 시작"·오류 재시도만 입력과 잠금을 처음 상태로 돌린다.
- 중복 저장을 막고 VERSION_CONFLICT 또는 결과 불명 오류 후에는 재조회해야 다시 저장할 수 있다. 중복 닉네임·422는 입력을 수정할 수 있다. 세션/사용자가 바뀐 이전 요청 결과를 버린다.
- #76: `SellerReviewSection`이 `/users/{userId}/reviews`로 연결한다. `PublicProfilePage`의 reviews 분기 내부 연결 영역을 공유 리뷰 목록으로 교체하면 된다. 이번 작업은 리뷰 API 조회·작성·수정·삭제를 구현하지 않는다.
- 계좌 `/my/accounts`와 포인트 `/my/points`는 준비 안내까지, 카드 `/my/payments`·알림 `/notifications`·자동구매 `/agents`·주문 `/my/purchases`, `/my/sales`는 기존 경로 진입점까지다. 해당 화면의 실제 API 연동 완료를 의미하지 않는다.
- #73은 별도 MR이므로 이번 브랜치에 가격제안 코드나 메뉴를 가져오지 않았다. 합칠 때 양쪽의 App/AppShell/매물 상세/MY 진입점을 보존한다.

## 검증

frontend에서 실행:

- `npm test -- --maxWorkers=1 --testTimeout=15000 --reporter=dot src/pages/my/ProfilePages.test.tsx src/pages/my/MyPages.test.tsx src/api/profiles.test.ts`: 3개 파일, 47개 통과.
- `npm test -- --maxWorkers=1 --testTimeout=15000 --reporter=dot`: 최신 develop 반영 후 최종 29개 파일, 353개 통과.
- `npm run build`: 통과.
- `npm run lint`: 오류 없음, 기존 Fast Refresh 경고 3건.
- 실제 미리보기 브라우저: 닉네임 저장 → MY 반영 → 공개 프로필, 중복 닉네임 오류, 리뷰 연결 화면, 제재 이력 빈 상태 확인. Tab 이동과 포커스 링, Enter 저장 확인. 360/393px에서 가로 넘침 없음.
- 데스크톱 1440px 화면 시각 확인 및 가로 넘침 없음.
- 문서 검증: ID/AC 불일치 0건, API 제목 중복 0건. 금지어 검색은 기존 계획 문서에 있는 검증 명령 2행만 검출. `git diff --check` 통과.

실제 인증 서버 및 백엔드와의 종단 간 연동은 미검증이다. 요구사항·API·ERD 계약은 변경하지 않았다.
