ALTER TABLE notification
    ADD COLUMN dismissed_at DATETIME(6) NULL AFTER read_at;

CREATE INDEX ix_notification_user_dismissed
    ON notification (user_id, dismissed_at, created_at);
