# 공연 카탈로그 적재 전략 재설계 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** KOPIS 적재를 "실행일부터 6일치 주간"에서 "미래 전체 야간"으로 바꾸고, 이미 적재된 공연은 다시 읽지 않되 근시일 공연만 상한 안에서 갱신한다.

**Architecture:** 한 실행이 두 패스로 나뉜다. 발견 패스는 목록으로 미래 공연 id를 전량 순회하며 `performance`에 없는 것만 상세를 읽고, 갱신 패스는 남은 예산으로 근시일 공연을 오래된 순으로 상한만큼 다시 읽는다. 초기 전량 적재는 별도 장치 없이 예산 소진 후 다음 실행이 존재 검사로 이어받아 완주한다.

**Tech Stack:** Java 21, Spring Boot 4.1, Spring Data JPA, JUnit 5, AssertJ, Mockito, Testcontainers(MySQL)

**Spec:** `docs/superpowers/specs/2026-09-14-kopis-sync-strategy-design.md`

**Jira:** S15P21B105-125

## Global Constraints

- 브랜치는 `feature/S15P21B105-125-kopis-sync-strategy`다. `master`·`develop`에 직접 push하지 않는다.
- 커밋 타입은 `feat` `fix` `docs` `style` `refactor` `test` `chore` `perf` `merge` `revert` 열 개뿐이다. 설명은 한국어로 쓰고 끝에 마침표를 붙이지 않는다. Jira 키를 커밋 메시지에 쓰지 않는다.
- 커밋 본문에는 무엇이 아니라 **왜**와 실측값을 남긴다. 근거는 문서 제목이 아니라 요구사항 ID로 댄다.
- 요구사항 매니페스트 ID 하나당 §8 인수조건 행이 정확히 하나다. 삭제한 ID 번호는 재사용하지 않는다.
- 상태 어휘는 고정이며 확장하지 않는다.
- 표 셀 안의 `|`는 `\|`로 이스케이프한다.
- 문서를 고친 뒤 루트 `CLAUDE.md`의 문서 검증 세 개(매니페스트 대 인수조건, 엔드포인트 중복, 금지어)를 전부 통과시킨다.
- 금지어 검사는 `docs/superpowers/plans/`를 제외하고 돌린다. 계획 문서가 검사 명령 자체를 인용하므로 자기 자신에 걸린다 — `docs/superpowers/plans/2026-09-11-saved-card-checkout.md:197`이 같은 방식으로 처리한 선례다. 제외하지 않으면 `develop`에서도 이미 실패한다.
- 테스트는 로컬에서 `cd backend && ./gradlew test`로 돈다. Testcontainers가 MySQL을 띄우므로 **Docker Desktop이 켜져 있어야 한다**(2026-09-14 계획 작성 시점에 내려가 있었다. `docker ps`로 먼저 확인한다). 전체 스위트는 약 5분이다.
- 테스트 헬퍼 시그니처는 `detail(String id, String title, String priceGuidance)`다(`PerformanceSyncIntegrationTest:176`). `SyncRunSummary`의 접근자는 record 접근자로 `attemptedCount()` `createdCount()` `updatedCount()` `skippedCount()` `budgetExhausted()` `failures()`다.
- 자동 CI가 없다. MR 본문에 실행한 명령과 결과를 직접 적는다.

## 실측 상수 (스펙 §2, 2026-09-14 측정)

계획 전체가 이 값 위에 서 있다. 인용할 때 이 값을 쓴다.

- KOPIS `pblprfr`의 조회 날짜 범위 상한은 없다
- 오늘 이후 공연 총량 2,650건. `eddate`를 5년으로 늘려도 동일
- 현재 6일 창이 잡던 765건은 그중 29%
- 전량 적재 비용 약 5,330호출(목록 27 + 상세 2,650 + 공연시설 최악 2,650), 8req/s에서 약 11분

## 파일 구조

| 파일 | 책임 | 이 계획에서 |
|---|---|---|
| `docs/requirements/performance-catalog-requirements.md` | `PERF-*` 규범 원본 | 문안 2건 수정, ID 2건 신설 |
| `docs/integrations/kopis-contract.md` | KOPIS 제공자 계약 | 신설 |
| `KopisProperties` | 적재 설정과 그 검증 | 상한 제거, 필드 2개 추가 |
| `PerformanceRepository` | `performance` 조회 | 존재 검사, 갱신 대상 조회 |
| `PerformanceSyncService` | 적재 실행 흐름 | 발견 패스 생략 규칙, 갱신 패스 |
| `PerformanceUpsertService` | 공연 한 건 적재 트랜잭션 | `wasSyncedSince` 제거 |
| `PerformanceSyncRunStore` | 실행 기록 | `resumeBoundary` 제거 |
| `PerformanceSyncScheduler` | 실행 주기 | 야간으로 |
| `backend/src/main/resources/application.yml` | 기본 설정 | `lookahead-days`, `cron`, 신설 2개 |

---

### Task 1: 요구사항을 야간·신규분 적재로 바꾼다

규범 원본을 먼저 옮긴다. 뒤 작업의 테스트가 이 ID를 주석으로 인용한다.

**Files:**
- Modify: `docs/requirements/performance-catalog-requirements.md`
- Modify: `docs/api/performance-catalog-api.md` (인용처)

- [ ] **Step 1: 현재 문안과 인용처를 확인한다**

```bash
cd /c/fin
grep -n 'PERF-BATCH-001\|PERF-BATCH-007' docs/requirements/performance-catalog-requirements.md
grep -rn '주간\|weekly' docs/requirements/performance-catalog-requirements.md docs/api/performance-catalog-api.md
```

`PERF-BATCH-001`·`PERF-BATCH-007`이 매니페스트 표(§3 부근), 본문 설명(§4–§7), 인수조건 표(§8) 세 곳에 각각 나온다. 세 곳을 모두 고쳐야 한다.

