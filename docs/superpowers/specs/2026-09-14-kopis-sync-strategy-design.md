# 공연 카탈로그 적재 전략 재설계

> 작성일: 2026-09-14
> 대상: `backend/src/main/java/com/getit/performance/sync/`, `docs/requirements/performance-catalog-requirements.md`
> 규범 원본: `docs/requirements/performance-catalog-requirements.md` (`PERF-BATCH-*`)
> 선행 실측: 2026-09-14, KOPIS `pblprfr` 직접 호출 (§2)

## 1. 문제

**미래에 시작하는 공연이 카탈로그에 없어서 판매자가 매물을 등록하지 못한다.**

`PERF-SESSION-005`는 매물 등록 시 제출된 회차가 적재된 공연기간 안에 들어야 통과시킨다. 그런데 적재 배치는 실행일부터 `lookahead-days`(현재 6)만큼만 KOPIS에 요청한다.

```java
// PerformanceSyncService.loadPages
LocalDate endsOn = runDate.plusDays(properties.getLookaheadDays());
```

KOPIS `pblprfr`은 `stdate`~`eddate`에 **걸치는** 공연을 돌려주므로, 이미 진행 중인 장기 공연은 잡힌다. 잡히지 않는 것은 **아직 시작하지 않은 공연**이다. 11월에 시작하는 공연은 10월 말까지 `performance` 행이 없고, 행이 없으면 회차 검증이 거절하므로 등록 경로 자체가 막힌다.

티켓 리세일에서 거래가 가장 활발한 구간이 예매 오픈 직후, 공연 1~3개월 전이다. 현재 구조는 그 구간을 보지 못한다.

두 번째 문제는 지연이다. cron이 `0 0 4 * * MON`이라 KOPIS에 새로 올라온 공연이 **최대 7일 뒤에야** 보인다. 공연이 열흘 뒤인 티켓이면 그 지연이 거래 기회의 대부분을 없앤다.

## 2. 실측 — 설계의 근거

2026-09-14에 KOPIS `pblprfr`을 직접 호출해 확인했다. 이 값들이 아래 설계의 전제다.

| 확인한 것 | 결과 |
|---|---|
| 조회 날짜 범위 상한 | **없다.** `stdate=오늘`에 `eddate`를 6일·1개월·3개월·1년·2년으로 바꿔도 전부 정상 응답 |
| 오늘 이후 공연 총량 | **2,650건** (`cpage=26`이 100건, `cpage=27`이 50건, `cpage=28`이 0건) |
| `eddate`를 5년 후로 확대 | **2,650건으로 동일.** KOPIS가 보유한 미래 공연 전체가 이 수다 |
| 페이지 크기 상한 | `rows` 최대 100 |
| 공연 한 건당 호출 | 상세 1 + 공연시설 1(공연시설별 캐시) |

현재 6일 창이 잡던 765건(`application.yml`의 2026-09-02~09-08 실측)은 이 2,650건의 **29%**다. 나머지 71%가 보이지 않는 상태였다.

**전량 적재 비용**은 목록 27 + 상세 2,650 + 공연시설 최악 2,650 = 약 5,330호출이다. `min-request-interval`이 `PT0.125S`(8req/s)이므로 벽시계로 약 11분이며, 공연시설은 캐시 적중분만큼 줄어든다.

이 실측으로 설계에서 두 가지가 사라진다. **날짜 범위를 조각내 순회할 필요가 없고**(상한이 없다), **적절한 창 크기를 고를 필요가 없다**(창을 넓혀도 2,650건이 상한이다).

## 3. 설계

### 3.1 한 실행에 두 패스

매일 04:00에 한 번 실행하고, 한 실행이 두 패스로 나뉜다.

```
패스 A 발견   목록 27호출로 미래 공연 id를 전량 순회
              performance에 없는 kopis_id만 상세 + 공연시설을 읽는다
패스 B 갱신   남은 예산으로, 근시일 공연 중 오래 읽지 않은 것부터 상한만큼 다시 읽는다
```

**예산은 A가 먼저 쓴다.** A가 예산을 소진하면 B는 그 실행에서 생략한다. 카탈로그에 없는 공연은 판매 자체가 불가능하지만, 오래된 공연 정보는 대체로 아직 유효하기 때문이다.

### 3.2 초기 전량 적재를 따로 만들지 않는다

첫 실행에서 패스 A는 2,650건을 전부 새 id로 보고 상세를 읽다가 예산 2,000에서 멈춘다. 그러나 공연 한 건이 각자의 트랜잭션으로 커밋되므로(`PERF-BATCH-005`), 이미 읽은 것은 행으로 남는다. 다음 실행의 패스 A가 "있으면 건너뛴다"로 자연히 이어받는다. **3회 실행이면 완주한다.**

별도의 백필 명령이나 일회성 플래그를 만들지 않는다. 정상 경로가 곧 백필이다.

