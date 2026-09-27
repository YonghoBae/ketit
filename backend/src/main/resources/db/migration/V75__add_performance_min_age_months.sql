-- PERF-BATCH-009 개정: KOPIS 공연 상세의 prfage(관람연령)를 개월로 풀어 적재한다. 관람연령 필터가 쓴다(SRCH-FLT-013).
ALTER TABLE performance ADD COLUMN min_age_months INT NULL;
