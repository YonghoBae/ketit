# React 내부 화면 모바일 앱 레이아웃 이관 계획

**문제:** 모바일 앱 레이아웃 복원이 마켓 홈에만 적용됐다. 티켓 상세·예약구매 목록/폼·거래 화면은 원본 모바일 디자인과 대조된 적이 없고, 실측 결과 상세 화면은 원본 블록 9개 중 4개만 남은 사실상 다른 디자인이다.

**원본:** `<scratchpad>/getit-before.html` = `getit.html` @ `bbe9b00`. 현재 `getit.html`은 모바일 레이아웃이 없으므로 참조본이 아니다.

**불변식:** 데스크톱(≥768px) 렌더링을 바꾸지 않는다. 티켓 카드는 1280px에서 555.5px × `276px` 4열이다. 모든 변경은 `md:` 미만에 한정하거나 양쪽 모두에 타당해야 한다.

## 원본 좌표 (getit-before.html)

| 대상 | 줄 |
| --- | --- |
| `.header` / `.header-title` / `.header-actions` CSS | 351–380 |
| `.nav` CSS | 406–462 |
| `.backbar` CSS | 921–940 |
| `detail` 화면 | 3849–3943 |
| `agent-home` 화면 | 4099–4164 |
| `agent-form-create` 화면 | 4334–4442 |
| `agent-review` 화면 (조건 검토 단계) | 4443–4507 |
| `agent-active` 화면 (진행 상태) | 4508–4553 |
| `trade` 화면 | 4600–4652 |
| `escrow` 화면 | 5078–5145 |

## 화면별 크롬 규칙 (원본에서 실측)

| 화면 | 상단 | 하단 탭 |
| --- | --- | --- |
| 마켓 홈 `/`, `/search` | 글로벌 헤더 (GETIT + 판매·검색·알림) | **있음** |
| 예약구매 목록 `/agents` | 글로벌 헤더 | **있음** |
| 거래 `/trade/:id` | 백바 | **있음** |
| 티켓 상세 `/tickets/:id` | **백바** | **없음** |
| 예약구매 생성 `/agents/new` | **백바** | **없음** |

백바 = 뒤로 화살표 + 가운데 화면 제목 + 우측 액션 아이콘. 하단 탭이 없는 화면은 하단 고정 액션바가 그 자리를 쓴다.

## 제외 화면으로 가는 진입점

원본에는 있으나 이번 이관에서 제외한 화면으로 연결되는 컨트롤은 **만들되 스텁 라우트로 연결**한다 (`/chat`, `/my`, `/sell`, `/notifications`). 없애면 원본과 달라지고, 가짜로 만들면 없는 기능을 있는 것처럼 보이게 한다. 해당: 1:1 채팅·가격제안, 분쟁 접수, 판매자 관리, 대화로 조건 설정, 관심 티켓.

---

## Phase 1 — 데이터와 크롬 (선행, 단독 실행)

**Files:** `frontend/src/data/mockData.ts`, `frontend/src/AppShell/BackBar.tsx`(신규), `frontend/src/AppShell/AppShell.tsx`, `frontend/src/AppShell/MobileBottomNav.tsx`, `frontend/src/AppShell/icons.tsx`, 관련 테스트

1. **mockData 확장** — 이후 Phase가 의존하는 fixture를 모두 여기서 만든다.
   - `Session` 타입과 티켓별 회차 목록: 날짜, 요일, 시각, 최저가(또는 `매물 없음`). 원본 `detail` 회차 선택 블록의 값을 그대로 옮긴다.
   - `Seller` 타입과 티켓별 판매자: 이름, 신뢰점수, 거래수, 인증 여부. 원본 판매자 카드에서.
   - `Ticket`에 `deliveryOptions: string[]`(공식양도/직접수령 등) 추가. 기존 `delivery` 문자열은 유지.
   - 거래 양도 타임라인 이벤트 fixture: 원본 `trade` 화면의 단계 목록(제목·설명·시각·상태).
   - 예약구매 폼 선택지 목록: 희망 회차, 좌석 형태, 좌석 등급, 신뢰점수 하한, 만료 조건. 원본 `agent-form-create`의 칩 텍스트를 그대로.
   - **기존 export의 시그니처를 바꾸지 않는다.** 추가만 한다.