여기서 기존 구현 하나가 불필요해진다. `PerformanceSyncRunStore.resumeBoundary()`는 직전 실행이 예산을 소진했을 때만 값을 돌려주는 실행 이력 스캔이고, `loadPages`가 그 경계로 `wasSyncedSince`를 물어 건너뛴다. 패스 A가 존재 여부로 건너뛰게 되면 **이 경로는 할 일이 없다.** `PERF-BATCH-003`(예산 소진 시 다음 실행에서 이어받기)은 그대로 충족되면서 구현이 단순해지므로, `resumeBoundary`와 `wasSyncedSince`를 제거한다.

### 3.3 갱신 정책

패스 A만 있으면 한 번 받은 공연을 다시 읽지 않는다. 그러면 KOPIS에서 공연기간이 바뀌어도 반영되지 않고, `PERF-SESSION-005`가 **정상 회차를 거절하거나 없어진 회차를 받아들인다.** `PERF-BATCH-004`(멱등 재적재 갱신)가 존재하는 이유가 이것이다.

패스 B의 대상 조건:

| 조건 | 값 | 이유 |
|---|---|---|
| `ends_on >= 오늘` | — | 끝난 공연은 갱신할 이유가 없다 |
| `starts_on <= 오늘 + refresh-horizon-days` | 30일 | 먼 미래 공연의 변경은 판매자가 실제로 등록할 무렵에 맞아 있으면 충분하다 |
| 정렬 | `last_synced_at` 오래된 순 | 오래 읽지 않은 것일수록 틀렸을 확률이 높다 |
| 건수 상한 | `refresh-limit` 200 | 야간 비용을 예측 가능하게 묶는다 |

30일 밖의 공연은 방치되지 않는다. 시간이 지나 30일 안으로 들어오는 순간 갱신 대상이 된다.

상한 200건은 최악 400호출이며, 패스 A가 정상 상태에서 거의 쓰지 않으므로 예산 2,000 안에 넉넉히 들어간다.

### 3.4 설정 변경

| 항목 | 현재 | 변경 | 비고 |
|---|---|---|---|
| `lookahead-days` | `6` | `3650` | 실측상 2년과 5년이 같은 2,650건이므로 "미래 전부"를 큰 값으로 표현하면 충분하다. 단 `KopisProperties.validate()`가 31일 상한을 걸고 있어 그 검증을 함께 풀어야 한다(§3.5) |
| `cron` | `0 0 4 * * MON` | `0 0 4 * * *` | 발견 지연 7일 → 1일 |
| `daily-call-budget` | `2000` | 유지 | 초기 3회 실행으로 백필한다. 한 번에 끝내려면 최초 1회만 `KOPIS_DAILY_CALL_BUDGET=6000`을 주입하고 되돌린다 |
| `refresh-limit` | — | `200` | 신설 |
| `refresh-horizon-days` | — | `30` | 신설 |

`lookahead-days`를 제거하지 않고 큰 값으로 두는 것이 요점이다. "무한 창"이라는 특수 개념도, 범위 조각 순회도 도입하지 않는다.

### 3.5 코드 변경 지점

| 파일 | 변경 |
|---|---|
| `PerformanceRepository` | `existsByKopisId` 추가, 패스 B 대상 조회 쿼리 추가 |
| `PerformanceSyncService.loadPages` | id마다 존재 검사 후 상세 호출 생략 |
| `PerformanceSyncService` | 패스 B 추가, `resumeBoundary` 사용 제거 |
| `PerformanceSyncRunStore` | `resumeBoundary()` 제거 |
| `PerformanceUpsertService` | `wasSyncedSince` 제거 |
| `KopisProperties` | `refreshLimit`·`refreshHorizonDays` 필드 추가. `validate()`의 `lookaheadDays > 30` 상한 제거(31일 상한이 미래 전체 적재를 막는다)와 새 두 값의 검증 |
| `PerformanceSyncScheduler` | 애노테이션의 기본 cron `0 0 4 * * MON` → `0 0 4 * * *`, 메서드명 `synchronizeWeekly` → `synchronizeNightly`. 설정으로 주입되더라도 기본값과 이름에 주간이 남아 있으면 갈라진다 |

**ERD는 바꾸지 않는다.** 기존 카운터로 충분하다 — `created`는 새로 발견해 적재한 수, `updated`는 패스 B가 갱신한 수, `attempted`는 상세를 실제로 호출한 수다. 이미 있어서 건너뛴 공연은 호출이 없었으므로 `attempted`에 넣지 않는다.

## 4. 요구사항 변경

### 4.1 문안 수정

| ID | 현재 | 변경 후 |
|---|---|---|
| `PERF-BATCH-001` | A **weekly** scheduled batch is the only path that reads KOPIS, and no user request calls KOPIS synchronously. | A **nightly** scheduled batch is the only path that reads KOPIS, and no user request calls KOPIS synchronously. |
| `PERF-BATCH-007` | Skipped items are retried only by the next **weekly** run; no **mid-week** automatic retry loop exists. | Skipped items are retried only by the next **nightly** run; no **intra-run** automatic retry loop exists. |

`AC-PERF-BATCH-001`의 "KOPIS 호출은 주간 배치 실행에서만 발생"과 `AC-PERF-BATCH-007`의 "주중 재시도"도 같은 어휘로 고친다. §4–§7 본문의 한국어 설명 중 "주간"이 박힌 곳도 함께 고친다.

