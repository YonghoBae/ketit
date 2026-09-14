-- §3.5 payment_method — 카드 종류. 토스 빌링 응답의 card.cardType을 그대로 보관한다.
--
-- 값은 한글이다(`신용`·`체크`·`기프트`) — 토스가 그렇게 준다. 영문 enum으로 옮기지 않는
-- 이유는 매핑이 또 하나의 규칙이 되고, 토스가 값을 늘리면 그 규칙부터 깨지기 때문이다.
-- 화면 표기도 같은 낱말이라 옮길 이유가 없다(ERD §3.5).
--
-- 등록 확정 전과 발급이 거절된 행은 NULL이다. 제공자가 알려주기 전에는 우리가 모른다.
ALTER TABLE `payment_method`
    ADD COLUMN `card_type` VARCHAR(10) NULL AFTER `issuer_code`;
