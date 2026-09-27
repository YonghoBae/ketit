-- S15P21B105-198
-- 2026-09-18 개발 데이터 수동 적재에서 KST 벽시계(14:00/19:00)를 UTC 컬럼에
-- 그대로 넣은 회차만 보정한다. 전체 회차에 -9시간을 적용하면 정상 데이터가 훼손된다.

DROP TEMPORARY TABLE IF EXISTS tmp_bad_dev_seed_session;

CREATE TEMPORARY TABLE tmp_bad_dev_seed_session (
    old_session_id       BIGINT      NOT NULL,
    performance_id      BIGINT      NOT NULL,
    corrected_starts_at DATETIME(6) NOT NULL,
    canonical_session_id BIGINT      NULL,
    PRIMARY KEY (old_session_id)
);

INSERT INTO tmp_bad_dev_seed_session (old_session_id, performance_id, corrected_starts_at)
SELECT DISTINCT
       ps.id,
       ps.performance_id,
       DATE_SUB(ps.starts_at, INTERVAL 9 HOUR)
FROM performance_session ps
JOIN listing l ON l.session_id = ps.id
WHERE ps.id BETWEEN 520 AND 5760
  AND TIME(ps.starts_at) IN ('14:00:00', '19:00:00')
  AND l.created_at IN (
      '2026-09-18 02:20:39.179855',
      '2026-09-18 02:21:46.531751',
      '2026-09-18 04:56:52.130736',
      '2026-09-18 04:56:52.722077'
  );

-- 같은 공연·정상 시각의 회차가 이미 있으면 새 회차를 만들지 않고 그 행을 재사용한다.
UPDATE tmp_bad_dev_seed_session bad
JOIN performance_session canonical
  ON canonical.performance_id = bad.performance_id
 AND canonical.starts_at = bad.corrected_starts_at
 AND canonical.id <> bad.old_session_id
SET bad.canonical_session_id = canonical.id;

UPDATE listing l
JOIN tmp_bad_dev_seed_session bad ON bad.old_session_id = l.session_id
SET l.session_id = bad.canonical_session_id
WHERE bad.canonical_session_id IS NOT NULL;

UPDATE agent a
JOIN tmp_bad_dev_seed_session bad ON bad.old_session_id = a.session_id
SET a.session_id = bad.canonical_session_id
WHERE bad.canonical_session_id IS NOT NULL;

DELETE ps
FROM performance_session ps
JOIN tmp_bad_dev_seed_session bad ON bad.old_session_id = ps.id
WHERE bad.canonical_session_id IS NOT NULL;

UPDATE performance_session ps
JOIN tmp_bad_dev_seed_session bad ON bad.old_session_id = ps.id
SET ps.starts_at = bad.corrected_starts_at
WHERE bad.canonical_session_id IS NULL;

DROP TEMPORARY TABLE tmp_bad_dev_seed_session;