- [ ] **Step 2: 매니페스트 두 행의 문안을 고친다**

`PERF-BATCH-001`:

```
| PERF-BATCH-001 | A nightly scheduled batch is the only path that reads KOPIS, and no user request calls KOPIS synchronously. |
```

`PERF-BATCH-007`:

```
| PERF-BATCH-007 | Skipped items are retried only by the next nightly run; no intra-run automatic retry loop exists. |
```

- [ ] **Step 3: 매니페스트에 신규 두 행을 넣는다**

`PERF-BATCH-009` 바로 아래에 넣는다.

```
| PERF-BATCH-010 | A performance already present in the catalog is not re-fetched by the discovery pass; only identifiers absent from `performance` consume detail calls. |
| PERF-BATCH-011 | A separate refresh pass re-reads at most a configured number of catalog rows per run, restricted to performances that have not ended and start within a configured horizon, oldest `last_synced_at` first. |
```

- [ ] **Step 4: 본문(§4–§7)의 한국어 설명을 고치고 신규 두 개를 추가한다**

`PERF-BATCH-001`·`PERF-BATCH-007` 설명에서 "주간"을 "야간"으로, "주중 자동 재시도 루프"를 "실행 중 자동 재시도 루프"로 바꾼다. 그리고 `PERF-BATCH-009` 설명 아래에 넣는다.

```markdown
- **PERF-BATCH-010** 이미 카탈로그에 있는 공연은 발견 패스가 상세를 다시 읽지 않는다. `performance`에 없는 식별자만 상세 호출을 쓴다. 미래 공연 전체를 매 실행마다 다시 읽으면 호출량이 카탈로그 크기에 비례해 커지지만, 신규분만 읽으면 새로 올라온 공연 수에 비례한다.

- **PERF-BATCH-011** 갱신은 별도 패스가 맡는다. 종료되지 않았고 설정된 지평 안에서 시작하는 공연 중 `last_synced_at`이 오래된 것부터 설정된 건수만큼만 다시 읽는다. 발견만 하고 갱신하지 않으면 KOPIS에서 공연기간이 바뀌어도 반영되지 않아 `PERF-SESSION-005`가 정상 회차를 거절하거나 없어진 회차를 받아들인다.
```

- [ ] **Step 5: 인수조건 표(§8)에 신규 두 행을 넣고 기존 두 행을 고친다**

`AC-PERF-BATCH-001`의 "KOPIS 호출은 주간 배치 실행에서만 발생"을 "야간 배치 실행에서만 발생"으로, `AC-PERF-BATCH-007`의 "주중 재시도"를 "실행 중 재시도"로 바꾼다. `AC-PERF-BATCH-009` 아래에 넣는다.

```
| AC-PERF-BATCH-010 | 카탈로그에 이미 적재된 공연 2건과 KOPIS 목록에만 있는 신규 공연 1건 | 야간 배치 실행 | 상세 호출은 신규 1건에만 발생하고 기존 2건에 대한 상세·공연시설 호출 0회, `performance` 행 3건, 기존 2건의 저장값 불변 |
| AC-PERF-BATCH-011 | 종료되지 않았고 지평 안에서 시작하는 공연이 상한보다 많은 상태 | 야간 배치 실행 | 갱신 대상 상세 호출이 상한을 넘지 않고, 호출 대상은 `last_synced_at`이 오래된 것부터이며, 종료된 공연과 지평 밖 공연에 대한 호출 0회 |
```

- [ ] **Step 6: `performance-catalog-api.md`의 인용처를 고친다**

`GET /api/performances`와 `GET /api/performances/{performanceId}`의 부수효과 문단에 "주간 배치"가 있다. "야간 배치"로 바꾼다. 다른 의미 변화는 없다 — 두 엔드포인트 모두 여전히 KOPIS를 동기 호출하지 않는다.

- [ ] **Step 7: 문서 검증을 돌린다**

```bash
cd /c/fin
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
grep -rnE 'TB[D]|TO[D]O|미[정]|추후 [결]정' docs/ | grep -v 'docs/superpowers/plans/'
```

Expected: `performance-catalog-requirements.md`의 `mismatch=0`이고 ID 수가 신설 2건만큼 늘어 있다. 엔드포인트 중복 출력 없음. 금지어 출력 없음.

- [ ] **Step 8: 커밋**

```bash
cd /c/fin
git add docs/requirements/performance-catalog-requirements.md docs/api/performance-catalog-api.md
git commit -m "$(cat <<'EOF'
docs(performance): 적재 요구사항을 야간·신규분 조회로 바꾼다

PERF-BATCH-001의 주간 실행은 새로 올라온 공연이 최대 7일 뒤에야 보이게 한다.
공연이 열흘 뒤인 티켓이면 그 지연이 거래 기회의 대부분을 없앤다.

미래 전체를 매 실행마다 다시 읽으면 호출량이 카탈로그 크기에 비례하므로,
신규분만 읽는 규칙(PERF-BATCH-010)과 근시일만 갱신하는 규칙(PERF-BATCH-011)을
함께 둔다. 발견만 하고 갱신하지 않으면 공연기간 변경이 반영되지 않아
PERF-SESSION-005가 정상 회차를 거절한다.
EOF
)"
```

---

### Task 2: 설정이 미래 전체와 갱신 상한을 표현할 수 있게 한다

`KopisProperties.validate()`가 `lookaheadDays > 30`을 거부하므로, 설정만 바꿔서는 미래 전체를 조회할 수 없다.

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/sync/KopisProperties.java`
- Modify: `backend/src/main/resources/application.yml:162`
- Create: `backend/src/test/java/com/getit/performance/sync/KopisPropertiesTest.java`

**Interfaces:**
- Produces: `KopisProperties#getRefreshLimit(): int`, `KopisProperties#setRefreshLimit(int)`, `KopisProperties#getRefreshHorizonDays(): int`, `KopisProperties#setRefreshHorizonDays(int)`. Task 5가 둘 다 읽는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```java
package com.getit.performance.sync;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 적재 설정의 검증. 조회 기간 상한이 미래 전체 적재를 막던 자리라 여기서 고정한다
 * ({@code PERF-BATCH-010}).
 */