2. **`BackBar`** — `title`, 선택적 `action`(아이콘 + `aria-label` + `to`) props. 뒤로가기는 `useNavigate(-1)`. 높이·간격은 원본 `.backbar` CSS(921–940)를 따른다. 뒤로 버튼과 액션 버튼은 44×44 이상, 각각 접근 가능한 이름을 갖는다. `md:hidden`.
3. **`AppShell`** — 라우트별로 위 표대로 상단(글로벌 헤더 vs 백바)과 하단 탭 유무를 전환한다. 라우트→크롬 매핑은 한 곳에 데이터로 두고 분기를 흩뿌리지 않는다. 하단 탭이 없는 화면에서는 `main`의 하단 여백을 그에 맞게 줄인다(96px는 탭이 있을 때의 값이다).
4. **`MobileBottomNav`** — 활성 탭 판정을 라우트 접두사 기준으로 고친다. `/tickets/*`와 `/trade/*`는 홈, `/agents/*`는 예약구매가 활성이다.
5. 데스크톱은 `DesktopHeader`를 그대로 쓴다. 백바는 모바일 전용이다.

**테스트** — 각 라우트가 올바른 상단/하단 조합을 렌더링한다; 백바의 뒤로 버튼과 액션이 접근 가능한 이름을 갖는다; `/tickets/jekyll`에서 예약구매가 아닌 홈 탭이 활성이다.

---

## Phase 2 — 화면별 이관 (Phase 1 완료 후 병렬)

### 2A. 티켓 상세 `/tickets/:ticketId`

**Files:** `frontend/src/pages/TicketDetailPage.tsx`, `frontend/src/features/ticket/RoundPicker.tsx`(신규), `frontend/src/features/ticket/SellerCard.tsx`(신규), `frontend/src/features/ticket/DetailActionBar.tsx`(신규), `frontend/src/features/ticket/PriceBreakdown.tsx`, 테스트

원본 3849–3943을 읽고 모바일에서 아래 블록을 순서대로 복원한다. 현재 4개만 있고 9개여야 한다.

1. **포스터 히어로** — 배경 블러 + 전경 포스터. 원본은 같은 이미지를 배경으로 깔고 위에 포스터를 얹는다. `width`/`height`와 aspect 클래스 유지(CLS).
2. **회차 선택(`RoundPicker`)** — 가로 스크롤되는 회차 버튼들. 각 버튼: 날짜·요일, 시각, 최저가 또는 `매물 없음`. 선택 상태는 로컬 state이며 `매물 없음` 회차는 선택 불가. 선택은 표시만 바꾸고 가격 계산에 영향을 주지 않는다(프로토타입).
3. 공연 정보(공연장·러닝타임·관람등급)
4. 좌석/캐스팅 정보 — 기존 블록 유지
5. **양도 방식 선택** — `ticket.deliveryOptions`에서. 선택 상태는 로컬.
6. **안전 안내 / 정가 상한 고지** — 원본 문구 그대로.
7. `PriceBreakdown` — 기존 유지
8. **판매자 카드(`SellerCard`)** — 이름·신뢰점수·거래수. 판매자 프로필은 제외 화면이므로 `/my` 스텁으로 연결.
9. **하단 고정 액션바(`DetailActionBar`)** — 모바일 전용, `md:hidden`. 관심(→`/my` 스텁), 1:1 채팅·가격제안(→`/chat` 스텁), 그리고 기본 CTA `{금액} 안전결제`(기존 `createOrder` → `/trade/:id`). CTA 동작과 문구의 금액은 현재 동작을 유지한다.

**데스크톱**: 액션바는 `md:hidden`이고 기존 인라인 CTA가 `md` 이상에서 계속 보인다. 2열 Grid와 카드 치수는 그대로.

### 2B. 예약구매 목록·생성

**Files:** `frontend/src/pages/AgentListPage.tsx`, `frontend/src/features/agents/AgentCard.tsx`, `frontend/src/pages/AgentCreatePage.tsx`, `frontend/src/features/agents/AgentForm.tsx`, `frontend/src/data/mockData.ts`(폼 제출 경로만), 테스트

