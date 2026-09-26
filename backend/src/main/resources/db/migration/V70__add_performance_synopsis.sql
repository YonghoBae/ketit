-- PERF-SYNOP-001~004: 공연 줄거리와 그 임베딩.
-- synopsis는 검토된 데이터 마이그레이션으로만 쓰고(PERF-SYNOP-002), 임베딩 두 컬럼은 애플리케이션이 채운다(PERF-SYNOP-003).
ALTER TABLE performance
  ADD COLUMN synopsis TEXT NULL,
  ADD COLUMN synopsis_embedding BLOB NULL,
  ADD COLUMN synopsis_embedding_model VARCHAR(64) NULL;
