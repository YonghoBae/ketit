-- 열 범위 조건(AP-REG-001, AP-MATCH-005, ERD §3.6·§3.8).
--
-- `listing.row_no`는 VARCHAR(20)이다 — "공연장 표기가 숫자가 아닐 수 있어 문자열이다"(ERD §3.6).
-- `가`열과 `A`열 사이에는 대소가 없어 문자열로는 범위를 판정할 수 없다. 그래서 컬럼 타입을
-- 바꾸지 않고(바꾸면 그런 공연장의 매물이 등록 자체를 못 한다) **순수 숫자일 때만** 값을 갖는
-- 파생 컬럼을 옆에 단다. 저장 정본과 화면 표시는 그대로 `row_no`이고, 이 컬럼은 비교 전용이다.
--
-- STORED인 이유는 매칭이 이 컬럼으로 범위 조회를 하기 때문이다. VIRTUAL은 인덱스를 태워도
-- 매 행 계산이 들어간다.
ALTER TABLE `listing`
    ADD COLUMN `row_no_num` INT
        GENERATED ALWAYS AS (
            CASE WHEN `row_no` REGEXP '^[0-9]{1,9}$' THEN CAST(`row_no` AS UNSIGNED) END
        ) STORED AFTER `row_no`,
    ADD INDEX `ix_listing_row_no_num` (`row_no_num`);

ALTER TABLE `agent`
    ADD COLUMN `min_row_no` INT NULL AFTER `zones`,
    ADD COLUMN `max_row_no` INT NULL AFTER `min_row_no`;
