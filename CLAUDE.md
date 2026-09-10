# GETIT

티켓 중고거래 플랫폼. SSAFY 팀 프로젝트(6주 × 6명). 일반거래 · 더치옥션 · 조건 기반 자동결제 · 검색 챗봇.

리포는 세 부분이다. **`docs/`가 설계 산출물, `backend/`가 Spring Boot 백엔드(Java 21), `frontend/`가 React 프론트엔드다.** 백엔드는 자동구매·주문·계정·매물·검색·채팅·알림을 아우르는 도메인 패키지와 테스트가 이미 갖춰져 있다 — "백엔드 코드는 아직 없다"는 더 이상 사실이 아니다. 프론트엔드는 목업과 실제 API 호출을 스위치 하나로 오가는 프로토타입이며, 스테이지 2(PWA 전환)는 아직 착수하지 않았다.

## 프로젝트 구조

```text
docs/         설계 산출물
backend/      Spring Boot 백엔드(Java 21). 지침은 backend/CLAUDE.md
frontend/     React 프론트엔드. 지침은 frontend/CLAUDE.md
getit.html    원본 시안. 프론트 화면은 이걸 기준으로 대조한다
assets/       시안·문서용 이미지
.agents/      에이전트 스킬. skills/ 아래만 추적한다
```

## 영역별 지침

에이전트는 작업하는 디렉터리의 `CLAUDE.md`를 함께 읽는다. 루트인 이 파일에는 리포 전체에 공통인 것만 둔다.

| 경로 | 다루는 것 |
|---|---|
| `backend/CLAUDE.md` | 실행 명령, 패키지 구조, 트랜잭션 규약, 테스트 실행 방법(배포 서버에서 돈다) |
| `frontend/CLAUDE.md` | 실행 명령, 화면 구조, 공유 컴포넌트, 디자인 규칙 |

AI 영역은 디렉터리가 생기는 시점에 각자의 `CLAUDE.md`를 만든다. 지금은 없다.

## 문서 구조

**`docs/README.md`가 진입점이다. 새 작업 전에 그걸 먼저 읽는다.** 문서 전체 지도와 각 문서의 규모는 거기 있고, 여기서는 다시 쓰지 않는다 — 숫자를 두 곳에 적으면 반드시 갈라진다.

어디가 무엇의 정본인지만 적는다.

| 경로 | 무엇의 정본인가 |
|---|---|
| `docs/superpowers/specs/2026-08-25-getit-design.md` | 원본 설계. 요구사항끼리 충돌하면 이 문서가 이긴다 |
| `docs/requirements/` | **규범 원본.** 규칙이 바뀌면 여기부터 고친다. API·ERD는 여기서 파생된다 |
| `docs/erd/getit-erd.md` | 컬럼 이름의 유일한 정본. 제약·인덱스·상태 전이표 |
| `docs/api/` | 메서드·경로·필드명·오류코드의 정본. 공통 규약은 `docs/api/trade-api.md` §1. `*-review-table.md`는 검토용 부속 |
| `docs/sequences/` | 트랜잭션 경계 — 무엇이 TX 안이고 무엇이 밖인가 |
| `docs/integrations/` | 외부 제공자 계약. 카드결제·환불은 토스페이먼츠, 계좌 이체·1원 인증은 SSAFY 금융망 |
| `docs/conventions/` | 브랜치·REST·Spring 규칙의 정본 |
| `docs/presentation/` | 발표 자료 |

세 축이 어긋나면 **요구사항이 이긴다.** 단 컬럼 이름은 ERD가, 메서드·경로·필드명·오류코드는 API 명세가 정본이므로, 요구사항을 근거로 컬럼명이나 경로를 바꾸지는 않는다.

## 반드시 지킬 것

문서를 수정하기 전에 아래를 확인한다. 어긴 변경은 되돌려야 한다.

