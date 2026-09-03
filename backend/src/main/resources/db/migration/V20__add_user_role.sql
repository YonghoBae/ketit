-- user.role — 권한 저장 컬럼.
--
-- ACC-AUTH-004는 "ADMIN 권한은 회원가입으로 얻을 수 없고 초기 데이터로만 부여한다"고 규정하고
-- account-api.md §2 login은 응답에 role을 싣는다. 그런데 ERD §3.1에 그 값을 둘 자리가 없었다.
-- 컬럼 없이 두면 로그인이 항상 USER를 반환해 이미 구현된 /api/admin/** 경로에 아무도 도달할 수
-- 없다. 근거와 열 정의는 같은 MR에서 ERD §3.1과 account-api.md §1.7에 함께 적었다.
--
-- 기본값이 'USER'이므로 기존 행과 회원가입 INSERT 모두 그대로 동작한다. 승격 엔드포인트는
-- 만들지 않는다 — ADMIN은 이 컬럼을 직접 UPDATE하는 초기 데이터로만 생긴다.
ALTER TABLE `user`
    ADD COLUMN `role` VARCHAR(20) NOT NULL DEFAULT 'USER' AFTER `sell_suspended_until`;
