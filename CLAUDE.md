# GETIT

티켓 중고거래 플랫폼. SSAFY 팀 프로젝트(6주 × 6명). 일반거래 · 더치옥션 · 조건 기반 자동결제 · 검색 챗봇.

리포는 두 부분이다. **`docs/`가 설계 산출물이고 지금까지 작업의 대부분이며, `frontend/`는 목업 데이터로 도는 React 프로토타입이다. 백엔드 코드는 아직 없다.**

## 명령어

```bash
cd frontend
npm run dev        # Vite 개발 서버
npm run test       # vitest (jsdom + testing-library)
npm run lint       # oxlint
npm run build      # tsc -b && vite build
```

## 문서 구조

`docs/README.md`가 진입점이다. 새 작업 전에 그걸 먼저 읽는다.

| 경로 | 역할 |
|---|---|
| `docs/superpowers/specs/2026-08-25-getit-design.md` | **원본 설계**. 모든 산출물이 여기서 파생됐다. 충돌 시 이 문서가 권위 |
| `docs/requirements/*.md` | 요구사항 7개 문서. **규범 원본** — API·ERD는 여기서 파생 |
| `docs/erd/getit-erd.md` | 플랫폼 전체 스키마 정본 (28개 엔터티) |
| `docs/api/*.md` | API 명세 7개 문서 (엔드포인트 74개) |
| `docs/sequences/` | 시퀀스 다이어그램 (자동구매 15개만 존재) |
| `docs/integrations/` | SSAFY 금융망 API 계약과 원문 발췌 |
| `docs/conventions/` | 개발 컨벤션 3종 — Git 브랜치·커밋·PR, REST API 공통 규칙, Spring 구현 규칙 |

## 반드시 지킬 것

문서를 수정하기 전에 아래를 확인한다. 어긴 변경은 되돌려야 한다.

**구현이 문서와 달라지면 같은 PR에서 문서를 고친다.** 요구사항을 고치면 그 `AC-` 행과, 그 ID를 인용하는 ERD·API·시퀀스도 함께 고친다(인용처는 grep으로 찾는다).

**요구사항 ID가 규범 앵커다.** 형식은 `<접두사>-<그룹>-<번호>`. 접두사는 `ACC`(계정) `PERF`(공연) `LIST`(매물) `SRCH`(검색·챗봇) `OFFER`(채팅·가격제안) `ESCROW`(주문·분쟁) `AP`(자동구매). API·ERD·시퀀스는 이 ID를 인용하고 규칙을 다른 말로 다시 쓰지 않는다 — 같은 규칙이 두 곳에 있으면 반드시 갈라진다.

**매니페스트 ID 하나당 인수조건 행 하나.** 요구사항을 추가·삭제하면 `AC-` 행도 같이 움직여야 한다. 삭제한 ID의 번호는 재사용하지 않는다.

**상태 어휘는 고정이며 확장 금지.**

```text
listing        = AVAILABLE, RESERVED, PAYMENT_PENDING, SUSPENDED_BY_POLICY, SOLD
order          = PAID, TICKET_SENT, CONFIRMED, REFUND_PENDING, CANCELLED, DISPUTED, REFUNDED
payment        = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED, CANCELLED
settlement/refund = REQUESTED, UNKNOWN, SUCCEEDED, FAILED, REVIEW_REQUIRED
agent          = ACTIVE, PAYMENT_PENDING, DONE, PAYMENT_FAILED, PAYMENT_METHOD_INVALID, CANCELLED, EXPIRED
payment_method = ACTIVE, REVOKED
seller_status  = ACTIVE, TEMPORARILY_SUSPENDED, PERMANENTLY_SUSPENDED
price_offer    = PENDING, ACCEPTED, PAID, REJECTED, WITHDRAWN, EXPIRED
```

새 상태가 필요해 보이면 대개 설계가 틀린 것이다. 매물 소프트 삭제를 `SUSPENDED_BY_POLICY`로 처리하려다 `deleted_at` 컬럼으로 바꾼 전례가 있다.

**HTTP 오류 규약** — `docs/requirements/escrow-order-requirements.md` §1.2가 정본. 스키마에 없는 필드 **400**, 값 부적합 **422**, 타인 소유 리소스 **403**(존재 은닉 안 함), 없는 기능 **404**, 상태·버전·멱등 충돌 **409**.

**카드결제는 토스페이먼츠, 계좌·정산은 SSAFY 금융망이다(2026-09-01부터).** 자동구매 승인·수동구매·가격제안 결제·환불은 전부 토스페이먼츠를 쓴다. 판매자 정산 이체와 1원 계좌 인증만 SSAFY 금융망에 남는다.

**환불은 카드 결제 취소다.** 원 결제의 `paymentKey`만 있으면 되고 카드 원문은 필요 없다. 예전엔 SSAFY 카드 취소 API의 3중 제약 때문에 계좌 이체로 재설계했었는데, 그 제약이 토스페이먼츠엔 없어서 다시 카드 취소로 되돌린 것이다. 그러니 문서 어디든 환불이 "계좌 이체"나 "구매자 인증 계좌"로 등장하면 그건 결함이다. 판매자에게 나가는 정산은 이 규칙과 무관하며 여전히 계좌 이체다. 근거: `docs/integrations/toss-payments-contract.md`.

**외부 호출 전에 마커를 커밋한다 — 단, 어떤 마커인지는 제공자마다 다르다.** 토스페이먼츠(카드결제·환불) 쪽은 간단하다. `Idempotency-Key`가 진짜 멱등성을 보장하므로, 재시도마다 같은 `provider_idempotency_key`만 재사용하면 끝난다. SSAFY 금융망(정산 이체·1원 인증) 쪽은 이 보장이 없다. 그래서 여전히 `financial_operation` 마커(`PREPARED→STARTED`)를 커밋하고 조회 기반으로 복구해야 한다. `financial_operation` 테이블 자체도 이제 SSAFY 대상(`SETTLEMENT`·`LINKED_ACCOUNT`)에만 쓰인다.

## 문서 검증

문서를 고친 뒤 돌린다. 전부 통과해야 한다.

```bash
# 매니페스트 ID == 인수조건 행
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done

# 엔드포인트 경로 중복
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d


# 금지어
grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/
```

표 셀 안의 `|`는 `\|`로 이스케이프한다 — 안 하면 GFM이 열을 쪼개 뒷열이 사라진다.

## 프론트엔드

Vite + React + react-router + Tailwind v4. 상태는 `src/data/store.tsx`, 목업은 `src/data/mockData.ts`.

```
src/AppShell/   헤더·하단 네비 등 앱 크롬
src/features/   도메인별 컴포넌트 (agents, market, ticket, trade)
src/pages/      라우트 단위 페이지
```

테스트는 소스 옆에 `*.test.tsx`로 둔다. 페이지를 추가하면 테스트도 같이 만든다 — 기존 페이지 전부 테스트가 있다.

아직 백엔드가 없어 API를 호출하지 않는다. 붙일 때는 `docs/api/`의 계약을 따른다.

## 커밋

Conventional Commits. 설명은 한국어·영어 둘 다 쓰고 있다. 스코프는 `(frontend)` `(market)` `(mobile)`처럼 영역을 적는다.

```
feat(market): 모바일 홈 밀도 복원 (가로형 카드 · 마감임박 · 세그먼트 컨트롤)
docs: add API specs for the six remaining feature areas
fix(frontend): 모바일 키보드 포커스가 하단 네비게이션에 가려지는 문제 수정
```

원격 저장소가 없어 로컬 커밋만 쌓인다. 현재 브랜치는 `feat/react-frontend-prototype`.
