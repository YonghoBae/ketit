-- PERF-BATCH-009 개정: KOPIS 공연 상세의 prfcast(출연진)를 적재한다. 검색어가 대조한다(SRCH-FLT-009).
ALTER TABLE performance ADD COLUMN cast_names VARCHAR(1000) NULL;