**구현이 문서와 달라지면 같은 PR에서 문서를 고친다.** 요구사항을 고치면 그 `AC-` 행과, 그 ID를 인용하는 ERD·API·시퀀스도 함께 고친다(인용처는 grep으로 찾는다).

**요구사항 ID가 규범 앵커다.** 형식은 `<접두사>-<그룹>-<번호>`. 접두사는 `ACC`(계정) `PERF`(공연) `LIST`(매물) `SRCH`(검색·챗봇) `OFFER`(채팅·가격제안) `ESCROW`(주문·분쟁) `AP`(자동구매). API·ERD·시퀀스는 이 ID를 인용하고 규칙을 다른 말로 다시 쓰지 않는다 — 같은 규칙이 두 곳에 있으면 반드시 갈라진다.

**매니페스트 ID 하나당 인수조건 행 하나.** 요구사항을 추가·삭제하면 `AC-` 행도 같이 움직여야 한다. 삭제한 ID의 번호는 재사용하지 않는다.

**상태 어휘는 고정이며 확장 금지.** 새 상태가 필요해 보이면 대개 설계가 틀린 것이다. 매물 소프트 삭제를 `SUSPENDED_BY_POLICY`로 처리하려다 `deleted_at` 컬럼으로 바꾼 전례가 있다.

값 목록은 여기 적지 않는다 — 베껴 두면 갈라진다. 정본은 셋이다.

| 대상 | 정본 |
|---|---|
| `listing` `agent` `payment` `payment_method` `order` `settlement` `refund` `financial_operation` `seller_status` | `docs/requirements/automatic-purchase-requirements.md` §3 |
| `price_offer` | `docs/requirements/offer-chat-requirements.md` (`OFFER-OFFER-011`) |
| 전 엔터티의 컬럼별 허용값 | `docs/erd/getit-erd.md` §3 |

거래방식·좌석유형·분쟁 사유 같은 고정 값은 같은 문서 §3.2에 있다.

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

## 브랜치·커밋·MR

정본은 `docs/conventions/git-convention.md`다. 아래는 매번 쓰는 것만 옮겨 둔 요약이며, 어긋나면 정본이 이긴다.

```text
브랜치   feature/S15P21B105-<이슈번호>-<영문-설명>     기능은 feat/ 가 아니라 feature/
         fix/ refactor/ release/ hotfix/ 도 같은 형식
MR 제목  <타입>(<범위>): <한국어 설명> [S15P21B105-<번호>]
병합     Squash · 작성자 외 승인 1명 이상 · must: 전부 해결
```

`master`와 `develop`에는 직접 push하지 않는다. `origin`은 SSAFY GitLab이고 작업은 feature 브랜치로 올려 `develop` 반영은 MR로 한다.

**자동 CI가 없다.** 테스트를 수행한 사람이 실행한 명령과 결과를 MR 본문에 직접 적는다. 적혀 있지 않은 MR은 승인하지 않는다.

Conventional Commits. 타입은 `feat` `fix` `docs` `style` `refactor` `test` `chore` `perf` `merge` `revert` 열 개뿐이다. 설명은 한국어로 쓰고 끝에 마침표를 붙이지 않는다. 스코프는 `(frontend)` `(market)` `(trade)` `(search)`처럼 영역을 적는다. `style`은 CSS가 아니라 코드 포맷이며, 화면 변경은 `feat`나 `fix`다.

```
feat(market): 매물 카드를 티켓 형태로 — 마켓 · 검색 · MY 목록
fix(search): 검색 전에 검색 결과를 그리지 않는다
docs: add API specs for the six remaining feature areas
```

**본문에 왜 그렇게 했는지와 실측값을 남긴다.** 무엇을 바꿨는지는 diff가 이미 말한다. 요구사항을 근거로 댈 때는 문서 제목이 아니라 요구사항 ID(`AP-MATCH-008` 등)를 쓴다. Jira 이슈 키는 커밋 메시지에 쓰지 않는다 — MR 제목에만 붙인다.
