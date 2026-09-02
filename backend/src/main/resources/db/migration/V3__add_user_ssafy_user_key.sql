-- user.ssafy_user_key 추가
--
-- SSAFY 금융망의 사용자 귀속 API(1원 송금, 1원 송금 검증, 예금주 조회)는 요청 Header에
-- 대상 계좌 소유자의 userKey를 요구한다. 제공자 업무흐름도가 앱이 사용자별 userKey를
-- 발급받아 보관하는 것을 전제하므로(ssafy-card-payment-contract.md), 플랫폼 계정 키
-- 하나로 대체할 수 없다. 플랫폼 계정 키는 출금 계좌가 플랫폼인 정산 이체 전용이며
-- 설정값으로 남는다(ERD §5).
--
-- NULL을 허용하는 이유: 가입 시점에 발급하지 않는다. 계좌 연결은 판매자만 하고
-- 구매자는 환불이 카드 취소라 계좌가 필요 없으므로(ACC-BANK-001), 최초 계좌 연결
-- 시점에 발급받아 채운다(ACC-BANK-002).
--
-- V1을 고치지 않고 V3로 만든 이유는 V2와 같다 — 적용된 마이그레이션을 수정하면
-- Flyway 체크섬이 어긋난다.

ALTER TABLE `user`
    -- 제공자 발급 랜덤 UUID. 길이 60은 제공자 명세값이다. 어떤 응답·로그에도 나가지 않는다
    ADD COLUMN `ssafy_user_key` VARCHAR(60) NULL DEFAULT NULL AFTER `point_balance`;
