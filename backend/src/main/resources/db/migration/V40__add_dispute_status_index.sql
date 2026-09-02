-- 관리자 분쟁 심사 큐(GET /api/admin/disputes)는 status = 'OPEN'을 created_at 순으로
-- 전역 스캔한다. ERD §3.16의 기존 인덱스는 ix_dispute_order (order_id, status) 하나뿐이라
-- 그 질의를 지탱하지 못한다(order-api.md §7).
--
-- 새 컬럼은 만들지 않고 인덱스 하나만 더한다. 분쟁은 기한이 없는 상시 작업 큐이므로
-- (ESCROW-DISPUTE-006) 이 질의가 계속 돈다.
--
-- V40~ 대역은 BE-2(거래·주문)에 예약된 번호다(application.yml의 flyway 주석).
ALTER TABLE `dispute`
    ADD INDEX `ix_dispute_status` (`status`, `created_at`);
