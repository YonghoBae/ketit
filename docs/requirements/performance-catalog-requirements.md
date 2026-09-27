# 공연 카탈로그·회차 기능 요구사항 정의서

> 파생 원본: `docs/superpowers/specs/2026-08-25-getit-design.md` (§4 정가 규칙, §5 KOPIS 연동, §6 좌석 모델, §7.1 등록 항목)
> 작성일: 2026-08-27 · 접두사: `PERF`
> 이 문서의 요구사항 ID는 ERD·API 명세·시퀀스 다이어그램이 참조하는 유일한 식별자 집합이다.

## 1. 목적과 범위

공연 카탈로그를 KOPIS에서 매일 배치로 당겨 GETIT DB에 적재하는 경계, `pcseguidance` 문자열에서 좌석등급과 등급별 정가를 뽑는 파싱 규칙, 그리고 판매자 입력으로 만들어지는 `performance_session`(회차)의 생성·재사용 규칙을 정의한다.

이 문서가 정본인 것은 다음 세 가지다.

- KOPIS 배치 적재의 주기·멱등성·부분 실패 처리
- `performance`와 그 좌석등급·정가 데이터의 출처와 신뢰도
- `performance_session`의 생성 주체와 유일성
- 공연별 공식 구역 목록(§7.1)과 포스터 이미지 전달(§7.2)
- 공연 줄거리의 출처와 추출 범위(§7.3). 줄거리로 매물을 찾는 규칙은 `SRCH-BOT-022`가 정본이다

### 1.1 범위 밖

- **KOPIS가 주지 않는 것**: 좌석 배치도, 구역·열·좌석번호, 잔여좌석, 실시간 예매 데이터. 공연시설 API가 주는 좌석 정보는 `seatscale`(총 객석수) 숫자 하나뿐이며, 이 값으로는 좌석을 특정할 수 없다. 층·구역·열·좌석번호·입장번호는 전부 판매자 입력이다.
- **`dtguidance` 요일 파서**: 회차를 KOPIS 문자열에서 만들어내는 기능은 구현하지 않는다(근거는 §6).
- **실시간 KOPIS 호출**: 화면 요청이 KOPIS를 직접 부르는 경로는 만들지 않는다.
- **배치의 포스터 적재와 CDN 업로드**: 배치는 KOPIS가 준 이미지 URL 문자열만 저장한다(`PERF-BATCH-009`). 화면용 축소본을 요청 경로에서 만들어 디스크에 두는 일은 2026-09-23부터 범위 안이며 §7.2가 정본이다. CDN 업로드는 여전히 범위 밖이다.
- **매물 검색의 필터 집합·정렬·검색 챗봇**: `SRCH` 문서가 정본이다. 매물을 어떤 술어로 고르고 어떤 순서로 내놓는지는 전부 그 문서에 있으며, 공연 탐색(§7)은 그 술어를 인용만 하고 다시 쓰지 않는다.
- **공연 탐색 목록 자체는 이 문서 소관이다.** 공연 목록의 조회 조건과 공연 한 건이 자기 매물 목록을 여는 경로는 §7이 정본이다. 공연은 검색 필터 항목이 아니라 진입점이라는 판단이 `SRCH-FLT-001`에 이미 있고, 그 진입점의 규격을 여기서 정의한다.
- **매물의 좌석 입력 항목과 정가 초과 등록 거부**: `LIST` 문서가 정본이다. 이 문서는 매물 등록 화면이 소비하는 좌석등급·정가의 출처와 자동 입력 가능 여부까지만 정의한다.
- **에이전트 만료시각 상한과 결제·정산 경계**: `AP-REG-003`과 `AP-*`가 정본이다. 이 문서는 그 규칙이 참조하는 "마지막 회차 시작시각"이 어떤 데이터에서 나오는지만 정의한다.
- **HTTP 오류코드 관례**(스키마에 없는 필드 400, 스키마에 있는 필드의 잘못된 값 422, 타인 리소스 행위 403, 없는 기능 404): `escrow-order-requirements.md` §1.2가 정본이며 이 문서는 그 관례를 적용만 한다.

## 2. 액터

- 판매자
- 구매자
- 관리자
- KOPIS 공연예술통합전산망 OpenAPI
- KOPIS 야간 적재 배치 스케줄러
- 매물 등록 서비스
- 회차 확보 서비스

## 3. 요구사항 매니페스트

아래 표가 규범(normative) 원본이다. 각 ID는 §4–§8에 원자적 한국어 요구사항으로, §9에 `AC-<ID>` 인수 조건 한 행으로 정확히 한 번씩 대응한다.

| ID | Normative rule |
|---|---|
| PERF-BATCH-001 | A nightly scheduled batch is the only path that reads KOPIS, and no user request calls KOPIS synchronously. |
| PERF-BATCH-002 | KOPIS unavailability never fails a GETIT read or write; the catalog serves the last successfully loaded snapshot. |
| PERF-BATCH-003 | The batch stops when its configured daily call budget is exhausted and resumes from the unprocessed remainder at the next run. |
| PERF-BATCH-004 | Reloading is idempotent on the KOPIS performance identifier: an existing row is updated in place and no duplicate performance row is created. |
| PERF-BATCH-005 | Each performance is loaded in its own transaction, so one failing item is skipped with its previously stored values intact while the run continues. |
| PERF-BATCH-006 | Every run records started time, finished time, attempted/updated/created/skipped counts, per-item failure reasons, and the reason when the run itself aborted. |
| PERF-BATCH-007 | Skipped items are retried only by the next nightly run; no intra-run automatic retry loop exists. |
| PERF-BATCH-008 | A performance that KOPIS stops returning is never deleted or hidden, because listings and sessions reference it. |
| PERF-BATCH-009 | The loaded field set is exactly performance title, period, genre, poster URL, venue name, cast (`prfcast`), minimum viewing age (`prfage`, in months), and `seatscale` from KOPIS plus seat grades and face values from `pcseguidance`. |
| PERF-BATCH-010 | A performance already present in the catalog is not re-fetched by the discovery pass; only identifiers absent from `performance` consume detail calls. |
| PERF-BATCH-011 | A separate refresh pass re-reads at most a configured number of catalog rows per run, restricted to performances that have not ended and start within a configured horizon, oldest `last_synced_at` first. |
| PERF-PRICE-001 | Seat grades and per-grade face values are populated only by parsing the `pcseguidance` string during the batch. |
| PERF-PRICE-002 | Parsing succeeds only when every fragment of the string resolves to a grade-name and non-negative integer KRW amount pair and at least one pair is produced. |
| PERF-PRICE-003 | Parse outcome is stored as an explicit boolean on the performance row, and a false value means zero seat-grade rows exist for it. |
| PERF-PRICE-004 | When parsing succeeded, choosing a seat grade fills face value automatically and the server ignores any seller-supplied face value for that listing. |
| PERF-PRICE-005 | When parsing failed, the seller types both seat grade and face value, and both are required. |
| PERF-PRICE-006 | No pre-validation of a seller-typed face value is built, because escrow already catches an inflated value at handover. |
| PERF-PRICE-007 | A later reload that changes grades or face values never rewrites `listing.face_value` on existing listings. |
| PERF-SESSION-001 | `dtguidance` is never parsed and no session is ever created by the batch. |
| PERF-SESSION-002 | The seller supplies the session date and time when registering a listing. |
| PERF-SESSION-003 | `performance_session` carries a unique constraint on (`performance_id`, `starts_at`), and session lookup reuses an existing row or creates one. |
| PERF-SESSION-004 | Concurrent creation of the same session resolves by catching the uniqueness violation and reusing the winning row, leaving exactly one row. |
| PERF-SESSION-005 | A submitted session start must fall inside the performance period loaded from KOPIS, otherwise the listing registration is rejected. |
| PERF-SESSION-006 | Sessions are never deleted by the batch or by any catalog operation. |
| PERF-SESSION-007 | A submitted session start must be strictly in the future at the moment the registration request is processed, otherwise the listing registration is rejected with 422. |
| PERF-BROWSE-001 | The performance list can be restricted to performances holding at least one purchasable listing, and each returned performance carries its purchasable listing count, its lowest NORMAL listing price, its DUTCH listing count, and its lowest effective unit price at query time including DUTCH current prices. |
| PERF-BROWSE-002 | A performance exposes the listings that point at its own sessions, selected and ordered by the same predicate as listing search. |
| PERF-BROWSE-003 | The genre list comes from loaded performances with a performance count per genre, and no screen hardcodes genre values. |
| PERF-LAST-001 | The imminent-performance list is keyed by performance and session, ordered by session start time ascending, and is never ordered by price. |
| PERF-LAST-002 | Sessions holding no purchasable listing are excluded from the imminent-performance list. |
| PERF-LAST-003 | Date boundaries are interpreted in Asia/Seoul. `from` is required and `to` is optional; omitting `to` leaves the range unbounded above. |
| PERF-LAST-004 | The list is returned as a cursor page whose `limit` defaults to 20 and is accepted only in 1..100. |
| PERF-LAST-005 | Per-session listing count, lowest NORMAL price, and DUTCH count are computed with the same purchasable predicate as PERF-BROWSE-001, so the per-session counts of one performance sum to that performance's count. |
| PERF-LAST-006 | Each imminent-performance row carries its lowest effective unit price at query time including DUTCH current prices, its highest discount rate against face value, and its performance's 24-hour distinct viewer count. |
| PERF-LAST-007 | Calendar density is the distinct session count per Asia/Seoul date and equals the number of rows the list returns for that same date; dates with no session are omitted. |
| PERF-VIEW-001 | A signed-in buyer opening a performance detail, or the detail of a listing (ticket) of that performance, is recorded as a view of that performance once per member, per performance, per hour. |
| PERF-VIEW-002 | The popular list ranks performances by the number of distinct members who viewed them over the last 24 hours and returns only performances that currently have at least one AVAILABLE listing. |
| PERF-VIEW-003 | View records carry no visitor identity beyond the member id, and serve only the popular ranking and the member's own recently-viewed list. |
| PERF-VIEW-004 | The recently-viewed list returns the member's own performances in reverse view order, one row per performance. |
| PERF-VIEW-005 | The popular list accepts an optional genre filter and ranks only performances of that genre, keeping the window and eligibility rules of PERF-VIEW-002. |
| PERF-VIEW-006 | The genre list offered alongside the popular ranking contains only genres that have at least one performance in that ranking, using the same window and eligibility rules as PERF-VIEW-002. |
| PERF-VIEW-007 | The recently-viewed list is a cursor page ordered by each performance's latest view time then performance id, both descending; `limit` defaults to 20 and is accepted only in 1..50, a request without `cursor` returns the first page, and following `nextCursor` reaches the member's whole history without repeating a performance. |
| PERF-VIEW-008 | A member removes one performance, or all of them, from their own recently-viewed list without deleting any view record, so the popular ranking is unchanged; viewing a removed performance again returns it to the list even inside the PERF-VIEW-001 one-hour window. |
| PERF-WISH-001 | A wish is kept per member and per performance, and wishing the same performance twice leaves one row. |
| PERF-WISH-002 | The wish list carries the same purchasable listing count and lowest price as the performance list. |
| PERF-WISH-003 | Wishes survive the listings going away, and a performance whose period has ended is excluded from the list without deleting the row. |
| PERF-WISH-004 | The wish list is a cursor page ordered by wish time then wish id, both descending; `limit` defaults to 20 and is accepted only in 1..50, a request without `cursor` returns the first page, and performances excluded by PERF-WISH-003 are removed before the page is cut, so a page is short only when it is the last. |
| PERF-ZONE-001 | An administrator replaces a performance's official zone list as a whole with an ordered list of at most 100 distinct names, each trimmed, non-blank, at most 30 characters and free of commas; an empty list clears it. |
| PERF-ZONE-002 | A performance's official zone list is a public read returned in the administrator's saved order, independent of listings, and is empty when none has been registered. |
| PERF-ZONE-003 | The listing form offers the official zones as its zone choices when any exist, otherwise the zones of the performance's purchasable listings, and a free-text zone when both are empty or when the seller states the ticket's zone is not listed, then suggests the listed value a typed zone differs from only in spacing, case or a trailing 구역; server-side zone validation stays that of LIST-REG-004. |
| PERF-POSTER-001 | Posters reach screens through a server proxy that accepts only a source URL on a configured host allow-list, a width from a fixed set, and WebP or JPEG output, and rejects any other value as a validation failure without fetching anything. |
| PERF-POSTER-002 | Each source, identified after normalising scheme and host spellings of the same file, is downloaded at most once and each (source, width, format) variant is generated at most once while cached; both are kept on a size-capped disk cache that drops the least recently used files first, and are served with a 30-day public immutable cache and a stable ETag. |
| PERF-POSTER-003 | A source that cannot be fetched or decoded fails only that image request, leaves nothing in the cache, and never fails the catalog read that carries its URL; the image fetch is not a KOPIS OpenAPI call and consumes no batch call budget. |
| PERF-POSTER-004 | The posters of the ten nearest imminent sessions holding a purchasable listing are pre-generated in the format and widths the home banner requests (JPEG at 320, 480 and 640 px) shortly after startup and every six hours, off the scheduler thread, and one failure does not stop the rest. |
| PERF-SYNOP-001 | A performance's synopsis is only text transcribed from that performance's own KOPIS intro images — its story, work or artist introduction, and programme — cut from the transcription by fixed rules or by selecting whole lines; no model composes, summarises or completes it, no other source supplies it, and a performance whose images yield none stores none. |
| PERF-SYNOP-002 | Synopses enter the catalog only through a reviewed data migration keyed by the KOPIS identifier; the nightly batch never writes, clears or overwrites a synopsis, a key with no matching row changes nothing, and a migration that changes a synopsis clears its embedding |
| PERF-SYNOP-003 | The application embeds, off the request path and at most a configured number per run, every performance that has a synopsis and every performance of any genre that holds an AVAILABLE listing, whose embedding is missing or from another model; a failed embedding call leaves the row unchanged for the next run |
| PERF-SYNOP-004 | An embedding is stored together with the name of the model that produced it and both are written in one transaction; a performance without a synopsis has one only when it is a music performance embedded from its title, genre and cast |
| PERF-VERIFY-001 | Before implementation the KOPIS response field names are confirmed with an issued API key, and a mismatch changes only the field mapping, never the ingestion boundary. |
| PERF-VERIFY-002 | `seatscale` is stored as venue capacity reference only and is never used as a basis for any seat-selection, availability, or adjacency feature. |

