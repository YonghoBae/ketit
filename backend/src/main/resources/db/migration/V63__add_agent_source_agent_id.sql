-- 재생성의 원본. 유니크라 원본 하나당 재생성이 한 번으로 강제된다(AP-REG-007).
-- NULL은 유니크 인덱스에서 서로 충돌하지 않으므로 직접 등록한 에이전트는 제한을 받지 않는다.
ALTER TABLE `agent`
    ADD COLUMN `source_agent_id` BIGINT NULL AFTER `payment_method_id`,
    ADD CONSTRAINT `fk_agent_source` FOREIGN KEY (`source_agent_id`) REFERENCES `agent` (`id`),
    ADD UNIQUE KEY `ux_agent_source` (`source_agent_id`);
