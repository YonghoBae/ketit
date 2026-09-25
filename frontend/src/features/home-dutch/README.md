# 홈 자동인하 티켓 (#93)

## 실제 API 연결

`MarketPage`는 검색어와 카테고리가 없는 홈에서 `HomeDutchSection`을 조립한다. API 모드에서는 `GET /api/home/dutch-listings`를 query 없이 호출하고, 로그인 상태면 토큰을 싣는다 — 서버가 본인이 올린 매물을 뺀다(`LIST-HOME-003`). 로그아웃 상태는 토큰 없이 부른다. mock 모드에서는 `createPreviewLoader`만 사용한다. preview 데이터가 production 오류의 fallback으로 사용되는 경로는 없다.

응답 정본은 `docs/api/listing-api.md`의 `GET /api/home/dutch-listings`와 `LIST-DUTCH-008`이다. `frontend/src/api/homeDutch.ts`가 `{ items, pricedAt }`와 카드 필드를 검증한다. `DUTCH`·`AVAILABLE` 선별과 정렬은 서버 책임이며 FE가 검색 첫 페이지를 거르거나 가격을 계산하지 않는다.

## 가격과 시간

- 서버가 준 `currentUnitPrice`, `discountRate`, `dutch.floorPrice`, `dutch.nextUnitPrice`, `dutch.nextDropAt`을 그대로 표시한다.
- 응답을 받은 시점의 `Date.now()`와 `pricedAt` 차이를 clock offset으로 저장한다. countdown은 `Date.now() + offset`과 `nextDropAt`의 차이다.
- 0초가 되면 같은 목록 endpoint를 다시 호출하며, 서버의 새 응답 전체가 도착한 뒤에만 가격을 교체한다.
- **로딩 문구는 응답을 한 번도 받지 못했을 때만 그린다**(2026-09-25, S15P21B105-332). 0초·창 포커스·탭 복귀의 재조회 동안에는 보이던 카드를 그대로 두고, 새 응답이 오면 그때 통째로 바꾼다. 예전에는 재조회마다 카드를 숨기고 `티켓 가격을 확인하고 있어요.`만 그려, 배포본 412px에서 카드 셋이 수시로 접혔다 펴졌다. 빈 목록을 받은 뒤의 재조회도 구획을 다시 세우지 않는다.
- 재조회 실패 시 가격을 자체 변경하지 않고 오류와 수동 재시도를 제공한다. 실패한 스냅샷의 카드는 내린다 — 다음 인하 시각이 지난 가격을 살아 있는 값처럼 두지 않기 위해서다. 그래서 `다시 시도`는 첫 로드처럼 로딩 문구를 거친다.
- pending 요청을 합치고 component unmount 시 fetch와 interval을 정리한다.
- `nextUnitPrice`와 `nextDropAt`이 모두 `null`이면 최저가 도달 상태로 표시하고 countdown하지 않는다.
- **카드는 `다음 174,000원 · 00:09:58`을 그린다**(2026-09-22). 승인 시안 `prototype_04_lastcall.html`의 `dutch-card`가 카드의 절반을 여기에 쓰고, `frontend/DESIGN.md`가 인하 예고를 `{color.green-deep}` 글자로 못박았다. 예전에는 `countdown()`과 `nextUnitPrice`를 계산만 하고 그리지 않아, 카드가 말할 수 있는 상태가 `최저가 도달` 하나뿐이었다 — 제목은 "가격이 내려가는 티켓"(2026-09-23에 `자동인하 티켓`으로 줄이기 전 이름)인데 내용은 "이미 다 내려간 티켓"이었다.
- 상태가 바뀌어도 그 줄은 사라지지 않는다(`최저가 도달`·`가격 확인 중`이 같은 자리·같은 크기로 들어간다). 줄이 생겼다 없어지면 1초마다 카드 높이가 흔들린다.
- **막대는 정가→최저가 구간에서 얼마나 내려왔는지다** — `(faceValue - currentUnitPrice) / (faceValue - floorPrice)`. 남은 시간이 아니라 내려온 값을 재는 이유는, 시간을 재면 바로 위 countdown과 같은 말이 되기 때문이다. 이 막대는 매물끼리 비교되는 값(어느 것이 바닥에 가까운가)을 말한다. 위 문장과 같은 값을 다르게 말할 뿐이라 `aria-hidden`이다.
- 목록이 비면(로딩도 오류도 아닌데 `items.length === 0`) 구획 전체를 그리지 않는다 — 홈 네 구획 공통 규칙이다(design spec §7, 루트 `frontend/CLAUDE.md`). 로딩·오류는 이 규칙과 무관하게 그대로 보인다.

## 매물 상세

- 티켓 상세(`ApiTicketDetailPage`)도 같은 `presentation()`·`countdown()`·`atFloor()`를 쓴다. 블록은 `features/ticket/DutchPriceBlock`이다(2026-09-23, S15P21B105-246). 예전 상세는 다음 인하 **시각**만 적어 홈 카드보다 정적이었다.
- 0초가 되면 `useListingDetail().refresh()`로 매물만 다시 읽는다. `reload()`는 로딩 화면을 거쳐 스크롤과 고른 양도 방식을 잃으므로 쓰지 않는다. 같은 경계가 그대로 오면 2초 뒤 한 번 더 묻고, 실패하면 가격을 두고 `다시 확인` 버튼을 둔다.
- 가격이 실제로 내려간 순간에만 숫자가 떨어지는 움직임(`.price-drop`, 동작 줄이기 설정 시 없음)과 `role="status"` 안내를 붙인다. countdown 자체에는 aria-live를 걸지 않는다.
- 최저가에 닿으면 `자동인하 종료 / 최저가`로 바꾼다. 예전에는 제목이 `자동인하 중`으로 남아 본문의 `최저가에 도달했어요`와 서로 모순됐다.
- 상세에서도 `floorPrice` 금액은 적지 않는다.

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
