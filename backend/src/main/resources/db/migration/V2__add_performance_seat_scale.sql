-- performance.seat_scale 추가
--
-- 누락을 메우는 것이지 새 결정이 아니다. 요구사항이 이미 이 값을 저장하도록 정해 두었는데
-- (PERF-BATCH-009의 적재 필드 집합, PERF-VERIFY-002의 "참고값으로만 저장하며")
-- ERD 컬럼 카탈로그에만 빠져 있었다. 그 사이 performance-catalog-api.md §2가 seatScale을
-- 응답 필드로 명세했으므로 컬럼이 없으면 그 계약을 구현할 방법이 없다.
--
-- V1을 고치지 않고 V2로 만든 이유: V1은 이미 develop에 머지돼 팀원이 적용했을 수 있다.
-- 적용된 마이그레이션을 수정하면 Flyway 체크섬이 어긋나 그 사람의 DB가 부팅을 거부한다.

ALTER TABLE `performance`
    -- KOPIS seatscale(공연장 총 객석수) 참고값. 좌석 선택·잔여좌석·연석 판정의 근거로 쓰지 않는다
    -- (PERF-VERIFY-002). 총 객석수 하나로는 좌석을 특정할 수 없다.
    ADD COLUMN `seat_scale` INT NULL AFTER `ends_on`;
