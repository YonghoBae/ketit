-- 휴대전화 인증을 MT(서버 발송)에서 MO(사용자 발신 + 서버 조회)로 바꾼다.
-- 설계: docs/superpowers/specs/2026-09-10-octomo-phone-auth-design.md
--
-- 기존 행을 먼저 지운다. code가 NOT NULL인데 기존 행에는 채울 값이 없다 —
-- 예전 스키마는 해시만 저장했고 원문은 어디에도 남아 있지 않다. 운영에 인증
-- 이력이 없고 개발 데이터뿐이라 잃는 것이 없다.
DELETE FROM phone_verification;

ALTER TABLE phone_verification
  -- 가입과 비밀번호 찾기는 로그인 전 경로라 회원이 특정되지 않는다. CHANGE에서만 채운다.
  MODIFY COLUMN user_id BIGINT NULL,
  -- SIGNUP | CHANGE | PASSWORD_RESET
  ADD COLUMN purpose VARCHAR(20) NOT NULL AFTER user_id,
  -- 코드 원문. MO에서 코드는 화면에 표시되고 QR에 담기므로 비밀이 아니며,
  -- 조회 API의 text로 넘겨야 하므로 해시로는 아무것도 할 수 없다.
  ADD COLUMN code VARCHAR(30) NOT NULL AFTER phone_number,
  -- 소유 확인이 성립한 시각. 가입·재설정 티켓의 수명 기준이 된다.
  ADD COLUMN verified_at DATETIME(6) NULL AFTER expires_at,
  -- OCTOMO 조회 횟수. 무료 플랜 월 10,000 호출을 서버가 지킨다.
  ADD COLUMN check_count INT NOT NULL DEFAULT 0 AFTER verified_at,
  DROP COLUMN code_hash,
  -- 사용자가 코드를 제출하는 단계가 없으므로 실패 시도라는 개념이 존재하지 않는다.
  DROP COLUMN attempt_count,
  -- 발급 속도 제한과 계정 찾기가 번호로 조회한다(로그인 전이라 회원을 모른다).
  ADD INDEX ix_phone_verification_phone (phone_number, created_at);