## 4. KOPIS 배치 적재 요구사항

KOPIS는 일일 호출 제한이 있고, KOPIS가 죽어도 GETIT은 멀쩡해야 한다. 그래서 실시간 호출을 만들지 않고 매일 밤 배치로 당겨 우리 DB에 적재한다. 화면은 언제나 우리 DB만 읽는다.

- **PERF-BATCH-001** KOPIS를 읽는 경로는 야간 적재 배치 하나뿐이며, 사용자 요청 처리 중에 KOPIS를 동기 호출하지 않는다.
  - 배치는 앱 서버의 `@Scheduled`로 실행한다. 별도 배치 서버를 두지 않는다.
  - 공연 목록·상세·검색·매물 등록 화면은 전부 GETIT DB만 조회한다.
  - **예외는 하나다 — 포스터 이미지 파일.** 화면용 축소본을 만들려고 저장된 `poster_url`의 이미지 파일을 요청 경로에서 받는 일은 이 조항의 예외이며 `PERF-POSTER-003`이 정본이다. 이 예외는 `PERF-BATCH-002`를 지키는 조건(실패가 그 이미지 요청 하나에 갇힐 것)에서만 성립한다. 카탈로그 데이터(공연·회차·좌석등급·정가)는 예외 없이 배치로만 읽는다.
- **PERF-BATCH-002** KOPIS 장애는 GETIT의 어떤 조회·등록도 실패시키지 않으며, 카탈로그는 마지막으로 성공 적재된 스냅샷을 계속 제공한다.
  - 배치 실행이 전부 실패해도 기존 `performance` 행은 그대로 남고, 그 시점의 매물 등록과 검색은 정상 동작한다.
  - 배치 전체 실패는 실행 기록에 남기고 다음 야간 실행으로 넘긴다.
- **PERF-BATCH-003** 배치는 설정된 일일 호출 한도를 초과하면 중단하고, 처리하지 못한 나머지를 다음 실행에서 이어받는다.
  - 한도 초과 중단은 실패가 아니라 정상 종료로 기록하며, 이미 적재한 공연은 커밋된 상태로 남는다.
- **PERF-BATCH-004** 재적재는 KOPIS 공연 식별자를 기준으로 멱등하다. 같은 식별자의 행이 있으면 제자리에서 갱신하고 새 `performance` 행을 만들지 않는다.
  - `performance`는 KOPIS 공연 식별자에 유일 제약을 둔다. 같은 배치를 두 번 돌려도 행 수가 늘지 않는다.
  - 좌석등급·정가도 같은 공연의 기존 등급 행을 등급명 기준으로 갱신·삭제·추가해 최종 상태가 KOPIS 문자열과 일치하게 만든다.
- **PERF-BATCH-005** 공연 한 건을 트랜잭션 하나로 적재하므로, 한 건이 실패해도 그 공연의 기존 저장값은 그대로 유지되고 실행은 다음 공연으로 계속된다.
  - 실패한 항목은 부분 갱신된 상태로 남지 않는다. 갱신 전체가 커밋되거나 전체가 롤백된다.
  - 응답 필드 누락, 형식 오류, 개별 호출 실패는 모두 그 공연 한 건의 실패로만 처리한다.
- **PERF-BATCH-006** 모든 실행은 시작 시각, 종료 시각, 시도·생성·갱신·건너뜀 건수, 항목별 실패 사유, 그리고 **실행 자체가 중단된 경우 그 사유**를 기록한다.
  - 관리자는 이 기록으로 적재 상태를 확인한다. 실패 사유에는 KOPIS 응답 원문 대신 분류된 사유와 공연 식별자를 남긴다.
  - **중단 사유를 남기는 이유**(2026-09-17 추가): 실행이 통째로 끊긴 경우가 기록에서 정상 실행과 구분되지 않았다. 예외를 잡아 로그에만 쓰고 요약은 그대로 저장했으므로, 관리자 화면에는 "시도 0 · 생성 0 · 실패 0"으로 남아 **아무 일도 없었던 실행처럼 보였다.** 실제로 S15P21B105-134에서 이 때문에 원인 파악이 한 단계 늦었다.
  - 남기는 것은 **분류 가능한 짧은 사유**다(예외 종류와 요약 메시지). 스택 트레이스와 원문은 로그에만 둔다 — 기록은 관리자가 읽는 화면에 실리고, 그 화면은 진단 도구가 아니라 상태 확인용이다.
  - **자격 증명이 사유에 섞이지 않게 가린다.** KOPIS 호출 예외 메시지에는 요청 URL이 들어갈 수 있고 그 URL에는 서비스 키가 붙는다. 키가 관리자 화면과 DB에 그대로 적히면 그 자체가 유출이다.
- **PERF-BATCH-007** 건너뛴 항목은 다음 야간 실행에서만 재시도하며, 실행 중 자동 재시도 루프를 만들지 않는다.
  - 카탈로그는 주 단위로 갱신되면 충분한 데이터다. 실패 항목마다 백오프 재시도 스케줄러를 만들 이유가 없다.
- **PERF-BATCH-008** KOPIS가 더 이상 반환하지 않는 공연도 삭제하거나 숨기지 않는다.
  - 이미 `listing`과 `performance_session`이 그 공연을 참조하고 있고, 종료된 공연의 과거 주문·분쟁도 같은 행을 참조한다.
  - 공연이 카탈로그에서 사라져야 하는지는 공연 기간과 회차 시작시각으로 판단할 문제이지 적재 배치가 행을 지울 문제가 아니다.
- **PERF-BATCH-009** 적재 대상 필드는 KOPIS에서 오는 공연명·공연기간·장르·포스터 URL·공연장명·출연진(`prfcast`)·관람연령(`prfage`)·`seatscale`, 그리고 `pcseguidance`에서 파싱한 좌석등급과 등급별 정가로 한정한다.
  - 출연진은 2026-09-25에 더했다. 버리고 있었는데 "조승우 나오는 뮤지컬"처럼 배우로 묻는 검색이 제목에 이름이 없으면 0건이었다(`SRCH-FLT-009`). KOPIS 문자열 그대로 저장하며(`이성준, 김지훈 등`) 1000자를 넘으면 자른다. 무작위 199건 중 69%, 뮤지컬은 26%만 채워져 있다. 이미 적재된 공연은 발견 패스가 다시 읽지 않으므로(`PERF-BATCH-010`) 예매 상위 공연을 대상으로 데이터 마이그레이션이 채우고, 나머지는 갱신 패스(`PERF-BATCH-011`)가 읽을 때 채워진다.
  - 관람연령도 2026-09-25에 더했다. `만 7세 이상`·`48개월 이상`·`전체 관람가`를 개월 정수(`min_age_months`)로 풀고, 다른 꼴은 추측하지 않고 NULL로 둔다. 실측 388건 중 387건이 이 세 꼴이었다. 관람연령 필터가 쓴다(`SRCH-FLT-013`). 이미 적재된 공연은 데이터 마이그레이션이 채운다 — 2026-09-25 KOPIS 유효 공연 2,834건 전부의 상세를 읽어 관람연령과 비어 있던 출연진을 함께 넣었다(갱신 패스만으로는 하루 200건이라 몇 주가 걸린다). 로컬 복제 DB 기준 매물이 있는 공연의 관람연령 채움률이 9%에서 93%가 됐다.
  - 줄거리는 배치가 적재하지도 지우지도 않는다. 검토된 데이터 마이그레이션으로만 들어온다(`PERF-SYNOP-002`).
  - 포스터는 KOPIS가 준 이미지 URL 문자열만 저장하고 이미지를 내려받지 않는다.
  - 공연기간은 시작일과 종료일 두 값이며, 회차 시각은 여기 포함되지 않는다(§6).
  - `seatscale`(공연장 총 객석수)은 적재하고 저장한다. 다만 저장 목적은 참고값 표시 하나뿐이며, 좌석 선택·잔여좌석·연석 판정의 근거로 쓰지 않는다는 제약은 `PERF-VERIFY-002`가 정본이다.
  - `dtguidance`는 적재 대상이 아니다. 파싱하지도 저장하지도 않으며 그 근거는 `PERF-SESSION-001`이다.

- **PERF-BATCH-010** 이미 카탈로그에 있는 공연은 발견 패스가 상세를 다시 읽지 않는다. `performance`에 없는 식별자만 상세 호출을 쓴다. 미래 공연 전체를 매 실행마다 다시 읽으면 호출량이 카탈로그 크기에 비례해 커지지만, 신규분만 읽으면 새로 올라온 공연 수에 비례한다.

- **PERF-BATCH-011** 갱신은 별도 패스가 맡는다. 종료되지 않았고 설정된 지평 안에서 시작하는 공연 중 `last_synced_at`이 오래된 것부터 설정된 건수만큼만 다시 읽는다. 발견만 하고 갱신하지 않으면 KOPIS에서 공연기간이 바뀌어도 반영되지 않아 `PERF-SESSION-005`가 정상 회차를 거절하거나 없어진 회차를 받아들인다.

## 5. 좌석등급·정가 파싱 요구사항

`listing.face_value`(장당 정가)는 필수이고, 정가 초과 판매는 등록 자체가 불가하다. 그 정가의 출처가 이 절이다. KOPIS는 등급별 정가를 구조화된 필드로 주지 않고 `pcseguidance` 한 문자열에 몰아 넣는다. 그래서 파싱이 필요하고, 파싱은 실패할 수 있다.

- **PERF-PRICE-001** 좌석등급과 등급별 정가는 배치가 `pcseguidance` 문자열을 파싱해서만 채운다.
  - 관리자 수기 입력 화면을 만들지 않는다. 파싱이 안 되는 공연은 판매자 직접 입력 경로로 넘긴다(PERF-PRICE-005).
- **PERF-PRICE-002** 파싱 성공은 문자열의 모든 조각이 등급명과 음이 아닌 정수 KRW 금액 쌍으로 해석되고 쌍이 하나 이상 나올 때만 성립한다.
  - 해석하지 못한 조각이 하나라도 남으면 그 공연은 파싱 실패다. 일부만 저장하면 등급 목록에 없는 등급의 티켓을 가진 판매자가 등록을 못 하거나 잘못된 등급을 고르게 된다.
  - 금액 표기의 천 단위 구분자와 `원` 표기는 제거한 뒤 정수로 변환한다. 변환 결과가 정수가 아니면 그 조각은 미해석으로 취급한다.
  - 같은 등급명이 서로 다른 금액으로 두 번 나오면 파싱 실패다. 어느 쪽이 맞는지 판정할 근거가 없다.
- **PERF-PRICE-003** 파싱 결과는 `performance` 행의 명시적 불리언 값으로 저장하며, 값이 거짓이면 그 공연의 좌석등급 행은 0건이다.
  - 판별 기준을 "등급 행이 0건인지"만으로 두지 않는 이유는, 적재 자체가 안 된 공연과 적재는 됐지만 파싱에 실패한 공연을 구분해야 하기 때문이다. 불리언 값과 등급 행 수는 항상 함께 갱신한다.
  - 재적재로 파싱 결과가 뒤집히면 이 값도 함께 뒤집는다. 실패에서 성공으로 바뀌면 등급 행이 생기고, 성공에서 실패로 바뀌면 등급 행을 0건으로 만든다.
- **PERF-PRICE-004** 파싱이 성공한 공연에서는 판매자가 좌석등급을 고르면 정가가 자동 입력되고 수정할 수 없으며, 서버는 요청에 실린 판매자 정가 값을 무시하고 저장된 등급 정가를 사용한다.
  - 화면에서 입력칸을 잠그는 것만으로는 부족하다. 클라이언트가 보낸 값을 서버가 그대로 믿으면 잠금이 의미가 없다.
  - 저장된 등급 목록에 없는 등급을 고른 요청은 값 검증 실패로 거부한다.
- **PERF-PRICE-005** 파싱이 실패한 공연에서는 판매자가 좌석등급과 정가를 직접 입력하며 둘 다 필수다.
  - 정가는 티켓에 인쇄돼 있으므로 판매자가 알고 있다.
  - 매물 등록 화면의 나머지 좌석 입력 항목과 필수·선택 구분은 `LIST` 문서가 정본이다.
- **PERF-PRICE-006** 판매자가 직접 입력한 정가에 대한 사전 검증 기능을 만들지 않는다.
  - 정가를 부풀려 적을 수 있지만, 구매자에게 정가가 그대로 보이고 티켓에도 찍혀 있어 인수 시점에 드러난다. 구매확정을 거부하고 `정가 허위` 사유로 분쟁을 제기하면 에스크로가 환불로 되돌린다. 이미 잡히는 문제에 사전 검증을 하나 더 얹지 않는다.
  - 분쟁 사유·판정·환불 경계는 `AP-ORDER-006`·`AP-ORDER-007`이 정본이며 여기서는 사전 검증을 두지 않는다는 결정만 확정한다.
- **PERF-PRICE-007** 이후 재적재로 등급 구성이나 정가가 바뀌어도 이미 등록된 `listing.face_value`는 바뀌지 않는다.
  - `face_value`는 등록 시각의 스냅샷이다. `order.price` 스냅샷과 같은 이유이며, 파싱 실패 공연에서는 판매자 입력값이 들어와야 하므로 `performance` 쪽 등급 행을 참조로 대체할 수 없다.
  - 진행 중인 주문·분쟁의 금액 판단 근거가 배치 실행 때문에 사후에 달라지면 안 된다.

## 6. 회차 요구사항

KOPIS의 `dtguidance`는 `"화~금(19:30), 토(15:00,19:00)"` 형태의 안내 문자열이다. 여기서 실제 회차 목록을 뽑으려면 요일 파서, 공연기간 전개, 그리고 공연장마다 다른 예외 회차 처리를 전부 만들어야 한다. 6주 일정에서 며칠을 먹고 결국 틀린다. 틀린 회차가 카탈로그에 박히면 판매자가 없는 회차를 고르고 구매자가 없는 회차를 기다린다. 반면 판매자는 자기 티켓의 날짜·시간을 정확히 알고 있다. 그래서 회차는 파싱하지 않고 판매자 입력으로 만든다.

