-- §3.8 agent: 소유자의 목록 숨김 (AP-REG-011)
-- 끝난 자동구매가 '이전 기록'에 끝없이 쌓여 소유자가 목록에서 지울 수 있게 한다.
-- 행은 지우지 않는다 — payment·order가 agent_id로, 재생성이 source_agent_id(ux_agent_source, AP-REG-007)로
-- 이 행을 참조한다. 상태 어휘도 늘리지 않는다. 숨김은 상태가 아니라 소유자의 표시 값이다.
-- 목록 질의는 ix_agent_user로 좁힌 뒤의 NULL 여부만 보므로 인덱스를 따로 두지 않는다.
ALTER TABLE `agent`
    ADD COLUMN `hidden_at` DATETIME(6) NULL AFTER `version`;
