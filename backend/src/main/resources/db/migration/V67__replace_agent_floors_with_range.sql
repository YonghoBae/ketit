-- 층 조건을 복수 선택에서 범위로 바꾼다(AP-REG-001, AP-MATCH-005, ERD §3.8).
--
-- `floors` JSON은 그 공연에 **지금 올라온 매물**에서 집계한 후보 중에서만 고르게 하는 모양이었다.
-- 그래서 매물이 하나도 없는 공연에서는 층을 걸 방법이 아예 없었다 — 아직 오지 않은 매물을
-- 기다리는 것이 에이전트의 본래 쓰임인데 그 경우에만 축 하나가 사라진 셈이다.
--
-- 범위는 후보가 없어도 적을 수 있고, 없는 층을 적으면 그냥 안 잡힌다. `listing.floor`가 INT라
-- 구매자가 적은 1과 판매자가 적은 1 사이에 표기 갈라짐이 없어(구역과 정반대다) 자유 입력의
-- 위험도 없다. 열·앞번호가 이미 같은 모양이라 세 축이 한 규칙으로 묶인다.
--
-- 기존 `floors` 값은 최소·최대로 접어 옮긴다. `[1,3]`은 `1~3층`이 되어 2층까지 잡게 되므로
-- 조건이 넓어질 수 있다 — 좁아져서 못 잡는 쪽보다 낫고, ACTIVE 에이전트는 최대 24시간 뒤
-- 만료되므로(AP-REG-003) 영향 구간도 그만큼이다.
ALTER TABLE `agent`
    ADD COLUMN `min_floor` INT NULL AFTER `seat_grades`,
    ADD COLUMN `max_floor` INT NULL AFTER `min_floor`;

UPDATE `agent`
SET `min_floor` = CAST(JSON_EXTRACT(`floors`, '$[0]') AS SIGNED),
    `max_floor` = CAST(JSON_EXTRACT(`floors`, '$[0]') AS SIGNED)
WHERE JSON_LENGTH(`floors`) = 1;

UPDATE `agent` a
SET a.`min_floor` = (
        SELECT MIN(CAST(j.`v` AS SIGNED)) FROM JSON_TABLE(a.`floors`, '$[*]' COLUMNS (`v` JSON PATH '$')) j
    ),
    a.`max_floor` = (
        SELECT MAX(CAST(j.`v` AS SIGNED)) FROM JSON_TABLE(a.`floors`, '$[*]' COLUMNS (`v` JSON PATH '$')) j
    )
WHERE JSON_LENGTH(a.`floors`) > 1;

ALTER TABLE `agent` DROP COLUMN `floors`;