### 4.2 신규 ID

| ID | Normative rule |
|---|---|
| `PERF-BATCH-010` | A performance already present in the catalog is not re-fetched by the discovery pass; only identifiers absent from `performance` consume detail calls. |
| `PERF-BATCH-011` | A separate refresh pass re-reads at most a configured number of catalog rows per run, restricted to performances that have not ended and start within a configured horizon, oldest `last_synced_at` first. |

인수 조건은 매니페스트 ID 하나당 정확히 한 행을 §8에 넣는다.

| ID | Given | When | Then |
|---|---|---|---|
| `AC-PERF-BATCH-010` | 카탈로그에 이미 적재된 공연 2건과 KOPIS 목록에만 있는 신규 공연 1건 | 야간 배치 실행 | 상세 호출은 신규 1건에만 발생하고 기존 2건에 대한 상세·공연시설 호출 0회, `performance` 행 3건, 기존 2건의 저장값 불변 |
| `AC-PERF-BATCH-011` | 종료되지 않았고 `refresh-horizon-days` 안에서 시작하는 공연이 상한보다 많은 상태 | 야간 배치 실행 | 갱신 대상 상세 호출이 `refresh-limit`을 넘지 않고, 호출 대상은 `last_synced_at`이 오래된 것부터이며, 종료된 공연과 지평 밖 공연에 대한 호출 0회 |

### 4.3 인용처

`PERF-BATCH-001`·`PERF-BATCH-007`을 인용하는 문서를 grep으로 찾아 함께 고친다. 최소한 `docs/api/performance-catalog-api.md`의 부수효과 문단이 대상이다.

수정 후 루트 `CLAUDE.md`의 문서 검증(매니페스트 ID 대 인수조건 행, 엔드포인트 중복, 금지어)을 전부 통과시킨다.

### 4.4 KOPIS 계약 문서 신설

루트 `CLAUDE.md`는 외부 제공자 계약의 정본이 `docs/integrations/`라고 정하지만 **KOPIS만 그 문서가 없다.** 토스페이먼츠·솔라피·OCTOMO·웹 푸시·SSAFY 금융망은 모두 있다.

`docs/integrations/kopis-contract.md`를 만들어 §2의 실측과 호출 구조(목록 1 + 상세 1 + 공연시설 1), 인증키 주입 방식, `rows` 상한, 그리고 확인되지 않은 항목(제공자 측 일일 쿼터)을 남긴다.

## 5. 테스트

기존 배치 테스트가 주간 주기를 전제하는지 먼저 확인하고, 다음 넷을 추가한다.

| 대상 | 확인 |
|---|---|
| 발견 패스의 생략 | 이미 있는 kopis_id에 대해 상세·공연시설 호출이 0회 |
| 갱신 상한 | 대상이 상한보다 많아도 호출이 `refresh-limit`을 넘지 않고 순서가 `last_synced_at` 오래된 순 |
| 예산 우선순위 | 패스 A가 예산을 소진하면 패스 B의 호출이 0회 |
| 이어받기 | 부분 실행 후 다음 실행이 남은 것만 읽고 이미 읽은 것을 다시 읽지 않음 |

자동 CI가 없으므로 배포 서버에서 `./gradlew test`를 실행하고 명령과 결과를 MR 본문에 적는다.

## 6. 위험과 열린 항목

**백필 3회 실행 동안 카탈로그가 부분 상태다.** 문제는 없다 — 적재된 공연만 보이고, 아직 적재되지 않은 공연은 변경 전과 같은 상태다.

**KOPIS 측 일일 쿼터를 모른다.** `daily-call-budget` 2,000은 우리가 스스로 건 제한이고, 제공자가 인증키당 하루 몇 회를 허용하는지는 확인되지 않았다. 계약 문서를 쓸 때 확인한다. 매일 실행이므로 초과하더라도 다음 날 회복되는 구조다.

**개발·운영이 같은 인증키를 쓰면 서로 예산을 깎는다.** `deploy/.env.dev.example`이 개발에서 배치를 끈 이유가 이것이며, 주석에 그렇게 적혀 있다. 야간 실행으로 바뀌면 더 빡빡해지므로, 개발을 계속 끌지 인증키를 하나 더 발급할지 정해야 한다. **이 설계는 개발을 끈 채로 두는 것을 전제한다.**

## 7. 범위 밖

이 설계는 적재 전략만 다룬다. 다음 둘은 별도 스펙과 별도 MR로 간다.

1. **매물 있는 공연 집계 API** — `AVAILABLE` 매물이 1건 이상인 공연만 매물 수·최저가와 함께 돌려주는 엔드포인트
2. **홈을 공연 우선 구조로** — 공연 목록을 먼저 보여주고 공연을 선택하면 그 공연의 매물을 보여주는 화면 구조. 현재 `PerformanceDetailPage`가 `/search?q=공연명 날짜` 키워드 검색으로 우회하는 부분을 대체한다

적재를 먼저 고치는 이유는, 카탈로그에 팔 수 있는 공연이 이번 주치뿐이면 공연 우선 구조가 보여줄 것이 없기 때문이다.
