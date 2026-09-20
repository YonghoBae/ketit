-- PERF-BATCH-006: 실행 자체가 중단된 사유. 정상 종료면 NULL이다.
-- 예전에는 예외를 잡아 로그에만 쓰고 요약(전부 0)을 그대로 저장해서, 관리자 화면에서
-- 중단된 실행이 아무 일도 없었던 정상 실행과 구분되지 않았다(S15P21B105-134에서 진단이 늦었다).
ALTER TABLE `performance_sync_run`
    ADD COLUMN `aborted_reason` VARCHAR(500) NULL AFTER `failures`;
