-- S15P21B105-203
-- V61이 한 건도 고치지 못했다. 조건 세 가지가 실제 데이터를 비껴갔다.
--
--   1) TIME(ps.starts_at) IN ('14:00:00','19:00:00')
--      starts_at이 DATETIME(6)이라 TIME()은 '14:00:00.000000'을 돌려준다. 문자열과 IN으로
--      비교하면 MySQL이 양쪽을 문자열로 맞춰 비교해 한 건도 걸리지 않는다(실측 0건).
--      TIME 리터럴을 써도 IN 안에서는 같은 이유로 0건이다. DATE_FORMAT으로 자릿수를 맞춘다.
--   2) ps.id BETWEEN 520 AND 5760 — 시드가 그 뒤로도 들어가 5784까지 있다. 24건이 범위 밖이다.
--   3) listing 조인 — 매물이 달리지 않은 회차 2,676건이 빠진다. 그러면 같은 공연에 고쳐진
--      회차와 안 고쳐진 회차가 섞인다.
--
-- 그래서 회차 자신의 created_at으로 시드 배치를 집는다. 2026-09-18 시드 두 묶음이 전부이고
-- (824건, 4,684건) 그 밖의 회차는 건드리지 않는다. 전체에 -9시간을 적용하면 정상 데이터가
-- 훼손된다는 V61의 전제는 그대로다.
--
-- V61은 아무 일도 하지 않았으므로 되돌릴 것이 없다. 파일을 고치지 않고 새 버전을 더한다 —
-- 이미 적용된 마이그레이션을 수정하면 체크섬이 달라져 Flyway가 기동을 막는다.

DROP TEMPORARY TABLE IF EXISTS tmp_seed_session_repair;

CREATE TEMPORARY TABLE tmp_seed_session_repair (
    old_session_id       BIGINT      NOT NULL,
    performance_id       BIGINT      NOT NULL,
    corrected_starts_at  DATETIME(6) NOT NULL,
    canonical_session_id BIGINT      NULL,
    PRIMARY KEY (old_session_id)
);

INSERT INTO tmp_seed_session_repair (old_session_id, performance_id, corrected_starts_at)
SELECT ps.id,
       ps.performance_id,
       DATE_SUB(ps.starts_at, INTERVAL 9 HOUR)
FROM performance_session ps
WHERE ps.created_at IN ('2026-09-18 02:20:39.179855', '2026-09-18 04:56:52.130736')
  AND DATE_FORMAT(ps.starts_at, '%H:%i:%s') IN ('14:00:00', '19:00:00');

-- (performance_id, starts_at)에 유니크 키가 있다. 고친 시각의 회차가 이미 있으면 새로 만들지
-- 않고 그 행으로 매물과 에이전트를 옮긴 뒤 잘못된 행을 지운다.
UPDATE tmp_seed_session_repair bad
JOIN performance_session canonical
  ON canonical.performance_id = bad.performance_id
 AND canonical.starts_at = bad.corrected_starts_at
 AND canonical.id <> bad.old_session_id
SET bad.canonical_session_id = canonical.id;

UPDATE listing l
JOIN tmp_seed_session_repair bad ON bad.old_session_id = l.session_id
SET l.session_id = bad.canonical_session_id
WHERE bad.canonical_session_id IS NOT NULL;

UPDATE agent a
JOIN tmp_seed_session_repair bad ON bad.old_session_id = a.session_id
SET a.session_id = bad.canonical_session_id
WHERE bad.canonical_session_id IS NOT NULL;

DELETE ps
FROM performance_session ps
JOIN tmp_seed_session_repair bad ON bad.old_session_id = ps.id
WHERE bad.canonical_session_id IS NOT NULL;

UPDATE performance_session ps
JOIN tmp_seed_session_repair bad ON bad.old_session_id = ps.id
SET ps.starts_at = bad.corrected_starts_at
WHERE bad.canonical_session_id IS NULL;

DROP TEMPORARY TABLE tmp_seed_session_repair;
