-- PERF-VIEW-001·002: 로그인 회원의 공연 상세 조회 기록. 인기 목록의 유일한 근거다.
-- 방문자 정보를 더 두지 않는다(PERF-VIEW-003) — IP·기기·유입 경로 컬럼이 없다.
CREATE TABLE `performance_view`
(
    `id`             BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`        BIGINT       NOT NULL,
    `performance_id` BIGINT       NOT NULL,
    `viewed_at`      DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_view_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_view_performance` FOREIGN KEY (`performance_id`) REFERENCES `performance` (`id`),
    -- 같은 회원·공연의 한 시간 창 중복 판정(PERF-VIEW-001)
    KEY `ix_view_dedup` (`user_id`, `performance_id`, `viewed_at`),
    -- 최근 24시간 조회 수 집계(PERF-VIEW-002)
    KEY `ix_view_ranking` (`viewed_at`, `performance_id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;
