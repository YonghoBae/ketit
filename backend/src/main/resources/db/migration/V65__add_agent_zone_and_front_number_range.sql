-- 구역 조건과 앞번호 하한(AP-REG-001, AP-REG-009, ERD §3.8).
--
-- `zones`는 다른 복수 선택 조건과 같이 NOT NULL DEFAULT (JSON_ARRAY())다. `[]`가 제한 없음이고
-- SQL NULL은 쓰지 않는다(AP-MATCH-006). 기존 행은 기본값으로 채워진다.
--
-- `min_front_number`는 기존 `max_front_number` 앞에 둔다. 둘이 한 쌍의 범위이고, 상한만 있던
-- 기존 행은 하한 NULL = 제한 없음이라 데이터 변환이 필요 없다.
ALTER TABLE `agent`
    ADD COLUMN `zones` JSON NOT NULL DEFAULT (JSON_ARRAY()) AFTER `floors`,
    ADD COLUMN `min_front_number` INT NULL AFTER `zones`;
