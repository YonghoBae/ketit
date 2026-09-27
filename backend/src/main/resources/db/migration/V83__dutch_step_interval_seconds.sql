-- 더치 하락 간격을 분에서 초로 바꾼다(S15P21B105-396). 시연에서 1초 간격을 고를 수 있어야 한다.
-- 값이 곧 가격 이력이므로(LIST-DUTCH-002) 기존 매물은 ×60으로 옮겨 이미 그려진 가격 곡선을 그대로 둔다.
ALTER TABLE `listing_dutch` RENAME COLUMN `step_interval_min` TO `step_interval_sec`;
UPDATE `listing_dutch` SET `step_interval_sec` = `step_interval_sec` * 60;
