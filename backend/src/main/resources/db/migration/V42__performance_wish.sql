-- PERF-WISH-001: 회원별·공연별 찜. 단위는 매물이 아니라 공연이다 — 매물은 팔리면 사라지고,
-- 메인 목록이 공연 단위(PERF-BROWSE-001)라 찜만 매물 단위면 두 화면이 어긋난다.
CREATE TABLE `performance_wish`
(
    `id`             BIGINT      NOT NULL AUTO_INCREMENT,
    `user_id`        BIGINT      NOT NULL,
    `performance_id` BIGINT      NOT NULL,
    `created_at`     DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_wish_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_wish_performance` FOREIGN KEY (`performance_id`) REFERENCES `performance` (`id`),
    -- 같은 공연을 두 번 찜해도 행은 하나다(PERF-WISH-001). 목록 조회도 이 인덱스를 탄다.
    UNIQUE KEY `ux_wish_member` (`user_id`, `performance_id`)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;
