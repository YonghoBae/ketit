# S15P21B105-120 검증 기록

- 기준: origin/develop 9e6b9000ef2ba821cfa8e16cca709418f6fe70c1
- 브랜치: feature/S15P21B105-120-lastcall-mobile-calendar
- 별도 worktree: C:/Users/SSAFY/Desktop/S15P21B105-120
- 기존 base worktree 제품 코드 변경 없음. commit/push/MR 미실행.

## 원인과 변경

배포 `/lastcall?view=calendar&date=2026-09-29`의 393px 화면에서 제목 폭은 22.28px, `택시안에서 [부산]` scrollWidth는 73px였다. 중첩 padding과 `truncate`/nowrap로 한 줄 말줄임이 조기에 발생했다.

768px 미만에서 달력 padding 12→4px, 열 간격 4→2px, 셀 좌우 padding 제거, 카드 좌우 padding 2px와 장식 border 제거. 제목은 11px/14px line-height, 두 줄 28px, line-clamp-2. 시간은 9px 보조 텍스트. 768px 이상 기존 카드 규격 유지.

선택 날짜 요약은 기존 summarizePerformances(selectedItems)를 재사용한다. 날짜/공연 건수/시간/전체 제목만 표시하며 가격·포스터·좌석과 상세 링크는 기존 목록에 남긴다. 새 aria-live 없음. +N은 날짜 button 내부의 보조 span이며 클릭과 키보드 날짜 선택으로 전체 요약에 접근한다. 기존 aria-pressed/aria-current/focus-visible 유지.

공백 없는 긴 제목 검증에서 기존 상세 카드 overflow를 발견하여 모바일 제목 줄바꿈만 추가했다. API, 월 query, grouping, 라우팅은 변경하지 않았다. 기존 화면에 별도 오늘 이동 버튼은 없으며 오늘 날짜 aria-current는 유지한다.

## 브라우저

- 배포 원본으로 원인 확인. 수정본은 localhost:5180의 실제 LastcallPage를 사용.
- 직접 cross-origin 요청은 CORS 오류. git에서 제외되는 node_modules/.cache의 검증용 Vite 프록시로 배포 공개 API를 연결했다. production 설정 변경 없음.
- 실제 9월 응답: listingId 6/12/9/4/8/11. 택시안에서, 늘근도둑이야기, 한뼘사이 등 확인. 9월 29일 두 공연 요약 및 기존 상세 링크 확인.
- 실제 목록에 없는 나의 PS 파트너/사춘기 메들리 및 +2건은 별도 격리 HTML의 합성 데이터로 확인. 실서버 데이터라고 간주하지 않는다.
- 360px: 두 줄 clamp와 전체 제목 패널 확인. 일부 긴 이름은 두 줄 뒤 말줄임. document scrollWidth 345px(세로 스크롤바 제외)로 가로 overflow 없음.
- 390px: 나의 PS 파트너가 두 줄로 전부 표시. scrollWidth 375px.
- 393px: 제목 약 40px/높이 28px, CSS -webkit-line-clamp 2. scrollWidth 378px.
- 1440px: 기존 한 줄 카드 스타일, 요약 display:none. scrollWidth 1425px.
- Enter/Space 날짜 선택, +2건 선택, 0/1/2/4건 요약, 전체 제목 및 시간, 기존 상세 목록 확인.
- 실제 API 월 이동(9→10 빈 달→9), 리스트/달력 전환, 티켓 보기 /tickets/6 및 뒤로가기 날짜 복원 확인.
- 실기기 iOS Safari 및 스크린리더는 미검증. 브라우저 viewport 검증과 구분한다.

## 자동 검증

- 관련: npm run test -- src/pages/LastcallPage.test.tsx src/pages/LastcallPage.api.test.tsx src/api/useListingSearch.test.tsx — 3파일 14개 통과.
- 전체 기본 병렬 실행은 OffersPage 테스트 1건이 5초 timeout. 제품 코드 변경 없이 worker 제한으로 재실행.
- 전체: npm run test -- --maxWorkers=2 — 최종 63파일 588개 통과 (84.27초).
- npm run build 통과. 500kB 초과 chunk 경고 존재.
- npm run lint: 오류 0, 기존 Fast Refresh 경고 3(CategoryTabs/store/AuthProvider), 새 lint 경고 없음.
- git diff --check 통과.

## 한계

7열 달력의 특성상 모든 긴 제목 전체를 셀 안에 표시할 수는 없다. 전체 제목은 요약 패널에서 확인한다. 기존 월 조회 limit=100 및 grouping 정책은 이번 UI 변경 범위에서 유지했다. 사용자 실기기 확인과 리뷰 후 커밋/MR 진행 가능하며 Jira Done 및 배포는 수행하지 않았다.


## 최종 breakpoint 보완

#120 변경분의 반응형 복원만 sm→md로 맞췄다. compact 카드/두 줄 제목/축소 여백/요약 패널은 768px 미만에서 적용된다. 기존 상세 카드 배치, 월 도구 배치, 빈 셀 높이의 sm 규칙은 유지한다. +N건은 기존 span이며 nested button이 없음을 회귀 테스트에서도 확인했다.

실제 API 연결 localhost 달력에서 측정한 최종 결과:

| viewport | document scrollWidth | 제목 높이 | 요약 패널 |
|---|---|---|---|
| 360 | 345 | 28 | 표시 |
| 390 | 375 | 28 | 표시 |
| 393 | 378 | 28 | 표시 |
| 640 | 625 | 28 | 표시 |
| 667 | 652 | 28 | 표시 |
| 720 | 705 | 28 | 표시 |
| 767 | 752 | 28 | 표시 |
| 768 | 753 | 10 | 숨김 |
| 1024 | 1009 | 10 | 숨김 |
| 1440 | 1425 | 10 | 숨김 |

세로 스크롤바 15px를 제외한 문서 폭이며 가로 overflow 없음. 640/767/768 스크린샷 확인. 767→768에서 기존 한 줄 카드 및 요약 숨김에 따른 의도된 세로 재배치는 있으나 선택 날짜는 유지되고 겹침/가로 밀림은 없다. 실기기 검증은 수행하지 않았다.

관련 테스트 3파일 14개 통과. build 통과(500kB chunk 경고 유지), lint 오류 0/기존 Fast Refresh 경고 3. commit/push/MR 없음.
최종 보완 후 전체 재실행: npm run test -- --maxWorkers=2, 63파일 588개 통과 (98.58초).
