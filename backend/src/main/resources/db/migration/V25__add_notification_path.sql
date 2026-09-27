-- 알림함 항목이 눌렀을 때 열 화면을 들고 있게 한다. 발행 시점에 만든 경로를 그대로 저장한다.
-- 이 컬럼 이전에 저장된 알림은 NULL이며, 화면은 type·ref_id로 경로를 추측하는 기존 방식으로 물러난다.
ALTER TABLE notification
    ADD COLUMN path VARCHAR(255) NULL AFTER body;