- **PERF-SESSION-001** `dtguidance`를 파싱하지 않으며 배치는 어떤 회차도 생성하지 않는다.
  - `dtguidance` 문자열은 파싱하지도 저장하지도 않는다. 파싱하지 않기로 한 이상 그 문자열을 읽을 소비자가 하나도 없으므로 적재 대상 필드에서 제외했다(`PERF-BATCH-009`). 요일 파서·기간 전개·예외 회차 처리 기능도 만들지 않는다.
- **PERF-SESSION-002** 회차의 날짜와 시간은 매물 등록 시 판매자가 직접 입력한다.
  - 공연 자체는 카탈로그에서 선택하고, 회차만 직접 입력한다.
  - 매물 등록 항목 전체에서 회차가 필수라는 규정은 `LIST` 문서가 정본이다.
- **PERF-SESSION-003** `performance_session`은 (`performance_id`, `starts_at`)에 유일 제약을 두고, 회차 확보는 같은 값의 행이 있으면 재사용하고 없으면 생성한다.
  - 같은 회차를 파는 판매자가 여러 명이어도 회차 행은 하나다. 회차 행이 갈라지면 구매자 에이전트의 회차 조건과 검색 필터가 같은 공연 시각을 서로 다른 값으로 보게 된다.
- **PERF-SESSION-004** 같은 회차를 동시에 만들려는 경쟁은 유일 제약 위반을 잡아 이긴 행을 다시 조회해 재사용하며, 최종적으로 행은 정확히 하나만 남는다.
  - 애플리케이션 선점 조회만으로는 두 트랜잭션이 동시에 "없음"을 보고 둘 다 INSERT하는 경쟁을 막지 못한다. 판정은 DB 유일 제약이 하고, 애플리케이션은 위반을 잡아 재조회할 뿐이다. 별도 분산 락을 두지 않는다.
  - 재조회로 얻은 기존 회차로 매물 등록을 계속 진행하며 판매자에게 오류를 노출하지 않는다.
- **PERF-SESSION-005** 입력한 회차 시작시각은 KOPIS에서 적재한 공연기간 안에 있어야 하며, 벗어나면 매물 등록을 값 검증 실패로 거부한다.
  - 판매자 입력을 신뢰 경계로 보고 최소한의 범위 검증만 건다. 기간 밖 시각은 오타이거나 다른 공연의 티켓이다.
  - 검증은 공연기간 시작일 0시부터 종료일 24시까지를 `Asia/Seoul` 기준으로 판정한다.
  - **검증 시점은 매물 등록 순간 하나뿐이다.** 재적재가 공연기간을 좁혀(`PERF-BATCH-004`의 제자리 갱신) 이미 존재하는 회차가 새 기간 밖으로 밀려나도 그 회차와 그 회차를 지목하는 매물·주문은 아무것도 바뀌지 않는다. 회차는 어떤 카탈로그 작업으로도 삭제되지 않고(`PERF-SESSION-006`), 이 검증은 새로 들어오는 등록 요청에만 걸린다.
  - 소급 적용하지 않는 이유는 이미 체결된 주문과 진행 중인 분쟁이 그 회차를 참조하고 있고, 판매자가 손에 든 실물 티켓의 날짜는 KOPIS가 안내 기간을 수정했다고 해서 달라지지 않기 때문이다. 기간이 좁혀진 뒤의 **신규** 등록만 새 기간으로 판정한다.
- **PERF-SESSION-006** 회차는 배치도, 어떤 카탈로그 작업도 삭제하지 않는다.
  - `listing`, `order`, 그리고 구매자 에이전트의 회차 조건이 이 행을 참조한다.
  - 에이전트 만료 상한이 참조하는 "공연 마지막 회차 시작시각"은 그 공연에 대해 생성된 `performance_session.starts_at`의 최댓값이다. 따라서 판매자가 아직 등록하지 않은 회차는 그 상한에 반영되지 않는다. 만료 규칙 자체는 `AP-REG-003`이 정본이며 여기서는 그 값의 출처만 확정한다.
  - **회차가 한 건도 없는 공연에서는 이 최댓값이 존재하지 않는다.** 그 경우 "마지막 회차 시작시각"이 기여하는 상한도 존재하지 않으며, 에이전트 만료시각에는 `AP-REG-003`의 24시간 상한만 적용된다. 상한이 없다고 해서 만료시각이 무제한이 되지 않고, 반대로 상한을 0이나 현재 시각 같은 값으로 대체하지도 않는다.
  - 회차가 삭제되지 않으므로 이 최댓값은 시간이 지나며 **올라가기만 한다**. 이미 발급된 에이전트 만료시각이 나중에 상한 밖으로 밀려나는 일이 없고, 늦은 회차를 파는 판매자가 나타나면 상한이 넓어질 뿐이다.
- **PERF-SESSION-007** 입력한 회차 시작시각은 등록 요청을 처리하는 시점보다 엄격히 미래여야 하며, 이미 시작했거나 지나간 회차를 지목한 매물 등록은 값 검증 실패(422)로 거부하고 회차도 매물도 만들지 않는다.
  - `PERF-SESSION-005`의 공연기간 검증과 함께 걸리는 두 번째 범위 검증이다. 공연기간은 KOPIS가 준 넓은 구간이므로 그 안에 이미 지나간 날짜가 얼마든지 들어 있고, 기간 검증만으로는 어제 회차의 매물 등록을 막지 못한다.
  - 판정은 `Asia/Seoul` 기준 현재 시각과 `starts_at`의 비교 하나뿐이며, 여유 시간(버퍼)을 두지 않는다. 공연 시작 직전까지 파는 것은 정상 거래이고, 얼마 전부터 막을지에 대한 근거가 원본 문서에 없다.
  - **이미 존재하는 회차와 매물에는 소급하지 않는다.** 시간이 지나 과거가 된 회차 행 자체는 `PERF-SESSION-006`에 따라 그대로 남고, 그 회차를 지목한 기존 매물을 유통에서 빼는 일은 카탈로그가 아니라 매물 측 스케줄러(`LIST-STATE-008`)가 한다. 이 규칙은 새로 들어오는 등록 요청만 판정한다.

## 7. 공연 탐색 요구사항

- **PERF-BROWSE-001** 공연 목록은 구매 가능한 매물이 1건 이상인 공연만 남기도록 좁힐 수 있으며, 반환하는 공연마다 구매 가능 매물 수와 `NORMAL` 매물의 최저 공개가, `DUTCH` 매물 수, 그리고 `DUTCH` 현재가를 포함한 조회 시각의 최저 유효단가를 함께 싣는다.
  - **"구매 가능"의 판정은 검색 결과와 같다.** `SRCH-FLT-006`의 술어를 그대로 쓰며 이 문서가 다시 정의하지 않는다. 두 곳이 같은 매물을 두고 다르게 판정하면 공연 카드에 "3건"이라 적어 놓고 눌렀을 때 2건이 나온다.
  - **좁히기는 선택이며 기본값은 카탈로그 전체다.** 기본값을 "매물 있는 공연만"으로 두면 매물 등록 화면과 자동구매 조건 화면이 아직 아무도 팔지 않은 공연을 고를 수 없게 된다. `PERF-SESSION-002`는 판매자가 그런 공연에 회차를 새로 만드는 것을 전제하므로, 좁히기를 기본값으로 삼으면 첫 매물이 영원히 등록되지 않는다.
  - **공연 카드가 적는 가격은 조회 시각의 최저 유효단가다**(2026-09-23 개정). `DUTCH`의 값은 `SRCH-FLT-003`과 같은 계산식이다. 예전에는 `NORMAL` 최저가만 적었는데, 그러면 `DUTCH`만 있는 공연의 카드가 `가격 변동 중`이라고만 적어 "지금 얼마에 살 수 있나"를 답하지 못했다. 새로고침마다 값이 내려갈 수 있다는 것은 감수한다 — 검색 목록(`SRCH-FLT-003`)과 매물 카드는 이미 조회 시각의 현재가를 적고 있다.
  - 매물이 0건인 공연은 최저 유효단가가 값 없음이다.
  - **`NORMAL` 매물이 0건이고 `DUTCH`만 있는 공연은 최저가가 존재하지 않는다.** 그 자리를 0이나 정가 같은 값으로 대체하지 않고 값이 없음을 그대로 반환한다. 매물 수는 `DUTCH`를 포함한 구매 가능 매물 전체의 수이므로, 매물 수가 1 이상인데 최저가가 없는 조합은 정상이다.
- **PERF-BROWSE-002** 공연은 자기 회차를 지목하는 매물 목록을 제공하며, 그 선별과 정렬은 매물 검색과 같은 술어를 쓴다.
  - **공연은 검색 필터 항목이 아니라 진입점이다**(`SRCH-FLT-001`). 따라서 이 목록은 필터 열에 공연 항목을 더해서 얻는 것이 아니라 공연을 경로로 지목해서 얻으며, 검색 필터 집합은 닫힌 채로 남는다. 공연 선택 드롭다운을 필터에 추가하지 않는다는 결정은 그대로다.
  - 선별은 `SRCH-FLT-006`, 정렬은 `SRCH-FLT-002`와 `SRCH-FLT-003`을 그대로 따른다. 규칙을 여기 다시 적지 않는다.
  - **대상은 `listing.session_id`가 그 공연의 회차를 가리키는 매물이다.** 매물은 공연을 직접 참조하지 않으므로 공연 축은 회차를 거쳐서만 결정된다(`PERF-SESSION-003`의 회차 유일성이 이 경로를 유일하게 만든다).
  - 회차를 하나 지목해 목록을 더 좁힐 수 있다. 회차는 공연에 종속된 축이고 공연 자체가 이미 경로로 고정돼 있어, `SRCH-FLT-001`이 배제한 "공연 선택 드롭다운"에 해당하지 않는다.
  - 좌석 등급 하나를 지목해 목록을 더 좁힐 수 있고 회차와 함께 걸 수 있다. 등급 이름은 그 공연의 등급 목록에서 나오는, 회차와 같은 공연 종속 축이다. 그 밖의 좌석·수량·거래 조건은 검색이 맡는다.
- **PERF-BROWSE-003** 장르 목록은 적재된 공연에서 나오며 장르마다 공연 수를 함께 싣는다. **어느 화면도 장르 값을 코드에 적어 두지 않는다.**
  - **값을 정하는 곳은 KOPIS다.** 마켓 홈 탭이 `콘서트`·`뮤지컬`로 고정돼 있었는데 적재분에 그 두 장르가 없어서 두 탭이 언제나 빈 목록이었고, 실제로 있는 여섯 장르(`연극`·`서양음악(클래식)`·`대중음악`·`한국음악(국악)`·`복합`·`무용(서양/한국무용)`)는 고를 방법이 없었다. 허용 목록을 코드에 두면 적재된 값과 반드시 갈라진다.
  - **세는 축은 공연이다.** 검색의 장르 옵션은 매물 수를 센다(`SRCH-FLT-010`). 마켓 목록의 단위는 공연이므로(`PERF-BROWSE-001`) 여기서는 공연을 센다 — 같은 장르에 두 숫자가 다른 것이 정상이고, 그래야 각 화면에서 본 숫자가 그 화면 목록의 실제 길이와 맞는다.
  - 거래 가능한 매물이 있는 공연만 세도록 좁힐 수 있으며, 그 판정은 `PERF-BROWSE-001`과 같은 술어다. 다른 술어를 쓰면 탭에 적힌 건수와 목록의 길이가 어긋난다.
  - 장르가 없는 공연은 목록에 담지 않는다. 고를 수 없는 항목을 보여줄 이유가 없다.
- **PERF-LAST-001** 임박 공연 목록의 단위는 공연×회차이고 정렬은 회차 시작시각 오름차순이다. 타이브레이크는 회차 식별자다.
  - **가격으로 정렬하지 않는다.** 이 조항은 재발 방지다. 예전에 이 화면이 매물 검색(`SRCH-FLT-002`, 낮은가격순 전용)을 `limit=100`으로 빌려 써서, "임박한 100건"이 아니라 "제일 싼 100건"을 보여줬다. 2026-09-22 개발 환경 실측으로 10월 매물 1,303건 중 100건만 노출됐고(100번째 가격 39,000원) 97,000원 매물은 가격순 899번째라 어느 달을 골라도 나오지 않았다.
  - **매물이 아니라 회차가 단위인 이유.** 임박 공연의 뜻이 "이 회차가 곧 마감"이라, 공연으로만 묶으면 서로 다른 회차가 한 줄에 섞인다. 회차를 거치지 않고 공연만 보면 "어느 날 마감인가"를 답할 수 없다.
  - 타이브레이크에 공연 식별자를 더하지 않는다. `performance_session.id`가 테이블 기본키라 전역 유일하므로 `(시작시각, 회차 식별자)`만으로 전순서가 된다.
- **PERF-LAST-002** 구매 가능한 매물이 0건인 회차는 임박 공연 목록에서 뺀다.
  - 살 수 없는 카드를 보여줄 이유가 없다. 판정은 `PERF-LAST-005`와 같은 술어다.
- **PERF-LAST-003** 날짜 경계는 `Asia/Seoul` 기준이다. 시작 경계는 필수이고 끝 경계는 생략할 수 있으며, 생략하면 위쪽 상한이 없다.
  - 상한을 생략하는 호출자는 홈 배너다. "오늘부터 가장 가까운 것 몇 개"가 필요하므로 끝 경계를 지정할 수 없다 — 오늘 공연이 없으면 끝 경계를 오늘로 준 조회는 영원히 빈 목록을 돌려준다.
  - 경계는 날짜이고 시각이 아니다. 시작 경계 당일 이미 지난 회차도 포함한다 — 오늘 오전 공연이 오후에 목록에서 사라지면 "오늘 무엇이 있었나"를 알 수 없다.
