-- 브라우저가 푸시 endpoint를 갱신해도 같은 설치인지 알 수 있게 한다.
-- 기존 행은 식별자가 없으므로 NULL을 허용하고, 다음 구독 등록 때 현재 설치 식별자로 승격한다.
ALTER TABLE push_subscription
    ADD COLUMN installation_id VARCHAR(64) NULL AFTER user_id,
    ADD UNIQUE KEY ux_push_subscription_installation (user_id, installation_id);
