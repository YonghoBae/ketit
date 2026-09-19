-- §3.22 chat_room: 참여자별 목록 숨김 (OFFER-CHAT-011)
-- 메시지는 거래·분쟁 증빙이므로(ESCROW-DISPUTE-004) 방도 메시지도 지우지 않는다.
-- 구매자·판매자가 각자 독립으로 숨기며, 한쪽의 숨김은 상대 목록에 영향을 주지 않는다.
-- 목록 질의는 NULL 여부만 보므로 인덱스를 따로 두지 않는다 — ix_chat_room_buyer로 좁힌 뒤의 잔여 필터다.
ALTER TABLE `chat_room`
    ADD COLUMN `buyer_hidden_at`  DATETIME(6) NULL AFTER `buyer_last_read_message_id`,
    ADD COLUMN `seller_hidden_at` DATETIME(6) NULL AFTER `buyer_hidden_at`;