- **PERF-LAST-004** 임박 공연 목록은 커서 페이지로 돌려주며 `limit` 기본값은 20이고 1 이상 100 이하만 받는다.
  - 규약은 `docs/api/trade-api.md` §1.3을 그대로 쓴다. 이 문서가 다시 정의하지 않는다.
  - 한 응답에 한 달을 담지 않는다. 2026-09-22 실측으로 10월은 공연×회차 1,303행이고 하루 최대 124행이다.
- **PERF-LAST-005** 회차별 구매 가능 매물 수와 `NORMAL` 최저 공개가, `DUTCH` 매물 수는 `PERF-BROWSE-001`과 같은 술어로 센다.
  - **한 공연의 회차별 매물 수 합은 그 공연의 매물 수와 같다.** 술어를 따로 쓰면 화면마다 다른 숫자가 나온다 — `PERF-BROWSE-003`이 장르 탭에서 같은 경고를 한다.
  - `NORMAL` 매물이 없으면 최저가는 값 없음이다. 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`).
- **PERF-LAST-006** 임박 공연 목록의 각 행은 `DUTCH` 현재가를 포함한 조회 시각의 최저 유효단가와, 정가 대비 가장 큰 할인율, 그 공연의 최근 24시간 조회 회원 수를 싣는다.
  - 최저 유효단가는 `PERF-BROWSE-001`과 같은 값·같은 식이다. 예전에는 이 목록이 `DUTCH` 현재가를 싣지 않아 더치만 있는 회차가 `가격 변동 중`으로 나왔다(2026-09-23 개정).
  - **화면은 같은 시각의 회차를 조회 회원 수, 같으면 할인율 순으로 늘어세운다.** 할인율만 쓰면 사람들이 가장 찾는 공연이 뒤로 밀린다 — 개발 데이터의 10월 7일 14:00 구간(29개)에서 위켄드 내한공연이 할인율 11%로 26번째였다. 금액순은 정가가 싼 소극장이 늘 앞에 와서 쓰지 않는다. 두 값 모두 조회 시각의 함수라 커서 키가 될 수 없으므로 서버 정렬(`PERF-LAST-001`)은 바꾸지 않는다.
  - 조회 회원 수의 창과 세는 방식은 인기 순위(`PERF-VIEW-002`)와 같다. 조회는 공연 단위로 남으므로(`PERF-VIEW-001`) 같은 공연의 회차는 같은 값을 받는다.
- **PERF-LAST-007** 달력 밀도는 `Asia/Seoul` 날짜별 distinct 회차 수이며, 그 값은 같은 날짜로 목록을 조회했을 때의 총 행 수와 같다. 회차가 0건인 날짜는 응답에서 생략한다.
  - **세는 축은 회차다. 매물이 아니다.** 예전에 매물 수를 세서 날짜 제목이 `3건`인데 카드는 두 장이던 결함이 있었다. 화면이 세는 것과 응답이 세는 것이 같아야 어느 쪽이 맞는지 물을 일이 없다.
  - 0건인 날짜를 실어 보내지 않는다. 달력은 0을 그리지 않으므로 클라이언트가 걸러내는 일만 늘어난다.


### 7.1 공식 구역(2026-09-23 신설)

KOPIS는 구역을 주지 않는다(§1.1). 그래서 구역은 판매자 입력이었고, 같은 자리가 `A`·`A구역`·`A 구역`으로 갈라져 올라왔다. 자동구매 구역 조건은 정확히 일치로 대조하므로(`AP-REG-009`) 한쪽 표기만 잡힌다. 공연마다 표기를 정할 수 있는 주체는 관리자뿐이라 관리자가 공식 목록을 두는 길을 연다.

- **PERF-ZONE-001** 관리자는 공연마다 공식 구역 목록을 **통째로 교체**해 저장한다. 목록은 100개 이하이고, 각 이름은 앞뒤 공백을 걷어낸 뒤 비어 있지 않고 30자 이하이며 쉼표가 없고 서로 겹치지 않아야 한다. 빈 목록은 그 공연의 구역 관리를 해제한다.
  - **저장 순서가 곧 표시 순서다.** 한 항목의 추가·삭제도 순서를 바꾸므로 항목 단위 수정 경로를 두지 않고 목록 전체를 한 번에 받는다.
  - **쉼표 금지는 `LIST-REG-004`와 같은 이유다.** 자동구매 구역 조건의 구분자라, 쉼표가 든 공식 구역을 판매자가 고르면 그 매물은 어떤 구매자도 조건으로 지목할 수 없다.
  - **30자 상한은 매물 `zone`의 입력 상한과 같다.** 공식 구역을 골랐는데 매물 등록이 길이로 거부되면 안 된다.
  - 규칙 하나라도 어긴 요청은 목록 전체를 거부하고 기존 목록을 그대로 둔다. 일부만 저장하지 않는다.
  - **목록을 바꿔도 이미 등록된 매물의 `zone`과 에이전트 조건은 바뀌지 않는다.** 공식 목록은 앞으로 등록할 매물의 선택지일 뿐 소급하지 않는다.
- **PERF-ZONE-002** 공식 구역 목록은 공개 읽기이며 관리자가 저장한 순서 그대로 돌려준다. 매물 유무와 무관하고, 등록된 목록이 없으면 빈 목록이다.
  - **`AP-REG-009`의 후보 목록과 다른 축이다.** 그쪽은 지금 올라온 매물에서 값을 긁어 세고, 이쪽은 매물이 한 건도 없는 공연에도 있다.
  - 목록이 비어 있는 것과 공연이 없는 것은 다르다. 없는 공연은 오류다.
- **PERF-ZONE-003** 매물 등록 폼은 공식 구역이 있으면 그것을 구역 선택지로 내놓고, 없으면 그 공연의 구매 가능 매물에 이미 쓰인 구역을 내놓는다. 둘 다 없거나 판매자가 "목록에 없다"고 고르면 직접 입력칸을 연다. 직접 적은 값이 목록의 값과 공백·대소문자·끝의 `구역`만 다르면 목록 값을 권한다. 서버의 구역 검증은 `LIST-REG-004` 그대로다(2026-09-25 개정).
  - **공식 목록이 이미 쓰인 구역보다 앞선다.** 이미 쓰인 구역은 먼저 올린 판매자의 표기라 갈라진 표기가 그대로 후보가 되고, 공식 목록은 그 갈라짐을 없애려고 만든 것이다.
  - **서버는 공식 목록 밖의 값을 거부하지 않는다.** 이 규칙은 화면의 선택지 규칙이며, 매물 등록·수정 API의 구역 검증은 `LIST-REG-004`가 정본이다.
  - **목록이 있어도 직접 입력을 막지 않는다.** KOPIS는 구역을 주지 않아(§1.1) 목록은 관리자 입력이거나 먼저 올린 판매자의 표기일 뿐이고, 티켓의 구역이 그 안에 없을 수 있다. 예전에는 선택지가 있으면 직접 입력칸이 사라져, 그런 판매자는 구역을 비워 올릴 수밖에 없었다.
  - **표기만 다른 값은 목록 값으로 되돌릴 길을 준다.** 공식 목록을 두는 이유가 같은 자리가 `A`·`A구역`·`a 구역`으로 갈라지는 것을 막는 것이라, 직접 입력을 열어 두면서 그 목적을 지킨다. 강제하지 않는다 — 판매자가 권유를 무시하고 적은 값도 `LIST-REG-004`를 통과하면 등록된다.
  - **이미 채워진 값이 목록에 없으면 그 값을 선택지 하나로 덧붙여 보인다.** 사진 판독(`LIST-OCR-002`)이나 기존 매물 수정에서 온 값이다. 숨기면 아무 선택지도 골라져 보이지 않는데 그 값이 그대로 제출된다. 판매자는 그 선택지를 풀어 구역을 비울 수 있다.
  - 자동구매 등록 화면의 구역 후보는 이 목록이 아니라 `AP-REG-009`의 매물 집계다.

### 7.2 포스터 이미지 전달(2026-09-23 신설)

KOPIS 원본 포스터는 한 장이 10MB를 넘기도 한다. 목록 화면이 원본을 그대로 받으면 홈 한 화면에 40장이 붙어 첫 배너까지 늦어진다. 배치는 여전히 URL 문자열만 저장하고(`PERF-BATCH-009`), 화면에 맞는 크기로 줄이는 일은 요청 경로의 프록시가 맡는다.

- **PERF-POSTER-001** 포스터는 서버 프록시를 거쳐 화면에 나간다. 프록시는 설정된 허용 호스트의 원본 URL, 정해진 폭 집합 중 하나, WebP 또는 JPEG 출력만 받으며, 그 밖의 값은 아무것도 내려받지 않고 거부한다.
  - **허용 호스트를 두는 이유는 프록시가 임의 URL을 대신 받아 주는 통로가 되지 않게 하기 위해서다.** 기본값은 KOPIS 이미지 호스트다. 사용자 정보가 든 URL, 포트를 지정한 URL, `http`·`https`가 아닌 스킴도 거부하고, 원본 서버의 리다이렉트를 따라가지 않는다.
  - **폭은 고정 집합이다.** 폭을 자유 정수로 받으면 폭마다 변형 파일이 생겨 디스크 캐시가 요청자 마음대로 늘어난다. 원본보다 넓은 폭을 요청하면 원본 폭으로 만들고 늘리지 않는다.
  - 원본 크기와 화소 수에 상한을 둔다. 넘는 원본은 `PERF-POSTER-003`의 실패로 다룬다. 화소 수는 헤더로 먼저 보고, 넘으면 전체를 디코딩하지 않는다.
  - **허용 밖 값은 값 검증 실패다**(`escrow-order-requirements.md` §1.2의 422). 주소·폭·형식을 한 번에 검사해 틀린 칸을 모두 알려 준다.
- **PERF-POSTER-002** 원본 하나는 최대 한 번 내려받고, (원본, 폭, 형식) 변형 하나는 캐시에 있는 동안 다시 만들지 않는다. 둘 다 용량 상한이 있는 디스크 캐시에 두며, 응답은 30일 공개·불변 캐시와 변하지 않는 ETag를 싣는다.
  - **같은 파일의 다른 표기는 한 원본이다.** KOPIS 포스터는 스킴(`http`·`https`)과 호스트(`www` 유무)만 다른 주소로 들어온다 — DB에 저장된 값과 화면이 보내는 값이 달랐다. 키를 만들기 전에 한 표기로 모은다. 모으지 않으면 사전 생성분(`PERF-POSTER-004`)이 화면 요청과 키가 달라 한 번도 쓰이지 않는다.
  - **디스크 캐시에는 총량 상한이 있다**(`getit.poster.max-cache-bytes`). 넘으면 오래 안 쓴 파일부터 지워 상한의 80%까지 줄이고, 방금 만든 파일은 남긴다. 익명 요청이 허용 호스트의 임의 경로 × 폭 × 형식으로 디스크를 채울 수 있기 때문이다. 지워진 변형은 다음 요청 때 다시 만든다 — 내용은 같으므로 ETag도 같다.
  - 폭별 변형이 동시에 요청돼도 큰 원본을 폭 수만큼 받지 않는다. 같은 원본과 같은 변형의 동시 생성은 한 번으로 합친다.
  - **불변 캐시가 성립하는 이유는 변형의 키가 원본 URL·폭·형식이고, 한 번 만든 변형을 다시 만들지 않기 때문이다.** 같은 URL의 원본이 바뀌어도 캐시는 갱신되지 않는다. KOPIS 포스터 URL은 파일마다 다르므로 이 한계를 받아들인다.
- **PERF-POSTER-003** 원본을 받지 못하거나 이미지로 해석하지 못하면 그 이미지 요청 하나만 실패하며, 그 URL을 싣는 카탈로그 조회는 실패하지 않는다. 이 원본 요청은 KOPIS OpenAPI 호출이 아니며 배치 호출 예산을 쓰지 않는다.
  - **`PERF-BATCH-001`의 명시적 예외다.** 그 조항은 사용자 요청 중 KOPIS 동기 호출을 막는데, 이 프록시는 요청 중에 KOPIS 이미지 호스트를 부른다. 예외로 두는 근거는 `PERF-BATCH-002`의 목적 — KOPIS 장애가 조회·등록을 실패시키지 않는 것 — 을 이 규칙이 그대로 지키기 때문이다. 이미지 호스트가 죽어도 공연 목록·상세·매물 등록은 동작하고, 깨지는 것은 그 이미지 한 장이다. 배치로 전 공연의 원본을 미리 받는 대안은 장당 최대 10MB의 원본을 전부 저장해야 해서 택하지 않았다.
  - 원본을 받지 못했거나 받은 것이 이미지로 읽히지 않으면 캐시에 아무것도 남기지 않는다. 다음 요청이 다시 시도한다. 2xx로 온 HTML 오류 페이지를 원본으로 저장하면 그 URL은 이후 모든 요청이 실패로 굳는다. 이미 저장돼 있던 깨진 원본은 한 번 실패한 뒤 지운다.
  - 화면은 프록시가 실패하면 원본 URL을, 그것도 실패하면 대체 표시를 그린다.
- **PERF-POSTER-004** 구매 가능한 매물이 있는 가장 가까운 임박 회차들의 공연 포스터 10장을 서버 기동 직후와 6시간마다, 홈 배너가 실제로 요청하는 형식·폭(JPEG 320·480·640px)으로 미리 만든다. 이 작업은 스케줄러 스레드를 붙잡지 않고, 한 장의 실패가 나머지를 막지 않는다.
  - 대상은 홈 임박 배너가 그리는 것과 같은 모집단이다(`PERF-LAST-001`·`PERF-LAST-002`). 같은 포스터를 쓰는 회차가 여럿이면 한 장으로 센다.
  - **스케줄러 스레드를 붙잡지 않는 이유.** 기본 스케줄러는 스레드 하나이고 결제 대사·매물 만료가 같은 스레드를 쓴다. 큰 원본 다운로드가 그것들을 늦추면 안 된다. 앞선 실행이 끝나지 않았으면 이번 실행은 건너뛴다.

### 7.3 공연 줄거리(2026-09-25 신설)

챗봇이 "애절한 사랑 이야기"나 "꿈이 좌절되는 연극"을 찾으려면 공연마다 줄거리가 있어야 한다. 줄거리를 어디서 가져오는지가 이 절의 핵심이다. 실측 근거는 `docs/verification/kopis-synopsis-2026-09-25.md`다.

- **PERF-SYNOP-001** 줄거리는 그 공연의 KOPIS 소개 이미지(`styurls`)를 글자 그대로 옮긴 전사본에서 정해진 규칙으로 잘라내거나 줄 단위로 골라낸 텍스트뿐이다. 줄거리가 없는 장르에서는 작품·분위기·아티스트 소개 문장과 곡목이 그 자리에 들어간다(2026-09-25 확대). 모델이 쓰거나 요약하거나 빈 곳을 채우지 않고, 다른 출처에서 가져오지 않으며, 이미지에 줄거리 구간이 없는 공연은 줄거리를 저장하지 않는다.
  - **줄거리와 소개 문구를 가른다(`synopsis_kind`, 2026-09-26).** 이야기를 옮긴 것은 `STORY`, 소개 이미지의 홍보·안내 문구를 옮긴 것은 `INTRO`다. 매물 있는 비음악 공연 중 줄거리가 없던 작품 444개의 소개 이미지를 맥 Vision OCR로 읽고 예매·할인·장소·연락처·촬영·반입 같은 안내 줄과 제작진 명단 줄을 규칙으로 지우고 문장 모양 줄을 앞에 둔 800자를 `INTRO`로 넣었다(423개, OCR 내용이 없는 1개는 문서명에 `(뮤지컬)`이 붙은 나무위키 줄거리 절). 처음에는 안내 줄을 덜 지워 앞 800자가 관람 안내나 제작진 명단으로 채워진 공연이 있었다. 모델이 쓰거나 요약하지 않은 것은 같다. 홍보 문구는 "사랑·감동·웃음"이 가득해 줄거리와 섞어 후보를 뽑으면 줄거리를 밀어내므로, 주제 후보는 두 종류를 따로 뽑는다(`SRCH-BOT-022`).
  - **KOPIS 텍스트 필드 `sty`는 쓰지 않는다.** 무작위 199건 중 9%, 뮤지컬은 2%만 채워져 있다. 줄거리는 제작사가 만든 소개 이미지 안에 그림 글자로 들어 있고, 그 이미지는 무작위 199건 전부에 1장 이상 있었다.
  - **다른 출처는 검토했고 택하지 않았다.** 서울 문화행사 API는 KOPIS 서울 공연과 2%만 이어졌고, 한국문화정보원 API는 소개 텍스트가 있는 공연이 전체의 1%에 못 미쳤다. 위키백과는 동명의 다른 문서를 돌려줬고, 예매처는 robots.txt가 일반 수집을 막는다. 모델의 웹 검색은 제목만 같은 다른 극단 공연의 줄거리를 가져왔다(「루돌프와 산타클로스」). 소개 이미지는 KOPIS 공연 식별자에 묶여 있어 다른 공연과 섞일 수 없다.
  - **전사는 글자를 옮기는 일일 뿐이다.** OCR이든 이미지를 읽는 모델이든 보이는 글자를 그대로 옮기게 하고, 무엇이 줄거리인지는 아래 제목 규칙과 원문 줄 선택이 정한다.
  - **줄거리 구간은 제목 규칙으로 자른다.** 전사본에서 `SYNOPSIS`·`시놉시스`·`줄거리`·`STORY`·`스토리` 제목 줄 다음부터 다음 제목(`CAST`·`CREATIVE`·`NOTICE`·`PROGRAM`·`넘버`·`관람 안내` 등) 전까지이며, 문장 끝맺음이 두 번 이상 있어야 줄거리로 본다 — 넘버 소개나 수상 이력 위에 붙은 `Story` 제목을 걸러내기 위해서다. 예매 상위 뮤지컬·연극 100건에서 이 규칙만으로 76건을 얻었다.
  - **줄거리가 없는 장르도 소개 문장은 있다.** 콘서트·클래식·국악의 소개 이미지에는 줄거리 대신 아티스트 소개("객석의 빈 공간마저 정교한 소리로 채워냅니다"), 곡목("베토벤 피아노 소나타 제3번"), 작품 설명이 있다. 이것도 원문 그대로 넣는다. 다만 콘서트 이미지는 예매·입장 안내가 대부분이라 규칙으로는 안내문이 섞여서, 콘서트·서커스·대중무용은 사람이 문장을 골랐다 — 51건 중 35건에 소개 문장을 남기고 안내문뿐인 16건은 비웠다.
  - **틀린 줄거리보다 없는 줄거리가 낫다.** 줄거리가 없는 공연도 제목·장르·공연장으로는 계속 찾힌다. 틀린 줄거리는 엉뚱한 공연을 추천한다.
- **PERF-SYNOP-002** 줄거리는 KOPIS 공연 식별자를 키로 한 검토된 데이터 마이그레이션으로만 카탈로그에 들어온다. 야간 배치는 줄거리를 쓰지도 지우지도 덮어쓰지도 않고, 맞는 행이 없는 키는 아무것도 바꾸지 않으며, 줄거리를 바꾸는 마이그레이션은 그 공연의 임베딩을 지운다.
  - **사람이 검토하는 경로로 두는 이유.** 줄거리 추출은 이미지 전사 → 제목 규칙 → 규칙이 놓친 구간의 원문 줄 선택으로 이뤄지고, 마지막 단계는 사람(또는 사람이 지시한 에이전트)이 원문을 읽고 고른다. 예매 상위 뮤지컬·연극 100건에서 규칙만으로 76건, 원문 줄 선택까지 95건을 얻었다. 그 결과를 마이그레이션 파일로 두면 MR에서 문장 단위로 검토되고, 개발·운영에 같은 파일이 들어간다. 행 식별자가 아니라 `kopis_id`를 키로 쓰는 이유는 두 환경의 `performance.id`가 다르기 때문이다.
  - **서버가 전사하지 않는다.** 전사를 서버 배치에 두면 이미지 한 장에 GMS 과금 수백 단위(세로 8,789px 한 장이 281)가 매일 반복될 수 있고, 규칙이 놓친 구간은 여전히 사람이 골라야 한다. 대상은 매물이 붙는 뮤지컬·연극·무용이다 — 콘서트·클래식·국악의 소개 이미지는 일정·곡목·출연자가 대부분이고(장르별 표본 43건), 그 공연들은 제목의 아티스트명으로 이미 찾힌다.
  - 줄거리를 바꾸면 이전 임베딩은 새 줄거리와 맞지 않으므로 같은 마이그레이션이 임베딩과 모델명을 비운다. 새 임베딩은 `PERF-SYNOP-003`이 만든다.
- **PERF-SYNOP-003** 애플리케이션은 줄거리가 있는 공연과, 줄거리가 없어도 `AVAILABLE` 매물이 있는 공연(장르 무관) 중 설정된 모델의 임베딩이 없는 것을 요청 경로 밖에서 실행당 설정된 건수까지 임베딩하며, 임베딩 호출이 실패한 행은 그대로 두고 다음 실행에서 다시 시도한다.
  - **음악 공연은 줄거리 없이도 임베딩한다.** 콘서트 소개 이미지는 대부분 예매·입장 안내라 사람이 골라도 소개 문장이 있는 콘서트가 32%뿐이었다. 콘서트의 분위기는 공연 소개가 아니라 아티스트의 음악 스타일이고, 아티스트는 제목과 출연진(`PERF-BATCH-009`)에 있다. 그래서 줄거리가 없으면 제목·장르·출연진을 이어 임베딩하고, 고르는 일은 재정렬 모델이 아티스트의 알려진 스타일로 한다(`SRCH-BOT-022`).
  - **다른 장르도 줄거리 없이 임베딩한다(2026-09-26 개정).** 처음에는 뮤지컬·연극은 줄거리로만 판단한다며 제외했다. 그러자 매물 있는 아동 공연 수백 개(겨울왕국·백설공주·로보카폴리)가 줄거리가 없어 조건 없는 "동화 같은 공연" 질문의 후보가 될 수 없었다. 제목만으로 내용이 드러나는 작품이 많고, 후보가 되는 것과 고르는 것은 다르다 — 고르는 일은 여전히 재정렬 모델이 근거 구절과 함께 한다.
  - 임베딩 텍스트는 제목·장르·줄거리를 이은 것이다. 설정된 모델과 이름이 다른 임베딩도 "없는 것"으로 보고 다시 만든다 — 모델을 바꾸면 전부 다시 만들어진다.
  - 실패의 처리는 `PERF-BATCH-005`·`PERF-BATCH-007`과 같다. 한 건의 실패가 실행을 멈추지 않고, 실행 중 재시도 루프를 만들지 않는다.
  - 기본 모델은 `text-embedding-3-large`다. 같은 표본에서 `text-embedding-3-small`은 상위 5건 적중 30%, large는 58%였다.
- **PERF-SYNOP-004** 임베딩은 그것을 만든 모델 이름과 함께 한 트랜잭션에서 저장되며, 줄거리가 없는 공연은 제목·장르·출연진으로 임베딩한 음악 공연일 때만 둘을 갖는다.
  - 모델 이름을 남기는 이유는 다른 모델이 만든 벡터끼리는 비교할 수 없기 때문이다. 검색은 설정된 모델과 이름이 같은 벡터만 쓴다(`SRCH-BOT-022`).

## 8. 구현 전 검증 요구사항

### 3.5 조회 기록과 인기 목록

- **PERF-VIEW-001** 로그인한 구매자가 공연 상세 또는 그 공연의 매물(티켓) 상세를 열면 그 공연의 조회를 기록하고, 같은 회원·같은 공연은 한 시간에 한 번만 센다.
  - **티켓 상세도 그 공연을 본 것이다**(2026-09-26 개정). 홈의 카드는 공연 상세를 거치지 않고 티켓 상세로 바로 간다. 공연 상세만 세면 홈에서 티켓을 본 공연이 최근 본 공연(`PERF-VIEW-004`)에 남지 않았고, 인기 순위도 가장 많이 쓰이는 진입로의 관심을 놓쳤다. 두 화면을 오가도 같은 회원·공연은 한 시간 창 안에서 한 번이고, 순위는 회원 수를 세므로(`PERF-VIEW-002`) 같은 사람이 두 화면을 본다고 무게가 늘지 않는다.
  - 새로고침으로 순위를 올릴 수 있으면 순위가 뜻을 잃는다. 한 시간 창은 같은 사람이 같은 공연을 다시 보는 것이 자연스러운 간격이면서 조작 비용은 충분히 높은 값으로 잡았다.
  - **비로그인 조회는 기록하지 않는다.** 익명 방문자를 세려면 IP나 세션 식별자를 저장해야 하고, 그 순간 개인정보 판단과 봇 판별이 따라온다. 지금 규모에서 얻는 정확도보다 비용이 크다. 그래서 이 지표는 "로그인 회원이 많이 본 공연"이며, 화면 문구도 그 이상을 약속하지 않는다.
- **PERF-VIEW-002** 인기 목록은 최근 24시간에 **조회한 회원 수** 순으로 공연을 정렬하고, **지금 거래 가능한 매물이 하나 이상 있는 공연만** 담는다.
  - **행이 아니라 사람을 센다**(2026-09-23 개정). `PERF-VIEW-001`의 한 시간 창은 "새로고침으로 순위를 올릴 수 없게" 두었지만, 그것만으로는 한 회원이 하루에 24행까지 만들 수 있어 한 사람이 24명과 같은 무게를 갖는다. 회원이 적을 때 그 한 사람이 순위를 뒤집는다. 한 회원은 몇 번을 보든 1이다.
  - 살 수 없는 공연을 1위에 두면 목록이 쓸모없다. 매물이 없어진 공연은 조회가 많아도 빠진다.
  - **"지금"은 조회 시점이다.** 회차가 이미 시작한 매물은 `LIST-STATE-008`의 스케줄러가 비활성하지만 그 반영이 틱 하나만큼 늦으므로, 순위는 그것을 기다리지 않고 조회 시점에 회차 시각을 직접 본다. 홈 더치 목록·홈 최신 목록이 같은 조건을 직접 보는 것과 같다.
  - **공급량을 인기 지표로 쓰지 않는다.** 매물이 많은 것은 안 팔려서 쌓인 것일 수도 있어 관심의 근거가 되지 않는다.
  - 시간 감쇠·전환율·급상승(z-점수) 같은 가중치는 두지 않는다. 데이터가 몇 건인 상태에서 가중치를 정하면 근거 없는 숫자가 규범이 된다. 창 하나(24시간)와 순서 하나(조회 수)로 시작하고, 쌓인 뒤에 근거를 갖고 늘린다.
- **PERF-VIEW-003** 조회 기록은 회원 식별자 외의 방문자 정보를 갖지 않으며, 인기 순위와 **본인의 최근 본 공연** 두 곳에만 쓴다.
  - 기기·IP·유입 경로를 남기지 않는다. 남기면 목적이 늘어나고, 이 기능이 필요로 하지 않는 정보다.
  - **용도가 하나에서 둘로 늘었다**(2026-09-17 개정, `PERF-VIEW-004` 신설). 원래 문안은 "인기 순위 밖에서 쓰지 않는다"였다. 최근 본 공연을 위해 같은 기록을 또 만들면 같은 사실이 두 테이블에 갈라져 적히므로, 테이블을 늘리는 대신 용도를 명시적으로 넓혔다.
  - **넓힌 범위는 본인 열람까지다.** 남의 조회 이력을 보여주거나, 회원을 가로질러 성향을 만드는 용도는 여전히 금지다.
- **PERF-VIEW-004** 최근 본 공연 목록은 본인의 조회 기록을 최근 순으로 돌려주며, 한 공연은 한 줄이다.
  - **한 시간 창 때문에 같은 공연의 행이 여럿 생긴다**(`PERF-VIEW-001`). 목록은 공연마다 가장 최근 조회 시각만 보고 한 줄로 접는다 — 같은 공연이 세 번 나오는 목록은 "최근 본" 목록이 아니다.
  - 본인 것만 본다. 다른 회원의 목록을 조회하는 경로는 만들지 않는다.
  - **회원이 목록에서 지운 공연은 빠진다**(`PERF-VIEW-008`, 2026-09-26 개정). 원래 문안은 "지우는 기능을 만들지 않는다"였다 — 기록을 지우면 인기 순위의 근거가 함께 사라지기 때문이다. 지금도 기록은 지우지 않고, 목록에서 빼는 표시만 따로 둔다.
- **PERF-VIEW-005** 인기 목록은 선택적인 장르 필터를 받는다. 장르를 주면 그 장르의 공연만 순위를 매기고, 창 길이와 포함 조건은 `PERF-VIEW-002` 그대로다. 없는 장르는 빈 목록이며 오류가 아니다.
- **PERF-VIEW-006** 인기 목록과 함께 제공하는 장르 목록은 **그 순위에 공연이 하나 이상 있는 장르만** 담으며, 창 길이와 포함 조건은 `PERF-VIEW-002` 그대로다.
  - 화면의 장르 탭이 이 목록으로 만들어진다. 조건이 다르면 **탭은 있는데 눌러도 빈 화면**이 된다. 실제로 탭이 `PERF-BROWSE-003`(거래 가능한 매물이 있는 공연 수)으로 만들어져 있었고, 매물은 있지만 24시간 안에 아무도 보지 않은 장르가 늘 빈 결과를 냈다 — 배포 기준으로 `서커스/마술`·`복합`이 그랬다.
  - 세는 단위는 **공연 수**다(`PERF-BROWSE-003`과 같다). 순위의 정렬 축인 조회한 회원 수가 아니다 — 이 목록은 순서를 만들지 않고 "무엇을 누를 수 있는가"만 말한다.
  - 건수를 화면에 적을지는 화면이 정한다. 홈 선반은 적지 않는다 — 선반이 그리는 것은 상위 몇 건이라 목록 길이와 어긋나기 때문이다.
  - 클라이언트가 전체 목록을 받아 거를 수 없다. 상한이 20건이라 상위 20건 안에 그 장르가 없으면 화면이 빈다 — 검색의 장르 필터가 서버로 내려간 것과 같은 이유다(`SRCH-FLT-010`).
- **PERF-VIEW-007** 최근 본 공연 목록은 커서 페이지다. 순서는 공연마다의 가장 최근 조회 시각, 같으면 공연 식별자이며 둘 다 내림차순이다. `limit`은 기본 20, 1~50만 받는다. `cursor` 없이 부르면 첫 페이지이고, `nextCursor`를 따라가면 본인의 조회 기록 전체에 닿으며 같은 공연이 두 번 나오지 않는다.
  - **예전에는 20건에서 끝났다**(2026-09-26 신설). `limit`만 받고 다른 쿼리는 400이라, 21번째부터는 볼 방법이 없었다. 커서의 모양은 공통 규약(`trade-api.md` §1.3)을 따른다.
  - **커서는 접은 뒤의 시각에 건다.** 같은 공연의 옛 행(`PERF-VIEW-001`의 한 시간 창)으로 자르면, 최근에 다시 본 공연이 뒤 페이지에서 옛 시각으로 한 번 더 나온다.
  - 페이지를 넘기는 사이에 다시 본 공연은 맨 앞으로 올라가므로 이미 지나온 페이지에 속하게 된다. 그 공연은 이번 순회에서 다시 나오지 않으며, 처음부터 다시 받으면 맨 위에 있다.
  - 상한이 공통 규약(100)보다 작은 50인 것은 줄마다 매물 집계와 찜 여부를 붙이기 때문이다. 그 너머는 커서가 맡는다.
- **PERF-VIEW-008** 회원은 최근 본 목록에서 공연을 하나씩 또는 전부 지울 수 있다. 조회 기록은 지우지 않으므로 인기 순위는 바뀌지 않으며, 지운 공연을 다시 보면 목록에 다시 나온다.
  - **지우는 것은 목록의 표시이지 기록이 아니다**(2026-09-26 신설). 조회 기록은 인기 순위의 근거라(`PERF-VIEW-002`) 열람 쪽에서 지우면 집계가 함께 바뀐다. 그래서 회원·공연마다 "목록에서 뺐다"는 표시를 따로 남기고, 목록은 그 공연을 페이지를 자르기 **전에** 뺀다 — 커서(`PERF-VIEW-007`)는 그대로 조회 시각에 걸리므로 순회 중에 지워도 겹치거나 건너뛰는 공연이 없다.
  - **다시 보면 돌아온다.** 판정은 조회 시각이 아니라 표시의 유무다. 한 시간 창(`PERF-VIEW-001`) 안의 재조회는 조회 행을 만들지 않아서, "지운 뒤에 본 시각이 있는가"로 판정하면 지운 직후 다시 본 공연이 돌아오지 않는다. 조회 요청이 오면 창 판정보다 먼저 그 공연의 표시를 지운다. 조회 행 규칙은 그대로다.
  - 전체 지우기는 그 순간까지 본 공연 모두에 표시를 남긴다. 그 뒤에 처음 본 공연은 목록에 나온다.
  - 본 적이 없는 공연(없는 공연 포함)을 지워도 성공이다. 목록에 없다는 결과가 요청과 같다.

### 3.6 찜(관심 공연)

- **PERF-WISH-001** 찜은 회원별·공연별로 하나이며, 같은 공연을 두 번 찜해도 행은 하나다.
  - **단위는 공연이다. 매물이 아니다.** 매물은 팔리면 사라지므로 매물을 찜하면 목록이 저절로 비고, 메인 목록이 공연 단위인데(`PERF-BROWSE-001`) 찜만 매물 단위면 "메인에 없는 것이 찜에 있다"는 어긋남이 그대로 남는다.
  - 해제는 같은 자리에서 한다. 상태를 토글하는 것이지 새 자원을 만드는 것이 아니므로 멱등하다 — 이미 찜한 공연을 또 찜해도 성공이고 행은 늘지 않는다.
- **PERF-WISH-002** 찜 목록은 공연 목록과 **같은** 구매 가능 매물 수와 최저가를 싣는다.
  - 두 화면이 같은 공연을 두고 다른 숫자를 보이면 어느 쪽이 맞는지 알 수 없다. 판정은 `PERF-BROWSE-001`을 그대로 쓰고 이 문서가 다시 정의하지 않는다.
  - 최저가가 없는 공연이 목록에 있는 것은 정상이다(`DUTCH`만 남은 경우).
- **PERF-WISH-003** 매물이 없어져도 찜은 남고, 공연 기간이 끝난 공연은 행을 지우지 않고 목록에서만 뺀다.
  - 매물이 0건인 공연을 목록에서 빼면 "찜했는데 사라졌다"가 된다. 찜의 뜻은 "이 공연이 올라오면 살 생각이 있다"이므로 매물 유무와 무관하게 남는다 — 인기 목록이 매물 없는 공연을 빼는 것과 의도가 반대다(`PERF-VIEW-002`).
  - 끝난 공연은 다시 살 수 없어 목록에 둘 이유가 없다. 다만 행을 지우지는 않는다 — 배치가 공연 기간을 다시 읽어 고칠 수 있고(`PERF-BATCH-011`), 사용자가 지우지 않은 것을 서버가 지우면 되돌릴 수 없다.
- **PERF-WISH-004** 찜 목록은 커서 페이지다. 순서는 찜한 시각, 같으면 찜 식별자이며 둘 다 내림차순이다. `limit`은 기본 20, 1~50만 받는다. `cursor` 없이 부르면 첫 페이지이고, `PERF-WISH-003`이 빼는 공연은 **페이지를 자르기 전에** 빼므로 마지막 페이지가 아니면 페이지가 짧아지지 않는다.
  - **예전에는 20건에서 끝났다**(2026-09-26 신설). 한 번에 한 페이지만 주던 때는 행을 자른 뒤 끝난 공연을 걸러도 됐지만, 이어 받게 되면 끝난 공연이 많은 페이지가 비어 "더 있다"면서 아무것도 보이지 않는다.
  - 상한 50의 근거는 `PERF-VIEW-007`과 같다.

- **PERF-VERIFY-001** 구현 착수 전에 발급받은 API 키로 KOPIS 응답 필드명(`pcseguidance`, `dtguidance`, `seatscale`)을 실제 호출로 확인하며, 이름이 다르면 필드 매핑만 고치고 적재 경계는 바꾸지 않는다.
  - 확인 요청은 `curl "http://kopis.or.kr/openApi/restful/pblprfr/PF251017?service=YOUR_KEY"`이다.
  - 필드명이 달라도 "매일 배치 적재", "회차는 판매자 입력", "정가는 문자열 파싱"이라는 세 결정은 유지한다. 이 결정들은 필드 이름이 아니라 호출 제한과 문자열 구조에서 나온 것이기 때문이다.
  - 등급·정가에 해당하는 필드가 아예 없다는 것이 확인되면 파싱 실패로 적재하고 전 공연이 PERF-PRICE-005의 판매자 직접 입력 경로를 쓴다.
- **PERF-VERIFY-002** `seatscale`은 공연장 총 객석수 참고값으로만 저장하며, 좌석 선택·잔여좌석·연석 판정 등 어떤 기능의 근거로도 사용하지 않는다.
  - 총 객석수 하나로는 좌석을 특정할 수 없다. 층·구역·열·좌석번호와 연석 보증은 전부 판매자 입력과 판매자 보증이며 그 규칙은 `LIST` 문서가 정본이다.

## 9. 인수 조건

매니페스트의 모든 ID에 `AC-<ID>` 한 행이 대응한다.

| ID | Given | When | Then |
|---|---|---|---|
| AC-PERF-BATCH-001 | KOPIS 적재가 한 번 완료된 상태 | 공연 목록·상세·매물 등록 화면을 각각 호출 | 세 화면 모두 정상 응답, 요청 처리 중 KOPIS 호출 0회, KOPIS 호출은 야간 배치 실행에서만 발생 |
| AC-PERF-BATCH-002 | 이미 적재된 공연 100건이 있고 KOPIS가 전부 오류를 반환 | 야간 배치 실행 후 공연 조회와 매물 등록을 수행 | 조회와 등록 모두 성공, `performance` 행 100건 불변, 배치 실행 기록에 전체 실패가 남고 별도 사용자 오류 없음 |
| AC-PERF-BATCH-003 | 일일 호출 한도가 남은 처리 대상보다 작은 상태 | 야간 배치 실행 | 한도 소진 시점에 정상 종료로 기록, 그때까지 적재된 공연은 커밋 유지, 미처리 대상은 다음 실행에서 처리 |
| AC-PERF-BATCH-004 | 이미 적재된 공연 1건과 같은 식별자를 담은 새 응답 | 같은 식별자로 적재를 두 번 수행(두 번째는 발견 패스가 아니라 갱신 경로로 들어온다 — `PERF-BATCH-010`) | `performance` 행 수 불변, 두 번째 적재 후 필드값이 최신 응답과 일치, 중복 행 0건, 등급 행도 최종 상태가 문자열과 일치 |
| AC-PERF-BATCH-005 | 공연 3건 중 두 번째 응답의 필수 필드가 누락 | 야간 배치 실행 | 1·3번 공연은 갱신 커밋, 2번 공연은 기존 저장값 그대로 유지되고 부분 갱신 0건, 실행은 3번까지 계속 진행 |
| AC-PERF-BATCH-006 | 성공 2건과 실패 1건이 섞인 실행, 그리고 목록 조회가 예외로 끊긴 실행 | 배치 종료 | 앞 실행은 시작·종료 시각과 시도 3·건너뜀 1 건수, 실패 공연 식별자와 분류된 사유가 남음. 뒤 실행은 중단 사유가 남고 그 사유 문자열에 서비스 키가 포함되지 않음 |
| AC-PERF-BATCH-007 | 직전 실행에서 건너뛴 공연 1건 | 다음 야간 실행 전까지 대기 | 실행 중 재시도로 발생한 KOPIS 호출 0회, 다음 야간 실행에서 해당 공연을 다시 시도 |
| AC-PERF-BATCH-008 | 매물과 회차가 달린 공연이 KOPIS 응답에서 사라짐 | 야간 배치 실행 | `performance` 행 유지, 삭제·숨김 플래그 변경 0건, 해당 공연의 기존 매물과 주문 조회가 정상 동작 |
| AC-PERF-BATCH-009 | KOPIS가 공연명·기간·장르·포스터 URL·공연장명·출연진·관람연령(`만 7세 이상`)·`seatscale`과 `pcseguidance`·`dtguidance`를 함께 반환 | 야간 배치 실행 | 앞의 여섯 값과 출연진·`seatscale`이 저장되고 관람연령은 `min_age_months = 84`로 저장되며 등급·정가는 `pcseguidance` 파싱 결과로 저장, 포스터는 URL 문자열만 저장되고 이미지 다운로드 0회, `dtguidance`를 담은 컬럼이 스키마에 없어 저장 0건이고 파싱 호출 0회, 회차 행 생성 0건 |
| AC-PERF-BATCH-010 | 카탈로그에 이미 적재된 공연 2건과 KOPIS 목록에만 있는 신규 공연 1건 | 야간 배치 실행 | 상세 호출은 신규 1건에만 발생하고 기존 2건에 대한 상세·공연시설 호출 0회, `performance` 행 3건, 기존 2건의 저장값 불변 |
| AC-PERF-BATCH-011 | 종료되지 않았고 지평 안에서 시작하는 공연이 상한보다 많은 상태 | 야간 배치 실행 | 갱신 대상 상세 호출이 상한을 넘지 않고, 호출 대상은 `last_synced_at`이 오래된 것부터이며, 종료된 공연과 지평 밖 공연에 대한 호출 0회 |
| AC-PERF-PRICE-001 | 좌석등급 행이 0건인 공연 | 관리자와 판매자가 등급·정가를 카탈로그에 직접 넣으려 시도 | 카탈로그 등급 직접 입력 기능이 없으므로 404, 등급 행 0건 유지, 등급·정가는 배치 파싱으로만 생성됨 |
| AC-PERF-PRICE-002 | 전부 해석 가능한 문자열, 미해석 조각이 남는 문자열, 같은 등급명이 다른 금액으로 두 번 나오는 문자열 | 각각 파싱 | 첫 번째만 파싱 성공으로 등급 행 생성, 나머지 두 건은 파싱 실패로 등급 행 0건, 금액은 음이 아닌 정수 KRW |
| AC-PERF-PRICE-003 | 아직 적재되지 않은 공연, 파싱 성공 공연, 파싱 실패 공연 | 각 공연의 파싱 상태를 판별 | 미적재는 `performance` 행 자체가 없고, 성공은 불리언 참과 등급 행 1건 이상, 실패는 불리언 거짓과 등급 행 0건으로 세 경우가 구분됨 |
| AC-PERF-PRICE-004 | 등급 `VIP` 정가 132,000원이 저장된 파싱 성공 공연 | 판매자가 `VIP`를 고르고 정가 200,000원을 실어 매물 등록을 요청 | 저장된 `listing.face_value`가 132,000원, 요청 값 무시, 저장 목록에 없는 등급을 고른 요청은 422 값 검증 실패이고 매물 미생성 |
| AC-PERF-PRICE-005 | 파싱 실패 공연 | 판매자가 좌석등급 또는 정가 없이 매물 등록을 요청하고, 이어서 둘 다 채워 재요청 | 누락 요청은 422 값 검증 실패이고 매물 미생성, 둘 다 채운 요청은 입력값 그대로 저장되어 등록 성공 |
| AC-PERF-PRICE-006 | 파싱 실패 공연에 실제보다 높은 정가를 적은 매물 | 매물 등록과 이후 인수·분쟁 진행 | 등록 단계의 사전 검증 거부 0건이고 등록 성공, 정가는 구매자 화면에 그대로 노출, 인수 후 `정가 허위` 사유 분쟁으로만 되돌려짐 |
| AC-PERF-PRICE-007 | 등급 `VIP` 정가 132,000원으로 등록된 매물 1건 | 재적재로 같은 등급 정가가 150,000원으로 변경 | `listing.face_value` 132,000원 불변, `performance` 쪽 등급 정가만 150,000원으로 갱신, 이후 신규 등록만 새 값 자동 입력 |
| AC-PERF-SESSION-001 | `dtguidance` 문자열을 포함한 KOPIS 응답 | 야간 배치 실행 | `performance_session` 생성 0건, 요일 파서 호출 0회, `dtguidance` 저장 0건(해당 컬럼 자체가 없음), `PERF-BATCH-009`의 적재 대상 필드만 적재됨 |
| AC-PERF-SESSION-002 | 회차 행이 0건인 적재 완료 공연 | 판매자가 공연을 고르고 날짜·시간을 입력해 매물 등록 | 입력한 시각으로 회차 1건 생성, 매물이 그 회차를 참조, 회차 목록을 KOPIS에서 받아오는 호출 0회 |
| AC-PERF-SESSION-003 | 특정 공연·시각의 회차가 이미 1건 존재 | 다른 판매자가 같은 공연·같은 시각으로 매물 등록 | 회차 신규 생성 0건, 기존 회차 재사용, 회차 행 총 1건, 다른 시각 입력은 새 회차 1건 생성 |
| AC-PERF-SESSION-004 | 같은 공연·같은 시각으로 동시에 도착한 매물 등록 요청 두 건 | 두 요청이 동시에 회차 확보를 수행 | 유일 제약으로 한쪽 INSERT만 성공하고 진 쪽은 위반을 잡아 기존 행을 재조회해 재사용, 회차 행 총 1건, 두 매물 모두 등록 성공하고 판매자에게 오류 미노출 |
| AC-PERF-SESSION-005 | 공연기간이 2026-09-01부터 2026-09-30인 공연과 그 공연의 2026-09-25 19:30 회차·매물 1건 | 판매자가 2026-10-05 19:30 회차로 매물 등록을 요청하고, 이어서 2026-09-15 19:30으로 재요청하고, 이후 재적재로 공연기간이 2026-09-01~2026-09-20으로 좁혀진 뒤 다시 2026-09-25 19:30으로 등록을 요청 | 기간 밖 요청은 422 값 검증 실패이고 회차·매물 미생성, 기간 안 요청은 회차 생성과 등록 성공. 기간이 좁혀진 뒤에도 기존 2026-09-25 회차와 그 매물은 삭제·비활성 0건으로 그대로 유지되고, 좁혀진 기간 밖이 된 그 시각으로의 **신규** 등록 요청만 422로 거절됨 |
| AC-PERF-SESSION-006 | 매물과 주문이 달린 회차 1건, 공연 A에 회차 2건이 존재, 그리고 회차가 0건인 공연 B | 야간 배치 실행과 카탈로그 갱신 수행 후 두 공연의 만료 상한 입력값을 계산 | 회차 삭제 0건, 공연 A의 마지막 회차 시작시각은 두 회차의 `starts_at` 최댓값으로 계산됨. 공연 B는 최댓값이 존재하지 않아 회차 기반 상한이 계산되지 않고 `AP-REG-003`의 24시간 상한만 적용되며, 0이나 현재 시각 같은 대체값을 쓰지 않음 |
| AC-PERF-SESSION-007 | 공연기간이 2026-08-01부터 2026-09-30인 공연과 현재 시각 2026-08-27 10:00 | 판매자가 2026-08-20 19:30 회차, 2026-08-27 09:59 회차, 2026-08-27 19:30 회차로 각각 매물 등록을 요청 | 앞 두 요청은 422이고 `performance_session`·`listing` 생성 0건, 세 번째 요청만 성공. 세 시각 모두 공연기간 안이므로 `PERF-SESSION-005`만으로는 걸러지지 않음이 함께 확인됨 |
| AC-PERF-BROWSE-001 | 구매 가능 매물이 `NORMAL` 2건(공개가 40,000원·55,000원)과 `DUTCH` 1건인 공연 A, 매물이 0건인 공연 B, `DUTCH` 1건만 있는 공연 C | 공연 목록을 기본값으로 한 번, 매물 있는 공연만으로 좁혀 한 번 조회 | 기본 조회에는 A·B·C가 모두 나오고 좁힌 조회에는 A·C만 나온다. A는 매물 수 3건·`NORMAL` 최저가 40,000원·더치 1건이고, C는 매물 수 1건·더치 1건이며 `NORMAL` 최저가는 값 없음으로 반환되어 0이나 정가로 대체되지 않는다. 최저 유효단가는 A가 40,000원과 더치 현재가 중 작은 값, C가 더치 현재가이고 B는 값 없음이다 |
| AC-PERF-BROWSE-002 | 공연 A의 회차 2건에 걸린 `AVAILABLE` 매물 3건(계산 현재가 25,000원인 `DUTCH` 1건과 공개가 30,000원·50,000원인 `NORMAL` 2건)과 `SOLD` 매물 1건, 그리고 공연 B의 매물 2건 | 공연 A의 매물 목록을 조회하고, 이어서 공연 A의 회차 하나를 지목해 다시 조회 | 첫 조회는 공연 A의 회차를 지목한 `AVAILABLE` 매물 3건만 반환하고 `SOLD` 매물과 공연 B의 매물은 0건이며, 순서는 더치 25,000원·30,000원·50,000원으로 더치가 저장값이 아니라 조회 시각 계산값으로 맨 앞에 온다. 회차를 지목한 조회는 그 회차의 매물만 남기고 같은 선별·정렬 술어를 그대로 쓴다. 좌석 등급을 지목한 조회는 그 등급의 매물만 같은 술어로 남기고, 회차와 함께 지목하면 둘 다 만족하는 매물만 남으며, 매물이 없는 등급은 오류가 아니라 0건이다 |
| AC-PERF-VERIFY-001 | 발급된 KOPIS API 키 | 구현 착수 전 실제 응답으로 필드명을 확인 | 세 필드명 확인 결과가 기록되고, 이름이 다르면 매핑만 수정하며 매일 배치·판매자 회차 입력·문자열 정가 파싱 세 결정은 불변, 등급·정가 필드 부재 시 전 공연이 파싱 실패로 적재됨 |
| AC-PERF-BROWSE-003 | `연극` 공연 3건(그중 1건만 거래 가능한 매물 보유), `대중음악` 공연 1건(매물 보유), 장르가 빈 공연 1건 | 거래 가능한 공연만 세도록 장르 목록을 조회한다 | 두 줄이며 `연극 1`·`대중음악 1`이다. 장르가 빈 공연은 담기지 않고, 각 장르를 골라 목록을 조회하면 그 건수와 목록 길이가 같다 |
| AC-PERF-VIEW-001 | 회원 A가 공연 7의 상세를 09:00에 열고, 09:30에 공연 7의 매물 상세를 열고, 10:10에 공연 7의 다른 매물 상세를 연다 | 서버가 조회를 기록한다 | `performance_view` 행은 2건이다(09:00·10:10). 매물 상세도 공연 7의 조회로 남는다. 09:30 요청은 한 시간 창 안이라 새 행을 만들지 않는다 |
| AC-PERF-VIEW-002 | 최근 24시간에 공연 7을 40명이·공연 8을 90명이 보았고 공연 8에는 거래 가능한 매물이 없다. 공연 7을 본 회원 하나는 세 번 보았다 | 구매자가 인기 목록을 조회한다 | 공연 7이 목록에 있고 공연 8은 없다. 조회한 회원이 더 많아도 살 수 없는 공연은 담기지 않는다. 공연 7의 수치는 42가 아니라 40이다 — 세 번 본 회원도 1로 센다 |
| AC-PERF-VIEW-003 | 조회 기록 테이블을 확인한다 | 저장된 컬럼을 확인한다 | 회원 식별자·공연 식별자·시각뿐이며 IP·기기·유입 경로 컬럼이 없다 |
| AC-PERF-VIEW-004 | 회원 A가 공연 7을 09:00과 10:10에, 공연 8을 09:40에 열었다 | A가 최근 본 공연을 조회한다 | 두 줄이며 순서는 공연 7·공연 8이다. 공연 7의 행이 둘이어도 목록에는 한 줄이고, 회원 B의 조회는 담기지 않는다 |
| AC-PERF-VIEW-005 | 최근 24시간에 뮤지컬 공연 11을 30명이·연극 공연 12를 90명이 보았고 둘 다 거래 가능한 매물이 있다 | 구매자가 장르를 뮤지컬로 지정해 인기 목록을 조회한다 | 공연 11만 목록에 있다. 조회한 회원이 더 많아도 다른 장르는 담기지 않는다 |
| AC-PERF-VIEW-006 | 뮤지컬 공연 11에는 거래 가능한 매물과 최근 24시간 조회가 있고, 연극 공연 12에는 거래 가능한 매물이 있지만 24시간 안에 조회가 없다 | 구매자가 인기 목록의 장르 목록을 조회한다 | `뮤지컬`만 담기고 공연 수는 1이다. `연극`은 담기지 않는다 — 그 장르를 인기 목록에 넣으면 빈 목록이 나오기 때문이다 |
| AC-PERF-VIEW-007 | 회원 A가 공연 7을 05:00과 01:00에, 공연 9와 공연 8을 둘 다 03:00:00.123456에 열었다 | A가 `limit=1`로 최근 본 공연을 조회하고 `nextCursor`를 따라 두 번 더 조회한 뒤, `cursor` 없이 한 번 더 조회한다 | 세 페이지가 차례로 공연 7·공연 9·공연 8이고 마지막 페이지만 `hasNext = false`·`nextCursor = null`이다. 공연 7은 01:00 행이 있어도 뒤 페이지에 다시 나오지 않는다. `cursor` 없는 조회는 세 줄을 한 페이지로 돌려준다 |
| AC-PERF-VIEW-008 | 회원 A가 공연 7을 09:30에, 공연 8을 09:40에 열었고 회원 B도 공연 7을 열었다 | A가 10:00에 공연 8을 목록에서 지우고, 10:05에 전체를 지운 뒤, 10:10에 공연 7을 다시 연다 | 공연 8을 지운 뒤 A의 목록은 공연 7 한 줄이고, 전체를 지운 뒤에는 빈 목록이다. 그동안 `performance_view` 행은 3건 그대로이고 인기 목록의 수치도 그대로이며 B의 목록은 바뀌지 않는다. 10:10 조회는 한 시간 창 안이라 조회 행을 만들지 않지만 공연 7이 목록에 다시 나오고, 공연 8은 나오지 않는다 |
| AC-PERF-WISH-001 | 회원 A와 공연 7 | A가 공연 7을 두 번 찜하고 한 번 해제한다 | 두 번째 찜에서도 성공 응답이고 행은 1건이며, 해제 뒤 0건이다 |
| AC-PERF-WISH-002 | 찜한 공연 7에 거래 가능한 `NORMAL` 매물 3건(최저 36,000원)과 `DUTCH` 1건 | A가 찜 목록을 조회한다 | 매물 수는 4, 최저가는 36,000원이다 — 공연 목록이 같은 공연에 대해 내는 값과 같다 |
| AC-PERF-WISH-003 | 찜한 공연 7의 매물이 모두 팔리고, 찜한 공연 8의 공연 기간이 어제 끝났다 | A가 찜 목록을 조회한다 | 공연 7은 매물 수 0으로 목록에 있고, 공연 8은 목록에 없으며 두 찜 행 모두 삭제되지 않았다 |
| AC-PERF-WISH-004 | A가 공연 7과 공연 8을 같은 시각에(공연 8을 나중에) 찜했고, 그 뒤에 기간이 끝난 공연 9를 찜했다 | A가 `limit=1`로 찜 목록을 조회하고 `nextCursor`로 한 번 더 조회한다 | 첫 페이지는 공연 8 한 줄에 `hasNext = true`이고 — 공연 9가 가장 최근이지만 빈 페이지가 되지 않는다 — 둘째 페이지는 공연 7에 `hasNext = false`다. `limit=2`로 부르면 두 줄에 `hasNext = false`다 |
| AC-PERF-VERIFY-002 | `seatscale` 값이 적재된 공연장 | 좌석 선택·잔여좌석·연석 판정 화면을 조회 | `seatscale`을 근거로 하는 좌석 관련 기능 0건, 좌석 정보는 전부 판매자 입력값으로만 표시됨 |
| AC-PERF-LAST-001 | 회차 A(2026-10-07 14:00), B(2026-10-05 19:00), C(2026-10-07 14:00, A보다 큰 식별자)가 각각 구매 가능 매물 1건씩 보유하고 A의 매물이 97,000원·B가 20,000원 | `from=2026-10-01`, `to=2026-10-31`로 목록 조회 | B, A, C 순으로 나온다. 가격이 가장 높은 A가 B 다음에 오며 가격은 순서에 영향을 주지 않는다 |
| AC-PERF-LAST-002 | 회차 A는 구매 가능 매물 1건, 회차 B는 매물 0건, 회차 C는 `status`가 `AVAILABLE`이 아닌 매물만 1건 | 세 회차를 모두 포함하는 범위로 목록 조회 | A만 나온다. B와 C는 빠진다 |
| AC-PERF-LAST-003 | 2026-10-07 02:00(KST) 회차 A와 2026-10-07 23:00(KST) 회차 B가 각각 구매 가능 매물 보유 | `from=2026-10-07`·`to=2026-10-07`로 한 번, `from=2026-10-07`만 주고 한 번 조회 | 두 조회 모두 A와 B를 담는다. 끝 경계를 생략한 조회는 2026-10-07 이후 회차도 함께 담는다 |
| AC-PERF-LAST-004 | 구매 가능 매물을 가진 회차 3건 | `limit=2`로 조회한 뒤 받은 커서로 다음 페이지를 조회. 이어서 `limit=0`, `limit=101`, `limit=a`로 각각 조회 | 첫 페이지 2건·`hasNext` 참, 둘째 페이지 1건·`hasNext` 거짓이며 세 회차가 겹치거나 빠지지 않는다. `limit` 세 값은 모두 422이고 코드는 `VALIDATION_FAILED`다 |
| AC-PERF-LAST-005 | 공연 P의 회차 A에 `NORMAL` 2건(40,000원·55,000원)과 `DUTCH` 1건, 회차 B에 `DUTCH` 1건만 | 목록을 조회하고 같은 공연을 공연 목록에서도 조회 | A는 매물 3건·최저가 40,000원·더치 1건, B는 매물 1건·더치 1건이며 최저가는 값 없음이다. A와 B의 매물 수 합 4는 공연 목록이 P에 싣는 매물 수와 같다 |
| AC-PERF-LAST-006 | 회차 A에 `NORMAL` 40,000원 1건과 조회 시각 현재가 25,000원인 `DUTCH` 1건(정가 150,000원), 회차 B에 같은 `DUTCH` 1건만. 별도로 공연 P를 회원 X가 1시간 전·3시간 전, 회원 Y가 2시간 전에 조회했고 공연 Q는 Y가 25시간 전에만 조회 | 목록 조회 | A는 최저가 25,000원·`NORMAL` 최저가 40,000원·최대 할인율 83%이고, B는 `NORMAL` 최저가가 값 없음이며 최저가 25,000원이다. P의 회차는 조회 회원 수 2, Q의 회차는 0이다 |
| AC-PERF-LAST-007 | 2026-10-05에 회차 1건, 2026-10-07에 회차 2건, 2026-10-06에 회차 0건. 모두 구매 가능 매물 보유 | `from=2026-10-01`·`to=2026-10-31`로 달력 조회, 이어 `from=2026-10-07`·`to=2026-10-07`로 목록 조회 | 달력은 10-05가 1, 10-07이 2이고 10-06은 배열에 없다. 10-07 목록의 총 행 수는 달력이 적은 2와 같다 |
| AC-PERF-ZONE-001 | 공식 구역이 없는 공연 403과 `ADMIN` 토큰 | `[" R석 ", "S석", "VIP석"]`을 저장하고, 이어서 `["A,B"]`·`["A", "A"]`·`[""]`·31자 이름 하나·이름 101개·본문 `{}`를 각각 저장하고, 마지막으로 `[]`를 저장한다. `USER` 토큰으로도 한 번 저장한다 | 첫 저장은 200이고 `R석`·`S석`·`VIP석`이 그 순서로 저장된다. 이어진 여섯 요청은 모두 422 `VALIDATION_FAILED`이고 `fieldErrors[].code`가 차례로 `COMMA`·`DUPLICATE`·`BLANK`·`TOO_LONG`·`TOO_MANY`·`REQUIRED`이며 저장된 세 행은 그대로다. `[]` 저장 뒤 행은 0건이다. `USER` 요청은 403이고 행이 바뀌지 않는다. 어느 저장도 기존 매물의 `zone`을 바꾸지 않는다 |
| AC-PERF-ZONE-002 | 매물이 0건이고 공식 구역 `R석`(순서 0)·`S석`(1)·`VIP석`(2)이 저장된 공연 403, 공식 구역이 없는 공연 404, 존재하지 않는 공연 999 | 비로그인으로 세 공연의 공식 구역을 조회한다 | 403은 200이고 `zones`가 `R석`·`S석`·`VIP석` 순서다. 404는 200이고 `zones`가 `[]`다. 999는 404 `PERFORMANCE_NOT_FOUND`다 |
| AC-PERF-ZONE-003 | 공연 A는 공식 구역 `가`·`나`와 `zone = A구역`인 구매 가능 매물 1건, 공연 B는 공식 구역 없이 같은 매물 1건, 공연 C는 둘 다 없음 | 판매자가 세 공연으로 각각 매물 등록 폼을 열고, 공연 A에서 `목록에 없어요`를 골라 `가 구역`을 적은 뒤 다시 `다`를 적어 등록하고, 이어서 공연 A에 `zone = 라`로 등록 API를 직접 호출한다 | A는 `가`·`나` 두 선택지와 `목록에 없어요`가 있다. `가 구역`을 적으면 목록의 `가`를 권하고, `다`는 권유 없이 그대로 등록된다. B는 `A구역 (1개)` 선택지와 `목록에 없어요`가 있다. C는 처음부터 직접 입력칸이 열린다. `zone = 라` 요청은 `LIST-REG-004` 검증만 받아 등록된다 |
| AC-PERF-POSTER-001 | 허용 호스트가 `www.kopis.or.kr`·`kopis.or.kr`이고 캐시가 빈 상태 | `url=https://images.example.com/a.png`, `url=https://www.kopis.or.kr:8443/a.png`, 허용 호스트 URL에 `width=100`, 허용 호스트 URL에 `format=png`로 각각 요청하고, 허용 밖 호스트·폭·형식을 한 요청에 모아 보낸다 | 모든 요청이 422 `VALIDATION_FAILED`이고 마지막 요청의 `fieldErrors`에 `url`·`width`·`format` 셋이 다 있다. 원본 다운로드 0회, 캐시 파일 0건이다 |
| AC-PERF-POSTER-002 | 캐시가 빈 상태의 KOPIS 포스터 URL 하나 | 같은 URL로 `width=320`과 `width=640` WebP를 동시에 요청하고, 같은 두 요청을 다시 보내고, 받은 ETag를 `If-None-Match`에 실어 한 번 더 요청한다 | 원본 다운로드는 1회, 변형 파일은 2개다. 응답은 `Cache-Control: max-age=2592000, public, immutable`과 ETag를 싣는다. 두 번째 요청 쌍은 다운로드 0회이고 같은 ETag다. `If-None-Match` 요청은 304다. 같은 파일을 `https://kopis.or.kr/…`와 `http://www.kopis.or.kr/…`로 요청해도 원본 다운로드는 1회이고 ETag가 같다. 캐시 상한을 원본 두 장 반 크기로 두고 서로 다른 포스터 일곱 장을 요청하면, 캐시 총량이 상한 아래로 돌아오고 가장 먼저 만든 변형이 지워지며 마지막 변형은 남는다 |
| AC-PERF-POSTER-003 | `poster_url`이 가리키는 원본 서버가 404를 돌려주는 공연 | 그 URL로 포스터를 요청하고, 이어서 같은 공연의 상세와 목록을 조회한다 | 포스터 요청만 실패하고 캐시 파일 0건이다. 상세와 목록은 200이고 `posterUrl`이 저장값 그대로다. 배치 호출 예산은 소모되지 않는다. 원본 서버가 200과 HTML 오류 페이지를 돌려주면 그 요청은 502이고 캐시 파일 0건이며, 원본이 정상 이미지로 돌아온 뒤의 요청은 다시 내려받아 성공한다 |
| AC-PERF-POSTER-004 | 구매 가능 매물이 있는 임박 회차 12개, 그중 두 회차가 같은 포스터 URL을 쓰고 한 회차는 포스터가 없으며 한 포스터는 원본 서버가 실패한다 | 서버 기동 후 사전 생성이 한 번 돈다 | 회차 순으로 서로 다른 포스터 10장까지 각각 JPEG 320·480·640px 생성을 시도하고, 이어서 화면이 보내는 표기(`http://www.kopis.or.kr/…`, `format=jpeg`)로 요청하면 원본 다운로드 없이 캐시에서 나간다. 같은 URL은 한 번만, 포스터 없는 회차는 건너뛰고, 실패한 한 장이 나머지 생성을 막지 않는다. 실행 중 다음 주기가 와도 겹쳐 돌지 않는다 |
| AC-PERF-SYNOP-001 | 뮤지컬 A의 소개 이미지에 `SYNOPSIS` 제목과 줄거리 문단이 있고, 뮤지컬 B의 소개 이미지에는 넘버 소개 위에 `Story` 제목만 있으며, KOPIS `sty`는 둘 다 비어 있다 | 줄거리 추출을 돌린다 | A는 이미지 속 문단이 글자 그대로 저장되고, B는 줄거리가 저장되지 않는다. 어느 공연도 모델이 쓴 문장이나 다른 출처의 문장을 갖지 않는다 |
| AC-PERF-SYNOP-002 | 공연 A(`PF0001`)에 줄거리와 임베딩이 있고, 마이그레이션이 A의 줄거리를 새 문장으로 바꾸며 카탈로그에 없는 `PF9999`의 줄거리도 담고 있다 | 마이그레이션을 적용한 뒤 야간 배치가 A를 갱신한다 | A는 새 줄거리를 갖고 임베딩과 모델명이 비며, `PF9999`는 어떤 행도 만들거나 바꾸지 않는다. 배치 갱신 뒤에도 A의 줄거리는 그대로다 |
| AC-PERF-SYNOP-003 | 줄거리는 있고 임베딩이 없는 공연 3건, `text-embedding-3-small`로 만든 임베딩을 가진 공연 1건, 줄거리 없이 매물이 있는 대중음악 공연 1건과 뮤지컬 1건이 있고, 설정 모델은 `text-embedding-3-large`이며 임베딩 호출 하나가 실패한다 | 임베딩 작업이 돈다 | 줄거리가 있는 행과 small 벡터 행, 줄거리 없는 대중음악·뮤지컬 공연이 large 벡터와 모델명을 갖고(줄거리가 없으면 `제목 (장르). 출연: …`으로), 실패한 행은 그대로 남는다. 요청 처리 중에는 임베딩 작업이 돌지 않는다 |
| AC-PERF-SYNOP-004 | 줄거리가 있는 공연 A의 임베딩이 만들어졌다 | 결과를 저장한다 | 벡터와 모델명 `text-embedding-3-large`가 한 트랜잭션으로 저장되고, 줄거리가 없는 공연에는 둘 다 없다 |

