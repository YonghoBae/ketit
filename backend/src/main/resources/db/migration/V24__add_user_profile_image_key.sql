-- ACC-PROF-006: 프로필 사진 조회 키. 회원 번호로 사진 주소를 만들지 않기 위한 컬럼이다.
-- 회원 번호가 연번이라 /api/users/{id}/image 꼴이면 전체 사진을 순서대로 긁을 수 있다.
-- 교체 시 새 키를 발급하므로 유일 인덱스가 곧 "옛 주소는 더는 열리지 않는다"의 근거다.
ALTER TABLE `user`
    ADD COLUMN `profile_image_key` VARCHAR(36) NULL DEFAULT NULL AFTER `ssafy_user_key`,
    ADD UNIQUE KEY `ux_user_profile_image_key` (`profile_image_key`);