1. **목록 진입 CTA 2개** — 원본 4099–4164의 `대화로 조건 설정`과 `조건 직접 입력`. 전자는 `agent-chat` 제외 화면이므로 `/chat` 스텁으로 연결한다.
2. **`AgentCard` 액션 복원** — `조건 수정`, `진행 상태 보기`. 두 화면 모두 이번 범위 밖이므로 `/agents/new`와 `/my` 스텁으로 각각 연결하되, 버튼 자체는 원본 위치에 둔다.
3. **`AgentForm` 필드 복원** — 원본 4334–4442에 있으나 현재 빠진 것 전부:
   - 희망 회차 (복수 선택 칩)
   - 좌석 형태 (지정석/스탠딩)
   - 좌석 등급 — 기존 select를 원본의 **칩 그리드**로 교체
   - 연석 보증 체크박스 (지정석·2매 이상에서만 활성)
   - 최소 판매자 신뢰점수 (칩)
   - 예약구매 만료 조건 (칩)
   - 구매 수량 — 기존 select를 칩 그리드로 교체
   - 기존 공연명 입력, 최대 희망 단가, 결제 방식 라디오는 유지
4. **검토 단계** — 원본은 `구매 조건 검토하기` → `agent-review` → 확정이다. 폼 제출 시 같은 페이지 안에서 입력한 조건 요약을 보여주고, 거기서 확정해야 `addAgent`가 호출되도록 한다. 별도 라우트를 만들지 않는다.
5. **검증은 트러스트 경계다.** 기존 두 검증(빈 공연명, 0 이하 상한가)의 메시지와 동작을 그대로 유지하고, 검토 단계에서 확정하기 전까지는 `addAgent`를 호출하지 않는다.

**칩 그리드 공통**: 실제 `<button>` 또는 `<input type="checkbox|radio">`, 44px 이상, 활성 상태를 색 외의 채널로도 구분.

### 2C. 거래·에스크로 `/trade/:orderId`

**Files:** `frontend/src/pages/TradePage.tsx`, `frontend/src/features/trade/TransferTimeline.tsx`(신규), `frontend/src/features/trade/EscrowTimeline.tsx`, 테스트

원본은 `trade`(4600–4652)와 `escrow`(5078–5145) 두 화면이고 React는 하나로 합쳤다. 합침 자체는 유지하되 양쪽 내용을 모두 담는다.

1. **에스크로 보관 금액 히어로** — 원본 `escrow` 상단의 큰 금액 표시와 `구매대금을 안전하게 보관 중이에요`.
2. **양도 진행 타임라인(`TransferTimeline`)** — 원본 `trade`의 단계 목록(안전결제 완료 → 양도 요청 전달 → 양도 대기 → 양도 확인·구매확정). 기존 `EscrowTimeline`(주문 상태 4단계)과 **별개 블록**이며 둘 다 렌더링한다.
3. 기존 금액 요약과 구매확정 CTA 유지. 금액 계산과 `CONFIRMED` 전이 규칙은 절대 바꾸지 않는다.
4. **분쟁 접수 진입** — 원본에 있고 `dispute`는 제외 화면이므로 `/my` 스텁으로 연결. 구매확정 후에는 숨긴다.

---

## 공통 제약

- `frontend/`만 수정. 저장소 루트 `getit.html`·`assets/`·`docs/` 금지.
- **`git add -A` 금지.** 이 트리의 `.claude/`와 `docs/api/*`는 다른 세션 것이다. 변경한 `frontend/` 파일만 스테이징한다.
- 토큰은 `frontend/src/index.css`의 `@theme`만. 새 토큰 금지, raw hex 금지(기존 `accent-[#0ea668]` 예외).
- **모든 텍스트/배경 대비 4.5:1 이상.** `text-muted`·`text-muted2`는 이 기준 때문에 코드베이스에서 제거됐다 — 되살리지 않는다. 보조 문구는 `text-ink-secondary`.
- 원본 색이 대비 기준에 미달하면 **기준이 이긴다.** 포팅 충실도보다 접근성이 우선이며, 그렇게 벗어난 지점은 보고서에 적는다.
- 390px 가로 스크롤 0.
- 이미지는 명시적 `width`/`height` + aspect 클래스(CLS).
- 새 의존성 금지, UI 라이브러리 금지.
- 주문 상태 전이는 `createOrder`→`PAID`, `confirmOrder`→`CONFIRMED`(`PAID`|`TICKET_SENT`에서만) 둘뿐이다. 새 전이·상태·버튼을 만들지 않는다.
- 카운트다운·타이머·`Date` 사용 금지. 시간 표시는 fixture 문자열이다.
- 전체 스위트 통과 + `npm run build` + `npm run lint`.
