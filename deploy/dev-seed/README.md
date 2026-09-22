# 개발 공연 회차 수동 적재

로컬에서 화면을 띄워 볼 데이터가 필요할 뿐이면 `seed.sql`을 통째로 넣는다 — 공연 9건·회차
14건·매물 16건(자동인하 3건)·조회 기록 146건과 계정 다섯이 들어간다. 실행법과 주의는 그
파일 머리말에 있다. **빈 DB 전용이고 개발·운영 서버에는 넣지 않는다.**

```bash
docker exec -i getit-mysql mysql --default-character-set=utf8mb4 -ugetit -pgetit getit \
  < deploy/dev-seed/seed.sql
```

아래는 회차를 한 건씩 직접 넣을 때의 규칙이다. `seed.sql`도 같은 규칙을 따른다.

개발 환경은 KOPIS 동기화를 끄므로 공연 데이터를 수동으로 옮길 수 있다. DB의 모든
`DATETIME(6)` 시각은 UTC 벽시계 값이다. 한국 공연 시작 시각을 그대로
`performance_session.starts_at`에 넣지 않는다.

아래처럼 KST 벽시계 값을 명시적으로 UTC로 바꿔 저장한다.

```sql
SET @performance_id = 1;
SET @session_starts_at_kst = '2026-10-01 19:00:00';

INSERT INTO performance_session (performance_id, starts_at, created_at)
VALUES (
    @performance_id,
    CONVERT_TZ(@session_starts_at_kst, '+09:00', '+00:00'),
    UTC_TIMESTAMP(6)
)
ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id);
```

위 예시의 DB 저장값은 `2026-10-01 10:00:00`이고 API 응답은
`2026-10-01T19:00:00+09:00`이다. 적재 후에는 다음 쿼리로 두 값을 함께 확인한다.

```sql
SELECT
    id,
    starts_at AS starts_at_utc,
    CONVERT_TZ(starts_at, '+00:00', '+09:00') AS starts_at_kst
FROM performance_session
WHERE performance_id = @performance_id
ORDER BY starts_at;
```

서버 세션의 `time_zone` 설정에 의존하는 `TIMESTAMP()`나 `NOW()` 변환은 사용하지 않는다.
오프셋을 명시한 `CONVERT_TZ(..., '+09:00', '+00:00')`와 `UTC_TIMESTAMP(6)`를 사용한다.
