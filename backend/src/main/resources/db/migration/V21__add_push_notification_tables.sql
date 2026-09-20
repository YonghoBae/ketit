-- 웹 푸시 알림. 근거는 ACC-PUSH-001~004와 AP-NOTIFY-001~002다.
-- 스키마 정본은 docs/erd/getit-erd.md다.

CREATE TABLE `push_subscription` (
    `id`         BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`    BIGINT       NOT NULL,
    `endpoint`   VARCHAR(512) NOT NULL,
    `p256dh`     VARCHAR(255) NOT NULL,
    `auth`       VARCHAR(64)  NOT NULL,
    `created_at` DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_push_subscription_endpoint` (`endpoint`),
    KEY `ix_push_subscription_user` (`user_id`),
    CONSTRAINT `fk_push_subscription_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE `notification_channel_setting` (
    `user_id`    BIGINT      NOT NULL,
    `channel`    VARCHAR(20) NOT NULL,
    `enabled`    BOOLEAN     NOT NULL,
    `updated_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`user_id`, `channel`),
    CONSTRAINT `fk_notification_channel_setting_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- notification_id는 논리 참조이며 FK를 두지 않는다 — 채팅 알림은 원본 행이 없어 NULL이다
-- (ERD §3.14의 notification.ref_id와 같은 취급).
--
-- ux_notification_delivery_dedup은 dedup_key가 NULL인 행끼리 충돌하지 않는다. MySQL이
-- UNIQUE 인덱스에서 NULL을 서로 다른 값으로 보기 때문이며, 거래 알림이 이 컬럼을
-- 비워 두는 것이 이 성질에 기댄다.
CREATE TABLE `notification_delivery` (
    `id`              BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`         BIGINT       NOT NULL,
    `channel`         VARCHAR(20)  NOT NULL,
    `notification_id` BIGINT       NULL,
    `title`           VARCHAR(120) NOT NULL,
    `body`            VARCHAR(500) NOT NULL,
    `path`            VARCHAR(255) NULL,
    `dedup_key`       VARCHAR(100) NULL,
    `attempt_count`   INT          NOT NULL DEFAULT 0,
    `next_attempt_at` DATETIME(6)  NOT NULL,
    `abandoned_at`    DATETIME(6)  NULL,
    `created_at`      DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_notification_delivery_dedup` (`user_id`, `channel`, `dedup_key`),
    KEY `ix_notification_delivery_due` (`abandoned_at`, `next_attempt_at`),
    CONSTRAINT `fk_notification_delivery_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
