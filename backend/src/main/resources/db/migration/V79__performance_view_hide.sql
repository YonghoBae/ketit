-- PERF-VIEW-008: 회원이 최근 본 목록에서 지운 공연. 조회 기록(performance_view)은 인기 순위의
-- 근거라(PERF-VIEW-002) 지우지 않고, 목록에서 빼는 표시만 따로 둔다.
-- 그 공연을 다시 보면 이 행이 지워져 목록에 다시 나온다 — 판정은 행의 존재뿐이다.
CREATE TABLE `performance_view_hide`
(
    `user_id`        BIGINT      NOT NULL,
    `performance_id` BIGINT      NOT NULL,
    `hidden_at`      DATETIME(6) NOT NULL,
    -- 회원·공연당 한 행이다. 최근 본 목록의 NOT EXISTS 판정도 이 키를 탄다.
    PRIMARY KEY (`user_id`, `performance_id`),
    CONSTRAINT `fk_view_hide_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_view_hide_performance` FOREIGN KEY (`performance_id`) REFERENCES `performance` (`id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;