## 10. 미결 사항

원본 설계 문서에 근거가 없어 이 문서에서 가정으로 확정한 항목이다.

1. **KOPIS 응답 필드명 미확인.** 이 문서를 작성한 2026-08-27 시점에 KOPIS API 키가 발급되지 않아 `pcseguidance`, `dtguidance`, `seatscale` 세 필드명과 응답 구조를 실제 호출로 확인하지 못했다. 원본 문서 §5.2의 검증 지시를 PERF-VERIFY-001로 옮겨 두었으며, 구현 착수 전 확인이 이 문서의 선행 조건이다.
2. **배치 실행 시각.** "매일"만 확정돼 있어 실행 시각을 `Asia/Seoul` 기준 매일 04:00으로 가정했다. 트래픽이 가장 적은 시간대이며, 매일 실행하므로 새로 올라온 공연도 다음 실행에서 바로 반영된다.
3. **일일 호출 한도 값.** KOPIS의 정확한 일일 제한 수치를 확인하지 못해 설정값으로 두고 배치가 그 값을 지키도록 했다. 실제 수치는 PERF-VERIFY-001 확인 시 함께 확정한다.
4. **`pcseguidance` 문자열 구조.** 실제 응답 샘플이 없어 "등급명과 금액 쌍의 나열"이라는 구조만 가정하고, 구분자와 표기 변형은 파싱 실패로 흡수되도록 설계했다. 파싱 실패는 오류가 아니라 판매자 직접 입력 경로로 넘어가는 정상 분기이므로, 구조 가정이 빗나가도 서비스는 동작한다.
5. **포스터 저장 방식.** 원본 문서는 포스터를 적재 대상으로만 적고 저장 형태를 정하지 않았다. 이미지 파일을 내려받지 않고 KOPIS가 준 URL 문자열만 저장하는 것으로 가정했다. 6주 데모에서 이미지 미러링은 저장 용량과 갱신 문제만 늘린다. 배치 쪽 가정은 그대로이며, 화면용 축소본은 2026-09-23에 §7.2(`PERF-POSTER-001`~`PERF-POSTER-004`)로 따로 정했다.
6. **회차 시각의 공연기간 검증.** 원본 문서에 판매자 입력 회차의 범위 검증 규정이 없어 PERF-SESSION-005를 가정으로 추가했다. 판매자 입력은 신뢰 경계이고, 기간 밖 시각은 오타이거나 다른 공연의 티켓이므로 최소한의 범위 검증은 있어야 한다. 같은 이유로 회차 시작시각이 미래여야 한다는 검증(PERF-SESSION-007)도 가정으로 추가했다. 원본 문서에 명시적 규정은 없으나, 이미 시작한 공연의 티켓은 거래 대상이 될 수 없고 그런 주문은 에스크로의 분쟁 기간(`AP-ORDER-003`의 공연 시작 +24시간)이 이미 지난 채로 생성되기 때문이다.
7. **파싱 상태 저장 방식.** 원본 문서는 "파싱 성공/실패"라는 분기만 적고 저장 형태를 정하지 않았다. `performance` 행의 불리언 한 컬럼으로 가정했다. 별도 상태 enum을 만들 만큼 값의 종류가 많지 않다.