class KopisPropertiesTest {

    private KopisProperties valid() {
        KopisProperties properties = new KopisProperties();
        properties.setApiKey("test-key");
        properties.setDailyCallBudget(2000);
        properties.setPageSize(100);
        properties.setLookaheadDays(3650);
        properties.setRefreshLimit(200);
        properties.setRefreshHorizonDays(30);
        return properties;
    }

    @Test
    @DisplayName("조회 기간은 31일을 넘어도 된다 — 미래 전체를 한 번에 묻는다")
    void lookaheadIsNotCappedAtOneMonth() {
        assertThatCode(() -> valid().validate()).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("조회 기간이 음수면 거부한다")
    void negativeLookaheadRejected() {
        KopisProperties properties = valid();
        properties.setLookaheadDays(-1);
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("갱신 상한이 음수면 거부하고 0은 허용한다 — 0은 갱신을 끄는 값이다")
    void refreshLimitBounds() {
        KopisProperties zero = valid();
        zero.setRefreshLimit(0);
        assertThatCode(zero::validate).doesNotThrowAnyException();

        KopisProperties negative = valid();
        negative.setRefreshLimit(-1);
        assertThatThrownBy(negative::validate).isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("갱신 지평이 음수면 거부한다")
    void refreshHorizonBounds() {
        KopisProperties properties = valid();
        properties.setRefreshHorizonDays(-1);
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }
}
```

- [ ] **Step 2: 실패를 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.KopisPropertiesTest'
```

Expected: 컴파일 실패 — `setRefreshLimit`·`setRefreshHorizonDays`가 없다.

- [ ] **Step 3: 필드를 추가하고 상한을 푼다**

`KopisProperties`에 필드와 접근자를 넣는다.

```java
    /** 한 실행에서 갱신 패스가 다시 읽을 최대 건수. 0이면 갱신을 하지 않는다. */
    private int refreshLimit = 200;

    /** 갱신 대상으로 삼을 공연 시작일의 지평(일). 오늘부터 이 날짜 안에 시작하는 것만 본다. */
    private int refreshHorizonDays = 30;

    public int getRefreshLimit() {
        return refreshLimit;
    }

    public void setRefreshLimit(int refreshLimit) {
        this.refreshLimit = refreshLimit;
    }

    public int getRefreshHorizonDays() {
        return refreshHorizonDays;
    }

    public void setRefreshHorizonDays(int refreshHorizonDays) {
        this.refreshHorizonDays = refreshHorizonDays;
    }
```

`validate()`의 조회 기간 검증을 바꾼다.

```java
        if (lookaheadDays < 0) {
            throw new IllegalStateException("KOPIS 조회 기간은 0 이상이어야 합니다.");
        }
        if (refreshLimit < 0) {
            throw new IllegalStateException("KOPIS 갱신 상한은 0 이상이어야 합니다.");
        }
        if (refreshHorizonDays < 0) {
            throw new IllegalStateException("KOPIS 갱신 지평은 0 이상이어야 합니다.");
        }
```

기존의 `lookaheadDays > 30` 분기는 지운다. 31일 상한은 6일 창을 전제로 걸어 둔 것이고, 미래 전체 적재를 막는 유일한 장애물이다.

- [ ] **Step 4: 통과를 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.KopisPropertiesTest'
```

Expected: 4개 통과.

- [ ] **Step 5: `application.yml`을 고친다**

`backend/src/main/resources/application.yml`의 `getit.kopis` 절에서 `lookahead-days`를 바꾸고 두 값을 추가한다. `cron`은 Task 7에서 바꾼다.

```yaml
    page-size: 100
    # 실측(2026-09-14) KOPIS 미래 공연 전체가 2,650건이고 eddate를 2년으로 잡든
    # 5년으로 잡든 같은 수다. 창 크기를 고르는 문제가 아니라 "미래 전부"를 뜻한다.
    lookahead-days: 3650
    # 갱신 패스: 오늘부터 30일 안에 시작하는 공연을 한 실행에 최대 200건 다시 읽는다.
    # 200건은 최악 400호출로 발견 패스가 쓰고 남는 예산 안에 들어간다.
    refresh-limit: 200
    refresh-horizon-days: 30
```

- [ ] **Step 6: 기동이 깨지지 않는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.*'
```

Expected: 전부 통과.

- [ ] **Step 7: 커밋**

```bash
cd /c/fin
git add backend/src/main/java/com/getit/performance/sync/KopisProperties.java \
        backend/src/main/resources/application.yml \
        backend/src/test/java/com/getit/performance/sync/KopisPropertiesTest.java
git commit -m "$(cat <<'EOF'
feat(performance): 조회 기간 31일 상한을 풀고 갱신 설정을 둔다

validate()가 lookaheadDays > 30을 거부해서 설정만으로는 미래 전체를 조회할 수
없었다. 이 상한은 6일 창을 전제로 걸어 둔 값이다.

실측(2026-09-14)으로 KOPIS 미래 공연 전체가 2,650건이고 eddate를 2년으로 잡든
5년으로 잡든 같은 수다. 창 크기를 고르는 문제가 아니므로 lookahead-days를 3650으로
두고 "미래 전부"를 뜻하게 한다.

refresh-limit 0은 갱신을 끄는 값이라 허용한다.
EOF
)"
```

---

### Task 3: 이미 있는 공연은 상세를 다시 읽지 않는다

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/PerformanceRepository.java`
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceSyncService.java:84-92`
- Modify: `backend/src/test/java/com/getit/performance/sync/PerformanceSyncIntegrationTest.java`

**Interfaces:**
- Consumes: `KopisProperties#getLookaheadDays()`
- Produces: `PerformanceRepository#existsByKopisId(String): boolean`. Task 4가 기존 존재 검사 메서드를 지울 때 이것만 남는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`PerformanceSyncIntegrationTest`에 넣는다. 기존 테스트가 `@MockitoBean KopisClient`와 `JdbcClient`를 쓰는 방식을 그대로 따른다.

```java
    @Test
    @DisplayName("이미 적재된 공연은 상세를 다시 읽지 않는다")
    void alreadyLoadedPerformancesConsumeNoDetailCalls() {
        when(kopisClient.getPerformances(eq(RUN_DATE), any(), anyInt(), anyInt()))
                .thenReturn(new KopisClient.Page(List.of("PF-1", "PF-2"), false));
        when(kopisClient.getPerformance("PF-1")).thenReturn(detail("PF-1", "공연 1", null));
        when(kopisClient.getPerformance("PF-2")).thenReturn(detail("PF-2", "공연 2", null));

        syncService.synchronize(RUN_DATE);
        reset(kopisClient);

        // 두 번째 실행: 목록에 신규 1건이 더 붙는다
        when(kopisClient.getPerformances(eq(RUN_DATE), any(), anyInt(), anyInt()))
                .thenReturn(new KopisClient.Page(List.of("PF-1", "PF-2", "PF-3"), false));
        when(kopisClient.getPerformance("PF-3")).thenReturn(detail("PF-3", "공연 3", null));

        SyncRunSummary summary = syncService.synchronize(RUN_DATE);

        verify(kopisClient, never()).getPerformance("PF-1");
        verify(kopisClient, never()).getPerformance("PF-2");
        verify(kopisClient).getPerformance("PF-3");
        assertThat(summary.createdCount()).isEqualTo(1);
        assertThat(summary.attemptedCount()).isEqualTo(1);
        assertThat(jdbcClient.sql("SELECT COUNT(*) FROM performance").query(Integer.class).single())
                .isEqualTo(3);
    }
```

헬퍼 `detail`은 `PerformanceSyncIntegrationTest:176`에 이미 있다 — `detail(String id, String title, String priceGuidance)`이고 공연기간을 2026-09-01~09-08로, 공연시설을 `FC1`로 고정한다. 공연시설이 하나뿐이라 캐시가 적중하므로 두 번째 공연부터는 공연시설 호출이 없다. 예산을 셀 때 이 점을 감안한다.

- [ ] **Step 2: 실패를 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.PerformanceSyncIntegrationTest'
```

Expected: FAIL — 두 번째 실행이 `PF-1`·`PF-2`의 상세를 다시 읽어 `getPerformance("PF-1")`이 호출된다.

- [ ] **Step 3: 저장소에 존재 검사를 추가한다**

`PerformanceRepository`에 넣는다.

```java
    boolean existsByKopisId(String kopisId);
```

- [ ] **Step 4: 발견 패스가 건너뛰게 한다**

`PerformanceSyncService.loadPages`의 for 루프에서 기존 `resumeBoundary` 검사 자리를 존재 검사로 바꾼다.

```java
            for (String kopisId : result.kopisIds()) {
                // 이미 있는 공연은 상세를 읽지 않는다(PERF-BATCH-010). 갱신은 갱신 패스가 맡는다.
                if (upsertService.exists(kopisId)) {
                    continue;
                }
                // 공연 상세와 공연시설 상세를 모두 읽을 수 있을 때만 한 항목을 시작한다.
                if (budget.remaining() < 2) {
                    summary.budgetExhausted = true;
                    return;
                }
                loadOne(kopisId, syncedAt, budget, seatScaleCache, summary);
            }
```

`PerformanceUpsertService`에 위임 메서드를 둔다. 저장소를 서비스 밖으로 새지 않게 하려는 것으로, 기존 `wasSyncedSince`가 있던 자리다.

```java
    @Transactional(readOnly = true)
    public boolean exists(String kopisId) {
        return performanceRepository.existsByKopisId(kopisId);
    }
```

- [ ] **Step 5: 통과를 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.PerformanceSyncIntegrationTest'
```

Expected: 전부 통과. 기존 `upsertIsIdempotentAndRefreshesAllOwnedFields`가 깨지면 그 테스트는 같은 공연을 두 번 적재해 갱신을 확인하던 것이므로, 갱신 경로 검증은 Task 5의 갱신 패스 테스트로 옮기고 여기서는 첫 적재만 확인하도록 고친다.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin
git add backend/src/main/java/com/getit/performance/PerformanceRepository.java \
        backend/src/main/java/com/getit/performance/sync/PerformanceUpsertService.java \
        backend/src/main/java/com/getit/performance/sync/PerformanceSyncService.java \
        backend/src/test/java/com/getit/performance/sync/PerformanceSyncIntegrationTest.java
git commit -m "$(cat <<'EOF'
feat(performance): 이미 적재된 공연의 상세를 다시 읽지 않는다

미래 전체(실측 2,650건)를 매 실행마다 다시 읽으면 호출량이 카탈로그 크기에
비례해 커진다. 공연 한 건이 상세 1 + 공연시설 1이므로 전량 재조회는 약 5,330호출로
예산 2,000을 넘는다.

신규 식별자만 상세를 읽으면 비용이 새로 올라온 공연 수에 비례한다
(PERF-BATCH-010). 갱신은 별도 패스가 맡는다(PERF-BATCH-011).
EOF
)"
```

---

### Task 4: 이어받기 장치를 걷어낸다

발견 패스가 존재로 건너뛰면서 실행 이력 기반 이어받기가 할 일을 잃었다. 같은 판단이 두 곳에 있으면 갈라진다.

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceSyncService.java`
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceSyncRunStore.java:26-40`
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceUpsertService.java`
- Modify: `backend/src/main/java/com/getit/performance/PerformanceRepository.java`
- Modify: `backend/src/test/java/com/getit/performance/sync/PerformanceSyncIntegrationTest.java`

**Interfaces:**
- Consumes: `PerformanceUpsertService#exists(String): boolean` (Task 3)
- Produces: `PerformanceSyncService#synchronize(LocalDate): SyncRunSummary` (시그니처 불변)

- [ ] **Step 1: 이어받기를 요구하는 테스트를 쓴다**

`PERF-BATCH-003`은 그대로 유지되어야 하므로, 구현을 지우기 전에 행동을 테스트로 고정한다.

```java
    @Test
    @DisplayName("예산이 끊긴 실행의 나머지를 다음 실행이 이어받는다")
    void nextRunResumesWhatBudgetCutOff() {
        when(kopisClient.getPerformances(eq(RUN_DATE), any(), anyInt(), anyInt()))
                .thenReturn(new KopisClient.Page(List.of("PF-1", "PF-2", "PF-3"), false));
        when(kopisClient.getPerformance(any()))
                .thenAnswer(i -> detail(i.getArgument(0), i.getArgument(0) + " 공연", null));

        // 목록 1 + (상세 1 + 공연시설 1) × 1건 = 3호출이면 한 건만 들어간다
        properties.setDailyCallBudget(3);
        SyncRunSummary first = syncService.synchronize(RUN_DATE);
        assertThat(first.budgetExhausted()).isTrue();
        assertThat(first.createdCount()).isEqualTo(1);

        reset(kopisClient);
        when(kopisClient.getPerformances(eq(RUN_DATE), any(), anyInt(), anyInt()))
                .thenReturn(new KopisClient.Page(List.of("PF-1", "PF-2", "PF-3"), false));
        when(kopisClient.getPerformance(any()))
                .thenAnswer(i -> detail(i.getArgument(0), i.getArgument(0) + " 공연", null));

        properties.setDailyCallBudget(20);
        SyncRunSummary second = syncService.synchronize(RUN_DATE);

        assertThat(second.createdCount()).isEqualTo(2);
        assertThat(jdbcClient.sql("SELECT COUNT(*) FROM performance").query(Integer.class).single())
                .isEqualTo(3);
    }
```

이 테스트는 갱신 패스가 아직 없으므로 `refresh-limit`을 신경 쓰지 않아도 된다. Task 5 이후 갱신 패스가 남은 예산을 쓰게 되면 두 번째 실행의 호출 수가 늘 수 있으나, `createdCount`와 행 수 단언은 그대로 성립한다.

- [ ] **Step 2: 통과를 확인한다 (지우기 전 기준선)**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.PerformanceSyncIntegrationTest'
```

Expected: PASS. 현재는 `resumeBoundary`가 이 행동을 만든다.

- [ ] **Step 3: 이어받기 구현을 지운다**

`PerformanceSyncService.synchronize`에서 `resumeBoundary` 조회와 전달을 지운다.

```java
    public SyncRunSummary synchronize(LocalDate runDate) {
        properties.validate();
        Instant startedAt = Instant.now();
        long runId = runStore.start(startedAt);
        MutableSummary summary = new MutableSummary();
        CallBudget budget = new CallBudget(properties.getDailyCallBudget());
        Map<String, Optional<Integer>> seatScaleCache = new HashMap<>();

        try {
            loadPages(runDate, startedAt, budget, seatScaleCache, summary);
        } catch (RuntimeException e) {
            log.error("KOPIS 야간 적재 실행이 중단됐다. runId={}", runId, e);
        } finally {
            SyncRunSummary completed = summary.snapshot();
            runStore.finish(runId, Instant.now(), completed);
        }
        return summary.snapshot();
    }
```

`loadPages`의 `Instant resumeBoundary` 파라미터를 지운다. 그리고 다음 셋을 삭제한다.

- `PerformanceSyncRunStore#resumeBoundary()`와 그것만 쓰던 `PerformanceSyncRunRepository#findAllByOrderByStartedAtDescIdDesc` (다른 사용처가 있으면 남긴다 — `grep -rn 'findAllByOrderByStartedAtDescIdDesc' backend/src`로 확인한다)
- `PerformanceUpsertService#wasSyncedSince`
- `PerformanceRepository#existsByKopisIdAndLastSyncedAtGreaterThanEqual`

- [ ] **Step 4: 같은 테스트가 여전히 통과하는지 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.*'
```

Expected: 전부 통과. 이어받기는 이제 존재 검사의 결과로 성립한다 — `PERF-BATCH-003`은 유지된다.

- [ ] **Step 5: 커밋**

```bash
cd /c/fin
git add backend/src/main/java/com/getit/performance/ backend/src/test/java/com/getit/performance/
git commit -m "$(cat <<'EOF'
refactor(performance): 실행 이력 기반 이어받기를 걷어낸다

resumeBoundary는 직전 실행이 예산을 소진했을 때만 값을 주는 실행 이력 스캔이고,
loadPages가 그 경계로 wasSyncedSince를 물어 건너뛰었다.

발견 패스가 존재 여부로 건너뛰게 되면서(PERF-BATCH-010) 같은 판단이 두 곳에
생겼다. 공연 한 건이 각자 트랜잭션으로 커밋되므로(PERF-BATCH-005) 이미 읽은 것은
행으로 남고, 다음 실행의 존재 검사가 그대로 이어받는다.

PERF-BATCH-003은 구현이 사라져도 그대로 충족된다 — 테스트로 먼저 고정하고 지웠다.
EOF
)"
```

---

### Task 5: 근시일 공연을 갱신하는 패스를 넣는다

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/PerformanceRepository.java`
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceUpsertService.java`
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceSyncService.java`
- Modify: `backend/src/test/java/com/getit/performance/sync/PerformanceSyncIntegrationTest.java`

**Interfaces:**
- Consumes: `KopisProperties#getRefreshLimit()`, `KopisProperties#getRefreshHorizonDays()` (Task 2)
- Produces: `PerformanceUpsertService#findRefreshTargets(LocalDate today, LocalDate horizon, int limit): List<String>` — 갱신 대상 `kopis_id`를 오래된 순으로 돌려준다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```java
    @Test
    @DisplayName("갱신 패스는 근시일 공연만 상한 안에서 오래된 순으로 다시 읽는다")
    void refreshPassRespectsHorizonAndLimit() {
        // 종료된 공연, 지평 밖 공연, 지평 안 공연 셋을 심는다
        seedPerformance("PF-ENDED", RUN_DATE.minusDays(30), RUN_DATE.minusDays(1), "2026-09-01T00:00:00Z");
        seedPerformance("PF-FAR", RUN_DATE.plusDays(90), RUN_DATE.plusDays(95), "2026-09-01T00:00:00Z");
        seedPerformance("PF-OLD", RUN_DATE.plusDays(3), RUN_DATE.plusDays(4), "2026-08-01T00:00:00Z");
        seedPerformance("PF-NEW", RUN_DATE.plusDays(5), RUN_DATE.plusDays(6), "2026-09-10T00:00:00Z");

        when(kopisClient.getPerformances(eq(RUN_DATE), any(), anyInt(), anyInt()))
                .thenReturn(new KopisClient.Page(List.of(), false));
        when(kopisClient.getPerformance(any()))
                .thenAnswer(i -> detail(i.getArgument(0), i.getArgument(0) + " 공연", null));

        properties.setRefreshHorizonDays(30);
        properties.setRefreshLimit(1);

        syncService.synchronize(RUN_DATE);

        // 상한 1건이므로 last_synced_at이 가장 오래된 PF-OLD 하나만 읽는다
        verify(kopisClient).getPerformance("PF-OLD");
        verify(kopisClient, never()).getPerformance("PF-NEW");
        verify(kopisClient, never()).getPerformance("PF-ENDED");
        verify(kopisClient, never()).getPerformance("PF-FAR");
    }

    @Test
    @DisplayName("발견 패스가 예산을 소진하면 갱신 패스는 그 실행에서 생략된다")
    void refreshIsSkippedWhenDiscoveryExhaustsBudget() {
        seedPerformance("PF-OLD", RUN_DATE.plusDays(3), RUN_DATE.plusDays(4), "2026-08-01T00:00:00Z");

        when(kopisClient.getPerformances(eq(RUN_DATE), any(), anyInt(), anyInt()))
                .thenReturn(new KopisClient.Page(List.of("PF-A", "PF-B"), false));
        when(kopisClient.getPerformance(any()))
                .thenAnswer(i -> detail(i.getArgument(0), i.getArgument(0) + " 공연", null));

        properties.setDailyCallBudget(3);
        properties.setRefreshLimit(200);

        SyncRunSummary summary = syncService.synchronize(RUN_DATE);

        assertThat(summary.budgetExhausted()).isTrue();
        verify(kopisClient, never()).getPerformance("PF-OLD");
    }
```

`seedPerformance` 헬퍼를 테스트 클래스에 추가한다. `docs/erd/getit-erd.md` §3.2 기준으로 기본값 없는 NOT NULL 컬럼은 `kopis_id` `title` `starts_on` `ends_on` `created_at` `updated_at` 여섯이다. `seat_grade_parsed`(DEFAULT FALSE)와 `seat_grade_prices`(DEFAULT `'{}'`)는 기본값이 있으나 명시해 의도를 남긴다.

```java
    private void seedPerformance(
            String kopisId, LocalDate startsOn, LocalDate endsOn, String lastSyncedAt) {
        Timestamp now = Timestamp.from(Instant.parse("2026-09-01T00:00:00Z"));
        jdbcClient.sql("""
                INSERT INTO performance
                    (kopis_id, title, starts_on, ends_on,
                     seat_grade_parsed, seat_grade_prices, last_synced_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, false, '{}', ?, ?, ?)
                """)
                .params(kopisId, kopisId + " 공연", startsOn, endsOn,
                        Timestamp.from(Instant.parse(lastSyncedAt)), now, now)
                .update();
    }
```

`java.sql.Timestamp`와 `java.time.Instant`를 import한다.

- [ ] **Step 2: 실패를 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.PerformanceSyncIntegrationTest'
```

Expected: FAIL — 갱신 패스가 없어 `getPerformance("PF-OLD")`가 호출되지 않는다.

- [ ] **Step 3: 갱신 대상 조회를 추가한다**

`PerformanceRepository`에 넣는다.

```java
    @Query("""
            SELECT p.kopisId
            FROM Performance p
            WHERE p.endsOn >= :today
              AND p.startsOn <= :horizon
            ORDER BY p.lastSyncedAt ASC NULLS FIRST, p.id ASC
            """)
    List<String> findRefreshTargets(
            @Param("today") LocalDate today,
            @Param("horizon") LocalDate horizon,
            Pageable pageable);
```

`PerformanceUpsertService`에 위임을 둔다.

```java
    @Transactional(readOnly = true)
    public List<String> findRefreshTargets(LocalDate today, LocalDate horizon, int limit) {
        if (limit < 1) {
            return List.of();
        }
        return performanceRepository.findRefreshTargets(today, horizon, PageRequest.of(0, limit));
    }
```

- [ ] **Step 4: 갱신 패스를 실행 흐름에 넣는다**

`PerformanceSyncService.synchronize`의 `try` 안에서 발견 패스 뒤에 부른다.

```java
        try {
            loadPages(runDate, startedAt, budget, seatScaleCache, summary);
            refreshNearTerm(runDate, startedAt, budget, seatScaleCache, summary);
        } catch (RuntimeException e) {
```

메서드를 추가한다.

```java
    /**
     * 근시일 공연을 오래된 순으로 다시 읽는다({@code PERF-BATCH-011}). 발견 패스가 예산을
     * 다 쓰면 이 패스는 생략한다 — 카탈로그에 없는 공연은 팔 수도 없지만, 오래된 공연 정보는
     * 대체로 아직 유효하다.
     */
    private void refreshNearTerm(
            LocalDate runDate,
            Instant syncedAt,
            CallBudget budget,
            Map<String, Optional<Integer>> seatScaleCache,
            MutableSummary summary) {
        if (summary.budgetExhausted) {
            return;
        }
        LocalDate horizon = runDate.plusDays(properties.getRefreshHorizonDays());
        for (String kopisId :
                upsertService.findRefreshTargets(runDate, horizon, properties.getRefreshLimit())) {
            if (budget.remaining() < 2) {
                summary.budgetExhausted = true;
                return;
            }
            loadOne(kopisId, syncedAt, budget, seatScaleCache, summary);
        }
    }
```

`loadOne`을 그대로 재사용하므로 갱신 결과는 `updatedCount`로 집계된다 — 그 공연은 이미 행이 있으므로 `upsert`가 `UPDATED`를 돌려준다.

- [ ] **Step 5: 통과를 확인한다**

```bash
cd /c/fin/backend && ./gradlew test --tests 'com.getit.performance.sync.PerformanceSyncIntegrationTest'
```

Expected: 전부 통과.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin
git add backend/src/main/java/com/getit/performance/ backend/src/test/java/com/getit/performance/
git commit -m "$(cat <<'EOF'
feat(performance): 근시일 공연을 갱신하는 패스를 둔다

신규분만 읽으면(PERF-BATCH-010) 한 번 받은 공연을 다시 읽지 않는다. KOPIS에서
공연기간이 바뀌어도 반영되지 않아 PERF-SESSION-005가 정상 회차를 거절하거나
없어진 회차를 받아들인다.

종료되지 않았고 30일 안에 시작하는 공연만, last_synced_at 오래된 순으로 최대
200건 읽는다(PERF-BATCH-011). 먼 미래 공연의 변경은 판매자가 실제로 등록할
무렵에 맞아 있으면 충분하고, 30일 안으로 들어오면 그때 대상이 된다.

발견이 예산을 다 쓰면 갱신은 생략한다 — 카탈로그에 없는 공연은 팔 수도 없다.
EOF
)"
```

---

### Task 6: KOPIS 계약 문서를 만든다

루트 `CLAUDE.md`는 외부 제공자 계약의 정본이 `docs/integrations/`라고 정하는데 KOPIS만 그 문서가 없다. 오늘 실측한 값이 계획 전체의 근거이므로 남긴다.

**Files:**
- Create: `docs/integrations/kopis-contract.md`

- [ ] **Step 1: 기존 계약 문서의 구성을 본다**

```bash
cd /c/fin && head -40 docs/integrations/solapi-sms-contract.md
```

절 번호 매김과 머리말 형식을 맞춘다.

- [ ] **Step 2: 문서를 쓴다**

최소한 다음을 담는다.

- 인증키 주입: `KOPIS_API_KEY`, 켜는 스위치 `KOPIS_SYNC_ENABLED`(기본 꺼짐), 저장소에 키를 두지 않는다
- 엔드포인트 셋(`KopisHttpClient` 확인 완료): 공연목록 `GET /pblprfr`(`service`·`stdate`·`eddate`·`cpage`·`rows`, 날짜는 `yyyyMMdd`), 공연상세 `GET /pblprfr/{kopisId}`, 공연시설 상세 `GET /prfplc/{facilityId}`(`seatscale`). base-url은 `http://www.kopis.or.kr/openApi/restful`
- 호출 구조: 공연 한 건 = 상세 1 + 공연시설 1(공연시설별 캐시), 목록은 100건당 1
- 실측(2026-09-14): 조회 날짜 범위 상한 없음, 오늘 이후 공연 전체 2,650건, `eddate` 5년도 동일, `rows` 상한 100
- 확인되지 않은 것: 제공자 측 인증키당 일일 호출 쿼터. `daily-call-budget` 2,000은 우리가 스스로 건 제한이다
- 개발·운영이 같은 키를 쓰면 서로 예산을 깎는다. `deploy/.env.dev.example`이 개발에서 배치를 끈 이유다

금지어(`TB[D]` `TO[D]O` `미[정]` `추후 [결]정` — 실제로는 대괄호 없는 형태)를 쓰지 않는다. 모르는 것은 "확인되지 않았다"로 적고 무엇을 확인해야 하는지 쓴다.

- [ ] **Step 3: 문서 검증을 돌린다**

```bash
cd /c/fin && grep -rnE 'TB[D]|TO[D]O|미[정]|추후 [결]정' docs/ | grep -v 'docs/superpowers/plans/'
```

Expected: 출력 없음.

- [ ] **Step 4: 커밋**

```bash
cd /c/fin
git add docs/integrations/kopis-contract.md
git commit -m "$(cat <<'EOF'
docs(performance): KOPIS 제공자 계약 문서를 만든다

루트 CLAUDE.md는 외부 제공자 계약의 정본이 docs/integrations/라고 정하는데
토스페이먼츠·솔라피·OCTOMO·웹 푸시·SSAFY 금융망만 있고 KOPIS만 없었다.
계약이 코드에만 있으면 호출 구조와 제약을 코드를 읽어야만 알 수 있다.

2026-09-14 실측을 남긴다 — 조회 날짜 범위 상한 없음, 오늘 이후 공연 전체
2,650건, eddate를 5년으로 늘려도 동일, rows 상한 100. 적재 전략이 이 값 위에
서 있다.

제공자 측 일일 쿼터는 확인되지 않았다고 적었다. daily-call-budget 2,000은
우리가 스스로 건 제한이다.
EOF
)"
```

---

### Task 7: 야간 실행으로 전환하고 전체를 검증한다

**Files:**
- Modify: `backend/src/main/java/com/getit/performance/sync/PerformanceSyncScheduler.java:20-23`
- Modify: `backend/src/main/resources/application.yml` (`cron`)
- Modify: `backend/CLAUDE.md` (테스트 기준선)

- [ ] **Step 1: 스케줄러를 야간으로 바꾼다**

애노테이션 기본값과 메서드명 둘 다 주간을 담고 있다. 설정으로 주입되더라도 기본값과 이름이 남아 있으면 갈라진다.

```java
    @Scheduled(cron = "${getit.kopis.cron:0 0 4 * * *}", zone = "Asia/Seoul")
    public void synchronizeNightly() {
        syncService.synchronize(LocalDate.now(Kst.ZONE));
    }
```

- [ ] **Step 2: `application.yml`의 cron을 바꾼다**

```yaml
    # 새로 예매 오픈한 공연이 최대 7일 늦게 보이던 것을 하루로 줄인다(PERF-BATCH-001).
    cron: ${KOPIS_SYNC_CRON:0 0 4 * * *}
```

- [ ] **Step 3: 주간이라는 말이 남아 있는지 훑는다**

```bash
cd /c/fin
grep -rn '주 1회\|주간\|weekly\|Weekly' \
  backend/src/main/java/com/getit/performance/ \
  backend/src/main/resources/application.yml \
  docs/requirements/performance-catalog-requirements.md \
  docs/api/performance-catalog-api.md \
  docs/erd/getit-erd.md
```

계획 작성 시점(2026-09-14)에 확인한 대상은 여덟 곳이다. 전부 고친다.

| 파일 | 위치 |
|---|---|
| `docs/erd/getit-erd.md` | 39행 `performance` 표 설명, 62행 `performance_sync_run` 표 설명, 526행 `kopis_id` 설명 |
| `Performance.java` | 17행 클래스 javadoc, 32행 `kopisId` 필드 주석 |
| `PerformanceRepository.java` | 15행 클래스 javadoc |
| `PerformanceSyncRunController.java` | 19행 `@Tag` 설명 — **Swagger에 그대로 노출된다** |
| `PerformanceSyncService.java` | 47행 오류 로그 문구 |

ERD는 컬럼 이름의 정본이지 적재 주기의 정본이 아니다. 여기서 고치는 것은 설명 문구뿐이고 컬럼·제약·인덱스는 건드리지 않는다.

- [ ] **Step 4: 전체 스위트를 돌리고 실측값을 적는다**

```bash
cd /c/fin/backend && ./gradlew cleanTest test
```

Expected: 실패 0건. 약 5분. 결과 집계는 `build/test-results/test/*.xml`의 `testsuite` 속성을 합친다.

```bash
cd /c/fin/backend && grep -ho 'tests="[0-9]*"' build/test-results/test/*.xml | grep -oE '[0-9]+' | paste -sd+ | bc
ls build/test-results/test/*.xml | wc -l
```

- [ ] **Step 5: `backend/CLAUDE.md`의 테스트 기준선을 실측값으로 고친다**

현재 "648개 테스트, 75개 클래스"로 적혀 있다. Step 4에서 센 값으로 바꾼다. 문서에 적힌 값을 베끼지 않고 직접 잰 값을 쓴다.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin
git add backend/src/main/java/com/getit/performance/ backend/src/main/resources/application.yml backend/CLAUDE.md
git commit -m "$(cat <<'EOF'
feat(performance): 적재를 야간 실행으로 바꾼다

주간 실행은 새로 예매 오픈한 공연이 최대 7일 뒤에야 보이게 한다. 공연이 열흘
뒤인 티켓이면 그 지연이 거래 기회의 대부분을 없앤다(PERF-BATCH-001).

애노테이션 기본 cron과 메서드명에도 주간이 박혀 있어 함께 고쳤다. 설정으로
주입되더라도 기본값과 이름이 남아 있으면 갈라진다.

발견 패스가 신규분만 읽으므로 매일 돌아도 정상 상태 비용은 새로 올라온 공연
수에 비례한다. 초기 전량 적재는 예산 2,000에서 끊긴 뒤 다음 실행이 이어받아
3회면 완주한다(실측 2,650건, 약 5,330호출).
EOF
)"
```

- [ ] **Step 7: push하고 MR을 연다**

```bash
cd /c/fin
git push -u origin feature/S15P21B105-125-kopis-sync-strategy
```

MR 제목: `feat(performance): 공연 카탈로그를 미래 전체·야간으로 적재한다 [S15P21B105-125]`

MR 본문에 반드시 넣는다 — 자동 CI가 없으므로 검증은 본문이 유일한 증거다.

- 왜: 미래 시작 공연이 없어 `PERF-SESSION-005`가 회차를 거절하고 판매자가 등록하지 못한다. 6일 창이 잡던 765건은 전체 2,650건의 29%다
- 실측: 2026-09-14 KOPIS 직접 호출 결과 네 줄(범위 상한 없음, 2,650건, 5년도 동일, 비용 약 5,330호출)
- 요구사항 변경: `PERF-BATCH-001`·`007` 문안, `010`·`011` 신설
- 테스트: Step 4에서 실행한 명령과 결과(테스트 수·클래스 수·실패 0건)
- 배포 주의: 첫 실행 이후 3회에 걸쳐 백필된다. 한 번에 끝내려면 최초 1회만 `KOPIS_DAILY_CALL_BUDGET=6000`을 주입하고 되돌린다. 개발 환경은 계속 끈 채로 둔다

---

## 완료 조건

- [ ] `docs/requirements/performance-catalog-requirements.md`의 매니페스트 대 인수조건 `mismatch=0`
- [ ] `grep -rnE 'TB[D]|TO[D]O|미[정]|추후 [결]정' docs/ | grep -v 'docs/superpowers/plans/'` 출력 없음
- [ ] `cd backend && ./gradlew cleanTest test` 실패 0건
- [ ] `grep -rn '주간\|weekly' backend/src/main/java/com/getit/performance/` 출력 없음
- [ ] MR 본문에 실행한 명령과 결과가 적혀 있음
