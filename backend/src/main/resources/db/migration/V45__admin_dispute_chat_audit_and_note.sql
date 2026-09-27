ALTER TABLE `dispute`
    ADD COLUMN `resolution_note` VARCHAR(500) NULL AFTER `resolution`;

CREATE TABLE `admin_dispute_chat_audit` (
    `id`          BIGINT      NOT NULL AUTO_INCREMENT,
    `dispute_id`  BIGINT      NOT NULL,
    `room_id`     BIGINT      NOT NULL,
    `admin_id`    BIGINT      NOT NULL,
    `viewed_at`   DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_admin_dispute_chat_audit_dispute` (`dispute_id`, `viewed_at`),
    KEY `ix_admin_dispute_chat_audit_admin` (`admin_id`, `viewed_at`),
    CONSTRAINT `fk_admin_dispute_chat_audit_dispute` FOREIGN KEY (`dispute_id`) REFERENCES `dispute` (`id`),
    CONSTRAINT `fk_admin_dispute_chat_audit_room` FOREIGN KEY (`room_id`) REFERENCES `chat_room` (`id`),
    CONSTRAINT `fk_admin_dispute_chat_audit_admin` FOREIGN KEY (`admin_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
