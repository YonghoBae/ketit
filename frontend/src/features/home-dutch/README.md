# 홈 가격이 내려가는 티켓 (#93)

## 실제 API 연결

`MarketPage`는 검색어와 카테고리가 없는 홈에서 `HomeDutchSection`을 조립한다. API 모드에서는 `GET /api/home/dutch-listings`를 토큰과 query 없이 호출하고, mock 모드에서는 `createPreviewLoader`만 사용한다. preview 데이터가 production 오류의 fallback으로 사용되는 경로는 없다.

응답 정본은 `docs/api/listing-api.md`의 `GET /api/home/dutch-listings`와 `LIST-DUTCH-008`이다. `frontend/src/api/homeDutch.ts`가 `{ items, pricedAt }`와 카드 필드를 검증한다. `DUTCH`·`AVAILABLE` 선별과 정렬은 서버 책임이며 FE가 검색 첫 페이지를 거르거나 가격을 계산하지 않는다.

## 가격과 시간

- 서버가 준 `currentUnitPrice`, `discountRate`, `dutch.floorPrice`, `dutch.nextUnitPrice`, `dutch.nextDropAt`을 그대로 표시한다.
- 응답을 받은 시점의 `Date.now()`와 `pricedAt` 차이를 clock offset으로 저장한다. countdown은 `Date.now() + offset`과 `nextDropAt`의 차이다.
- 0초가 되면 같은 목록 endpoint를 다시 호출하며, 서버의 새 응답 전체가 도착한 뒤에만 가격을 교체한다.
- 재조회 실패 시 가격을 자체 변경하지 않고 오류와 수동 재시도를 제공한다.
- pending 요청을 합치고 component unmount 시 fetch와 interval을 정리한다.
- `nextUnitPrice`와 `nextDropAt`이 모두 `null`이면 최저가 도달 상태로 표시하고 countdown하지 않는다.
- 목록이 비면(로딩도 오류도 아닌데 `items.length === 0`) 구획 전체를 그리지 않는다 — 홈 네 구획 공통 규칙이다(design spec §7, 루트 `frontend/CLAUDE.md`). 로딩·오류는 이 규칙과 무관하게 그대로 보인다.

## Preview 검증

- `/design/home-dutch-preview.html`에서 진행 중, 최저가 도달, 빈 목록, 오류 후 재시도, 5초 경계 재조회 상태를 확인한다.
- preview loader는 HTTP 없이 계약과 같은 `{ items, pricedAt }` 스냅샷을 반환한다.
- preview 상세 경로만 기존 샘플 ID로 연결하고 production은 `/tickets/{listingId}`를 사용한다.

## 검증 명령

```bash
npm test -- --run src/api/homeDutch.test.ts src/features/home-dutch/HomeDutchSection.test.tsx
npm test
npm run build
npm run lint
```

실서버와 실제 모바일 기기 검증은 자동 테스트 및 브라우저 viewport 검증과 구분해서 기록한다.
