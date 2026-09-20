-- GETIT 기준 스키마 (엔터티 28개)
--
-- 정본은 docs/erd/getit-erd.md다. §3 컬럼 카탈로그, §4.1 동결된 유니크·인덱스,
-- §4.3 추가 인덱스, §4.4 외래키와 삭제 정책을 그대로 옮긴 것이며 여기서 새로 정하는 것은 없다.
-- 컬럼을 바꾸려면 ERD를 먼저 고치고 같은 PR에서 이 파일을 따라 고친다.
--
-- 규칙 몇 가지를 여기 적어 둔다.
--   * enum은 DB 타입 없이 VARCHAR로 저장하고 애플리케이션이 검증한다(backend-spring-convention.md §3.1).
--     상태 어휘는 automatic-purchase-requirements.md §3에 동결된 집합이 전부다.
--   * 시각은 전부 DATETIME(6) UTC다. +09:00 변환은 애플리케이션이 한다(trade-api.md §1.2).
--   * 금액은 음이 아닌 정수 KRW다.
--   * `order`·`key`는 MySQL 예약어이므로 백틱으로 감싼다(ERD §0).
--   * 외래키는 전부 기본 동작(RESTRICT)이다. CASCADE 삭제를 두지 않는다 —
--     거래·금융 데이터는 물리 삭제하지 않는다(§4.4).
--   * CHECK 제약과 트리거를 늘리지 않는다. §4.5의 불변식은 애플리케이션이 강제한다.
--
-- 마이그레이션 번호 예약: V1~V19 공통 / V20~ BE-1(계정·결제) / V40~ BE-2(거래·주문) / V60~ BE-3(매물·탐색)

-- ---------------------------------------------------------------------------
-- §3.1 user
-- ---------------------------------------------------------------------------
CREATE TABLE `user` (
    `id`                   BIGINT        NOT NULL AUTO_INCREMENT,
    `email`                VARCHAR(120)  NOT NULL,
    `password_hash`        VARCHAR(100)  NOT NULL,
    `nickname`             VARCHAR(30)   NOT NULL,
    `phone_number`         VARCHAR(20)   NULL,
    -- 인증된 번호는 계정 하나에만 속한다. 이 유일성은 phone_verified_at이 non-null인 행에만
    -- 적용되므로 DB 제약이 아니라 애플리케이션이 강제한다(§3.1, ACC-PHONE-003).
    `phone_verified_at`    DATETIME(6)   NULL,
    -- 리뷰가 하나도 없으면 NULL이다. 0.00으로 초기화하면 신규 판매자가 최저 평점으로 보이고
    -- min_seller_review_score 비교가 오염된다(ACC-PROF-001).
    `review_score`         DECIMAL(3, 2) NULL     DEFAULT NULL,
    `encore_vibe_score`    INT           NOT NULL DEFAULT 50,
    `seller_status`        VARCHAR(30)   NOT NULL DEFAULT 'ACTIVE',
    `sell_suspended_until` DATETIME(6)   NULL,
    `point_balance`        INT           NOT NULL DEFAULT 0,
    `version`              INT           NOT NULL DEFAULT 0,
    `created_at`           DATETIME(6)   NOT NULL,
    `updated_at`           DATETIME(6)   NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_user_email` (`email`),
    UNIQUE KEY `ux_user_nickname` (`nickname`),
    KEY `ix_user_suspension` (`seller_status`, `sell_suspended_until`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.2 performance
-- ---------------------------------------------------------------------------
CREATE TABLE `performance` (
    `id`                 BIGINT       NOT NULL AUTO_INCREMENT,
    `kopis_id`           VARCHAR(32)  NOT NULL,
    `title`              VARCHAR(255) NOT NULL,
    `genre`              VARCHAR(50)  NULL,
    `venue_name`         VARCHAR(255) NULL,
    `poster_url`         VARCHAR(512) NULL,
    `starts_on`          DATE         NOT NULL,
    `ends_on`            DATE         NOT NULL,
    -- 적재가 안 된 공연과 적재는 됐으나 파싱에 실패한 공연을 구분하기 위한 명시적 불리언.
    -- TRUE면 seat_grade_prices에 쌍이 1개 이상, FALSE면 정확히 {}이며 항상 함께 갱신한다.
    `seat_grade_parsed`  BOOLEAN      NOT NULL DEFAULT FALSE,
    `seat_grade_prices`  JSON         NOT NULL DEFAULT (JSON_OBJECT()),
    `last_synced_at`     DATETIME(6)  NULL,
    `created_at`         DATETIME(6)  NOT NULL,
    `updated_at`         DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_performance_kopis` (`kopis_id`),
    KEY `ix_performance_title` (`title`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.3 performance_session
-- ---------------------------------------------------------------------------
CREATE TABLE `performance_session` (
    `id`             BIGINT      NOT NULL AUTO_INCREMENT,
    `performance_id` BIGINT      NOT NULL,
    -- 자동확정 기준(starts_at + 24h)과 에이전트 만료 상한의 원본이다.
    `starts_at`      DATETIME(6) NOT NULL,
    `created_at`     DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    -- 회차 "없으면 생성, 있으면 재사용"을 강제한다(§4.3).
    UNIQUE KEY `ux_session_performance_starts` (`performance_id`, `starts_at`),
    CONSTRAINT `fk_session_performance` FOREIGN KEY (`performance_id`) REFERENCES `performance` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.4 linked_account — 판매자 정산 수취 계좌 (SSAFY 금융망 경계)
-- 환불은 토스페이먼츠 카드 취소이므로 구매자는 이 테이블을 쓰지 않는다.
-- 인증 후 값이 바뀌지 않고 연결·해지만 있으므로 version을 두지 않는다.
-- ---------------------------------------------------------------------------
CREATE TABLE `linked_account` (
    `id`          BIGINT      NOT NULL AUTO_INCREMENT,
    `user_id`     BIGINT      NOT NULL,
    -- 길이 3·16은 제공자 예시값에 기반한 GETIT 가정이다. 실제 응답 길이가 다르면 이 값만 조정한다(§3.4).
    `bank_code`   VARCHAR(3)  NOT NULL,
    `account_no`  VARCHAR(16) NOT NULL,
    `holder_name` VARCHAR(60) NOT NULL,
    -- NULL이면 정산 이체 대상이 아니다.
    `verified_at` DATETIME(6) NULL,
    `created_at`  DATETIME(6) NOT NULL,
    `updated_at`  DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_linked_account_user_no` (`user_id`, `account_no`),
    KEY `ix_linked_account_verified` (`user_id`, `verified_at`),
    CONSTRAINT `fk_linked_account_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.5 payment_method — 토스페이먼츠 빌링키 (카드 원문·CVC는 저장하지 않는다)
-- 등록 확정 전 창구간(status='ACTIVE' AND billing_key IS NULL)이 실제로 존재한다.
-- ---------------------------------------------------------------------------
CREATE TABLE `payment_method` (
    `id`                       BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`                  BIGINT       NOT NULL,
    -- 어떤 사용자 응답에도 나가지 않는다(§1.8). 등록 마커 커밋 시점에는 NULL이다.
    `billing_key`              VARCHAR(200) NULL,
    `issuer_code`              VARCHAR(20)  NOT NULL,
    `masked_number`            VARCHAR(16)  NOT NULL,
    `alias`                    VARCHAR(30)  NOT NULL,
    `provider_idempotency_key` VARCHAR(80)  NULL,
    `status`                   VARCHAR(30)  NOT NULL DEFAULT 'ACTIVE',
    -- 지연 해지가 서버 재시작 후에도 이어지도록 남긴다(AP-REG-008).
    `revocation_requested_at`  DATETIME(6)  NULL,
    `version`                  INT          NOT NULL DEFAULT 0,
    `created_at`               DATETIME(6)  NOT NULL,
    `updated_at`               DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_payment_method_billing_key` (`billing_key`),
    UNIQUE KEY `ux_payment_method_provider_idem` (`provider_idempotency_key`),
    KEY `ix_payment_method_user` (`user_id`, `status`),
    KEY `ix_payment_method_revocation` (`revocation_requested_at`),
    CONSTRAINT `fk_payment_method_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.6 listing — 매칭의 대상이며 행 잠금으로 이중 판매를 막는 동시성 경계
-- ---------------------------------------------------------------------------
CREATE TABLE `listing` (
    `id`                       BIGINT        NOT NULL AUTO_INCREMENT,
    `seller_id`                BIGINT        NOT NULL,
    -- 공연 축은 회차를 통해 결정된다.
    `session_id`               BIGINT        NOT NULL,
    `type`                     VARCHAR(20)   NOT NULL,
    -- 부분 구매가 없으므로 매칭에서 정확히 일치해야 한다(AP-MATCH-007).
    `quantity`                 INT           NOT NULL,
    `seat_type`                VARCHAR(20)   NOT NULL,
    `seat_grade`               VARCHAR(30)   NOT NULL,
    `floor`                    INT           NULL,
    `zone`                     VARCHAR(30)   NULL,
    `row_no`                   VARCHAR(20)   NULL,
    -- STANDING 입장번호 배열. RESERVED는 NULL (§3.6: 좌석유형에 따라 한 컬럼의 의미가 바뀌지 않게 분리).
    `entry_no`                 JSON          NULL,
    `seat_numbers`             JSON          NULL,
    `seller_attested_adjacent` BOOLEAN       NOT NULL DEFAULT FALSE,
    `delivery`                 JSON          NOT NULL,
    -- DUTCH는 NULL이고 단가를 항상 계산한다(수식이 곧 이력이다).
    `price`                    INT           NULL,
    `face_value`               INT           NOT NULL,
    `negotiable`               BOOLEAN       NOT NULL DEFAULT FALSE,
    `description`              VARCHAR(1000) NULL,
    `status`                   VARCHAR(30)   NOT NULL DEFAULT 'AVAILABLE',
    `reserved_buyer_id`        BIGINT        NULL,
    `reserved_until`           DATETIME(6)   NULL,
    -- 소프트 삭제(숨김). 모든 읽기 경로가 deleted_at IS NULL을 함께 확인한다.
    -- status는 비활성 직전 값 그대로 남는다 — SUSPENDED_BY_POLICY를 여기 쓰지 않는다(LIST-STATE-003).
    `deleted_at`               DATETIME(6)   NULL     DEFAULT NULL,
    -- non-null이면 reactivate가 항상 409이고 판매자 본인 목록에도 나타나지 않는다(LIST-STATE-009).
    `permanently_deleted_at`   DATETIME(6)   NULL     DEFAULT NULL,
    `version`                  INT           NOT NULL DEFAULT 0,
    -- 에이전트·복구 스캔 매칭의 매물 우선순위 축(AP-MATCH-003).
    `created_at`               DATETIME(6)   NOT NULL,
    `updated_at`               DATETIME(6)   NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_listing_seller` (`seller_id`, `status`),
    -- §4.3: 모든 읽기 경로가 deleted_at IS NULL을 함께 보므로 상태 바로 뒤에 넣는다.
    KEY `ix_listing_match` (`session_id`, `status`, `deleted_at`, `quantity`),
    KEY `ix_listing_recovery` (`status`, `deleted_at`, `created_at`, `id`),
    KEY `ix_listing_reservation` (`status`, `reserved_until`),
    CONSTRAINT `fk_listing_seller` FOREIGN KEY (`seller_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_listing_session` FOREIGN KEY (`session_id`) REFERENCES `performance_session` (`id`),
    CONSTRAINT `fk_listing_reserved_buyer` FOREIGN KEY (`reserved_buyer_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.7 listing_dutch — 공유 기본키로 1:1
-- 가격 갱신 UPDATE도 가격 변동 이력 테이블도 만들지 않는다. 수식이 곧 이력이다.
-- 현재가 = max(floor_price, start_price - step_amount × floor((now - started_at)/step_interval_min))
-- ---------------------------------------------------------------------------
CREATE TABLE `listing_dutch` (
    `listing_id`        BIGINT      NOT NULL,
    `start_price`       INT         NOT NULL,
    `floor_price`       INT         NOT NULL,
    `step_amount`       INT         NOT NULL,
    `step_interval_min` INT         NOT NULL,
    `started_at`        DATETIME(6) NOT NULL,
    PRIMARY KEY (`listing_id`),
    KEY `ix_dutch_started` (`started_at`),
    CONSTRAINT `fk_listing_dutch_listing` FOREIGN KEY (`listing_id`) REFERENCES `listing` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.8 agent — 자동구매 조건 한 줄 (스레드도 큐도 없다)
-- ---------------------------------------------------------------------------
CREATE TABLE `agent` (
    `id`                      BIGINT        NOT NULL AUTO_INCREMENT,
    `user_id`                 BIGINT        NOT NULL,
    `payment_method_id`       BIGINT        NOT NULL,
    `performance_id`          BIGINT        NOT NULL,
    -- NULL이면 전 회차 허용.
    `session_id`              BIGINT        NULL,
    `max_unit_price`          INT           NOT NULL,
    `quantity`                INT           NOT NULL,
    `seat_type`               VARCHAR(20)   NULL,
    -- 복수 선택 조건 셋만 JSON 배열이다. []는 제한 없음(동결된 canonical agent schema).
    `seat_grades`             JSON          NOT NULL DEFAULT (JSON_ARRAY()),
    `floors`                  JSON          NOT NULL DEFAULT (JSON_ARRAY()),
    `max_front_number`        INT           NULL,
    `adjacent_only`           BOOLEAN       NOT NULL DEFAULT FALSE,
    `delivery_methods`        JSON          NOT NULL DEFAULT (JSON_ARRAY()),
    `min_seller_review_score` DECIMAL(3, 2) NULL,
    -- 현재부터 최대 24시간이며 공연 마지막 회차 시작시각을 넘지 못한다(AP-REG-003).
    `expires_at`              DATETIME(6)   NOT NULL,
    `status`                  VARCHAR(30)   NOT NULL DEFAULT 'ACTIVE',
    `version`                 INT           NOT NULL DEFAULT 0,
    -- 우선순위 축. 수정·연장 시 현재 시각으로 갱신해 대기열 뒤로 이동한다(AP-REG-004).
    `created_at`              DATETIME(6)   NOT NULL,
    `updated_at`              DATETIME(6)   NOT NULL,
    PRIMARY KEY (`id`),
    -- §4.1 동결. 범위·OR 술어가 앞에 있어 우선순위 정렬은 filesort로 떨어진다(§4.1의 성능 한계 명시).
    KEY `ix_agent_candidate` (
        `status`, `performance_id`, `session_id`, `quantity`, `max_unit_price`, `created_at`, `id`
    ),
    KEY `ix_agent_user` (`user_id`, `status`),
    KEY `ix_agent_payment_method` (`payment_method_id`, `status`),
    KEY `ix_agent_expiry` (`status`, `expires_at`),
    CONSTRAINT `fk_agent_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_agent_payment_method` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_method` (`id`),
    CONSTRAINT `fk_agent_performance` FOREIGN KEY (`performance_id`) REFERENCES `performance` (`id`),
    CONSTRAINT `fk_agent_session` FOREIGN KEY (`session_id`) REFERENCES `performance_session` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.9 payment — 카드 승인 1회의 요청·결과와 금액 스냅샷 (토스페이먼츠 경계)
-- financial_operation 마커를 쓰지 않는다. provider_idempotency_key 재시도가 1차 복구 수단이다.
-- ---------------------------------------------------------------------------
CREATE TABLE `payment` (
    `listing_id`               BIGINT       NOT NULL,
    `id`                       BIGINT       NOT NULL AUTO_INCREMENT,
    -- 수동·가격제안 결제는 NULL이고, non-null 값은 유일하다.
    `agent_id`                 BIGINT       NULL,
    `buyer_id`                 BIGINT       NOT NULL,
    -- 자동구매의 정기결제 카드. 일반 카드 결제 경로는 NULL.
    `payment_method_id`        BIGINT       NULL,
    -- 체결 시각의 스냅샷. 더치 하락은 이 값을 바꾸지 않는다.
    `unit_price`               INT          NOT NULL,
    `quantity`                 INT          NOT NULL,
    `shipping_fee`             INT          NOT NULL,
    -- unit_price × quantity + shipping_fee. 카드 승인 요청 금액은 total_amount - points_used다.
    `total_amount`             INT          NOT NULL,
    `points_used`              INT          NOT NULL DEFAULT 0,
    -- 토스페이먼츠 호출의 Idempotency-Key. 재시도·재시작은 항상 같은 값을 재사용한다.
    `provider_idempotency_key` VARCHAR(80)  NULL,
    `provider_order_id`        VARCHAR(64)  NOT NULL,
    -- 환불(카드 취소) 호출의 대상 식별자다.
    `provider_payment_key`     VARCHAR(200) NULL,
    -- GETIT 자신의 API 계층 멱등성. idempotency_record.id를 FK 없이 논리 참조한다(§4.4 purge).
    -- 매칭 서비스가 시작한 자동구매 결제는 HTTP 요청이 없으므로 NULL.
    `idempotency_key`          CHAR(36)     NULL,
    -- 멱등 레코드 정리 후에도 결제 행 단독으로 같은 요청을 판별하기 위해 보존한다.
    `request_fingerprint`      CHAR(64)     NULL,
    `status`                   VARCHAR(30)  NOT NULL DEFAULT 'REQUESTED',
    `unknown_since`            DATETIME(6)  NULL,
    `created_at`               DATETIME(6)  NOT NULL,
    `updated_at`               DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_payment_provider_idem` (`provider_idempotency_key`),
    UNIQUE KEY `ux_payment_provider_order` (`provider_order_id`),
    -- 에이전트당 결제 하나. 이중 승인의 마지막 방어선 중 하나다(§4.2).
    UNIQUE KEY `ux_payment_agent` (`agent_id`),
    KEY `ix_payment_listing` (`listing_id`, `status`),
    KEY `ix_payment_buyer` (`buyer_id`, `created_at`),
    -- AP-PAY-002 직렬화 불변식: 같은 결제수단에 REQUESTED/UNKNOWN이 있으면 승인을 지연한다.
    KEY `ix_payment_method_open` (`payment_method_id`, `status`),
    KEY `ix_payment_recovery` (`status`, `unknown_since`, `updated_at`),
    KEY `ix_payment_idem` (`idempotency_key`),
    CONSTRAINT `fk_payment_listing` FOREIGN KEY (`listing_id`) REFERENCES `listing` (`id`),
    CONSTRAINT `fk_payment_agent` FOREIGN KEY (`agent_id`) REFERENCES `agent` (`id`),
    CONSTRAINT `fk_payment_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_payment_method` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_method` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.10 `order` — 체결된 주문과 에스크로 상태머신 (MySQL 예약어)
-- 자동확정 기준 시각은 listing → performance_session.starts_at + 24h로 조인해 계산하며
-- 별도 컬럼을 두지 않는다. 판매자는 listing.seller_id로 조회하므로 컬럼을 중복하지 않는다.
-- ---------------------------------------------------------------------------
CREATE TABLE `order` (
    `id`              BIGINT      NOT NULL AUTO_INCREMENT,
    `payment_id`      BIGINT      NOT NULL,
    `listing_id`      BIGINT      NOT NULL,
    `buyer_id`        BIGINT      NOT NULL,
    `agent_id`        BIGINT      NULL,
    -- 컬럼 정본은 price이며 API의 unitPrice가 이 컬럼에 대응한다(§1.9의 유일한 예외).
    `price`           INT         NOT NULL,
    `quantity`        INT         NOT NULL,
    `shipping_fee`    INT         NOT NULL,
    -- 정산액과 환불액이 모두 이 값이며 플랫폼 수수료는 0원이다.
    `total_amount`    INT         NOT NULL,
    -- 교집합에서 PIN → ONSITE → SHIPPING → OTHER 순서로 서버가 고른 실제 거래방식 하나.
    `delivery_method` VARCHAR(20) NOT NULL,
    `status`          VARCHAR(30) NOT NULL DEFAULT 'PAID',
    `version`         INT         NOT NULL DEFAULT 0,
    `created_at`      DATETIME(6) NOT NULL,
    `updated_at`      DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    -- 이 셋이 이중 승인·이중 판매·중복 주문의 마지막 방어선이다(§4.2).
    UNIQUE KEY `ux_order_payment` (`payment_id`),
    UNIQUE KEY `ux_order_listing` (`listing_id`),
    UNIQUE KEY `ux_order_agent` (`agent_id`),
    KEY `ix_order_buyer` (`buyer_id`, `status`),
    KEY `ix_order_autoconfirm` (`status`, `created_at`),
    CONSTRAINT `fk_order_payment` FOREIGN KEY (`payment_id`) REFERENCES `payment` (`id`),
    CONSTRAINT `fk_order_listing` FOREIGN KEY (`listing_id`) REFERENCES `listing` (`id`),
    CONSTRAINT `fk_order_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_order_agent` FOREIGN KEY (`agent_id`) REFERENCES `agent` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.11 settlement — 판매자 인증 계좌로의 정산 이체 (SSAFY 금융망 경계)
-- 플랫폼 정산 계좌는 DB 엔터티가 아니라 애플리케이션 설정값이다(§3.11).
-- ---------------------------------------------------------------------------
CREATE TABLE `settlement` (
    `id`                          BIGINT      NOT NULL AUTO_INCREMENT,
    `order_id`                    BIGINT      NOT NULL,
    `seller_id`                   BIGINT      NOT NULL,
    -- 2026-09-01 개정으로 NOT NULL이다. 매물 등록 자체가 인증 계좌를 전제한다(LIST-REG-007).
    `linked_account_id`           BIGINT      NOT NULL,
    -- order.total_amount 전액(상품금액 + 배송비, 수수료 0원).
    `amount`                      INT         NOT NULL,
    -- 이체 요약 텍스트에 기록해 응답 유실 시 계좌 거래 내역에서 원거래를 찾는 상관 키.
    `provider_request_id`         CHAR(36)    NOT NULL,
    `institution_tx_id`           VARCHAR(20) NOT NULL,
    `provider_transaction_id`     VARCHAR(32) NULL,
    -- non-null이면 그 작업에 두 번째 이체를 발행하지 않는다.
    `provider_request_started_at` DATETIME(6) NULL,
    `status`                      VARCHAR(30) NOT NULL DEFAULT 'REQUESTED',
    `created_at`                  DATETIME(6) NOT NULL,
    `updated_at`                  DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_settlement_order` (`order_id`),
    UNIQUE KEY `ux_settlement_provider_request` (`provider_request_id`),
    UNIQUE KEY `ux_settlement_institution` (`institution_tx_id`),
    KEY `ix_settlement_seller` (`seller_id`, `status`),
    KEY `ix_settlement_recovery` (`status`, `updated_at`),
    CONSTRAINT `fk_settlement_order` FOREIGN KEY (`order_id`) REFERENCES `order` (`id`),
    CONSTRAINT `fk_settlement_seller` FOREIGN KEY (`seller_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_settlement_linked_account` FOREIGN KEY (`linked_account_id`) REFERENCES `linked_account` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.12 refund — 토스페이먼츠 카드 결제 취소
-- linked_account가 필요 없다. payment.provider_payment_key만으로 실행된다.
-- 문서 어디든 환불이 "계좌 이체"나 "구매자 인증 계좌"로 등장하면 그건 결함이다(CLAUDE.md).
-- ---------------------------------------------------------------------------
CREATE TABLE `refund` (
    `id`                       BIGINT       NOT NULL AUTO_INCREMENT,
    -- 승인 보상 환불만 NULL이다(주문이 존재하지 않으므로).
    `order_id`                 BIGINT       NULL,
    `payment_id`               BIGINT       NOT NULL,
    -- 배송비를 포함한 결제 전액. 부분 환불은 없다.
    `amount`                   INT          NOT NULL,
    -- SELLER_CANCEL · DISPUTE_BUYER_WON · APPROVAL_COMPENSATION
    `cause`                    VARCHAR(30)  NOT NULL,
    `provider_idempotency_key` VARCHAR(80)  NULL,
    -- 토스페이먼츠 취소 응답 cancels[].transactionKey.
    `provider_cancel_key`      VARCHAR(200) NULL,
    `status`                   VARCHAR(30)  NOT NULL DEFAULT 'REQUESTED',
    `created_at`               DATETIME(6)  NOT NULL,
    `updated_at`               DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    -- MySQL의 다중 NULL 유니크 의미 아래에서 "주문당 환불 최대 하나"를 강제한다(§4.2).
    UNIQUE KEY `ux_refund_order` (`order_id`),
    UNIQUE KEY `ux_refund_payment` (`payment_id`),
    UNIQUE KEY `ux_refund_provider_idem` (`provider_idempotency_key`),
    KEY `ix_refund_recovery` (`status`, `updated_at`),
    CONSTRAINT `fk_refund_order` FOREIGN KEY (`order_id`) REFERENCES `order` (`id`),
    CONSTRAINT `fk_refund_payment` FOREIGN KEY (`payment_id`) REFERENCES `payment` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.13 financial_operation — SSAFY 금융망 변경 호출의 durable 마커
-- owner_type은 LINKED_ACCOUNT·SETTLEMENT 둘뿐이다.
-- payment_method·payment·refund(토스페이먼츠)는 이 테이블을 전혀 쓰지 않는다.
-- 소유 참조는 다형이므로 FK를 두지 않는다(§4.4).
-- ---------------------------------------------------------------------------
CREATE TABLE `financial_operation` (
    `id`                      BIGINT      NOT NULL AUTO_INCREMENT,
    `owner_type`              VARCHAR(30) NOT NULL,
    `owner_id`                BIGINT      NOT NULL,
    -- ACCOUNT_AUTH_OPEN · ACCOUNT_AUTH_CHECK · ACCOUNT_TRANSFER · HISTORY_LOOKUP
    `operation_type`          VARCHAR(30) NOT NULL,
    -- 원 mutation은 NULL. 조회·재시도는 원 작업을 참조한다.
    `parent_operation_id`     BIGINT      NULL,
    `provider_request_id`     CHAR(36)    NOT NULL,
    -- PREPARED에서 채번해 커밋하며 작업마다 새 값을 쓰고 재사용하지 않는다.
    `institution_tx_id`       VARCHAR(20) NOT NULL,
    `provider_transaction_id` VARCHAR(32) NULL,
    -- non-null이면 이 작업의 mutation을 다시 보내지 않는다. STARTED 이후엔 자식 작업만 만든다.
    `request_started_at`      DATETIME(6) NULL,
    `status`                  VARCHAR(30) NOT NULL DEFAULT 'PREPARED',
    `created_at`              DATETIME(6) NOT NULL,
    `updated_at`              DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_financial_operation_request` (`provider_request_id`),
    UNIQUE KEY `ux_financial_operation_institution` (`institution_tx_id`),
    KEY `ix_fin_op_owner` (`owner_type`, `owner_id`, `created_at`),
    KEY `ix_fin_op_parent` (`parent_operation_id`),
    KEY `ix_fin_op_status` (`status`, `updated_at`),
    CONSTRAINT `fk_fin_op_parent` FOREIGN KEY (`parent_operation_id`) REFERENCES `financial_operation` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.14 notification — 웹 알림 원본
-- 트랜잭션 안에서 저장하고 SMS는 커밋 이후(afterCommit)에 발송한다.
-- SMS 발송 결과는 저장하지 않는다(AP-NOTIFY-002).
-- ---------------------------------------------------------------------------
CREATE TABLE `notification` (
    `id`         BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`    BIGINT       NOT NULL,
    `type`       VARCHAR(40)  NOT NULL,
    -- 관련 리소스 PK. 논리 참조이므로 FK를 두지 않는다(§4.4).
    `ref_id`     BIGINT       NULL,
    `title`      VARCHAR(120) NOT NULL,
    -- 제공자 원문 payload·카드번호·CVC·기관 인증정보·내부 식별자를 넣지 않는다(§1.8).
    `body`       VARCHAR(500) NOT NULL,
    `read_at`    DATETIME(6)  NULL,
    `created_at` DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_notification_user` (`user_id`, `created_at`),
    CONSTRAINT `fk_notification_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.15 price_offer (공유 경계) — 가격제안과 10분 예약
-- 2026-09-01 개정: 제안은 채팅방을 거치지 않고 매물에 직접 생성된다. chat_room과 아무 연결이 없다.
-- ---------------------------------------------------------------------------
CREATE TABLE `price_offer` (
    `id`            BIGINT      NOT NULL AUTO_INCREMENT,
    `listing_id`    BIGINT      NOT NULL,
    -- 구매자별·매물별 최대 3회, 동시 PENDING 하나. 애플리케이션이 강제한다.
    `buyer_id`      BIGINT      NOT NULL,
    `offered_price` INT         NOT NULL,
    `status`        VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    -- ACCEPTED 이후의 10분 예약 만료 시각.
    `expires_at`    DATETIME(6) NULL,
    `created_at`    DATETIME(6) NOT NULL,
    `updated_at`    DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_price_offer_listing` (`listing_id`, `status`),
    KEY `ix_price_offer_buyer` (`buyer_id`, `listing_id`),
    KEY `ix_price_offer_expiry` (`status`, `expires_at`),
    CONSTRAINT `fk_price_offer_listing` FOREIGN KEY (`listing_id`) REFERENCES `listing` (`id`),
    CONSTRAINT `fk_price_offer_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.16 dispute (공유 경계)
-- 주문당 OPEN 분쟁은 하나이며 애플리케이션이 보장한다. 심사 결과를 뒤집는 경로는 없다.
-- ---------------------------------------------------------------------------
CREATE TABLE `dispute` (
    `id`          BIGINT        NOT NULL AUTO_INCREMENT,
    `order_id`    BIGINT        NOT NULL,
    `reason`      VARCHAR(40)   NOT NULL,
    `description` VARCHAR(1000) NOT NULL,
    -- OPEN · RESOLVED
    `status`      VARCHAR(20)   NOT NULL DEFAULT 'OPEN',
    -- BUYER_WON · SELLER_WON. RESOLVED일 때만 non-null(§4.5).
    `resolution`  VARCHAR(20)   NULL,
    `resolved_by` BIGINT        NULL,
    `resolved_at` DATETIME(6)   NULL,
    `version`     INT           NOT NULL DEFAULT 0,
    `created_at`  DATETIME(6)   NOT NULL,
    `updated_at`  DATETIME(6)   NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_dispute_order` (`order_id`, `status`),
    CONSTRAINT `fk_dispute_order` FOREIGN KEY (`order_id`) REFERENCES `order` (`id`),
    CONSTRAINT `fk_dispute_resolved_by` FOREIGN KEY (`resolved_by`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.17 dispute_evidence (공유 경계)
-- 파일은 앱 서버 로컬 디스크, DB에는 경로·원본명·MIME·크기만 남는다.
-- 영상과 이미지는 같은 테이블에서 mime_type으로만 구분한다(새 테이블 없음, ESCROW-DISPUTE-003).
-- ---------------------------------------------------------------------------
CREATE TABLE `dispute_evidence` (
    `id`            BIGINT       NOT NULL AUTO_INCREMENT,
    `dispute_id`    BIGINT       NOT NULL,
    -- 비노출. 사용자에게는 다운로드 엔드포인트로만 제공한다(§1.8).
    `file_path`     VARCHAR(512) NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    -- image/jpeg · image/png · video/mp4만 허용. 확장자가 아니라 실제 MIME으로 판정한다.
    `mime_type`     VARCHAR(100) NOT NULL,
    `size`          INT          NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_dispute_evidence_dispute` (`dispute_id`),
    CONSTRAINT `fk_dispute_evidence_dispute` FOREIGN KEY (`dispute_id`) REFERENCES `dispute` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.18 seller_violation — 확정된 허위 연석 위반 이력
-- 벌금·보증금·잔액 차감 컬럼은 만들지 않으며 user.review_score도 직접 차감하지 않는다(AP-ORDER-006).
-- ---------------------------------------------------------------------------
CREATE TABLE `seller_violation` (
    `id`               BIGINT      NOT NULL AUTO_INCREMENT,
    `seller_id`        BIGINT      NOT NULL,
    `dispute_id`       BIGINT      NOT NULL,
    -- FALSE_ADJACENCY 하나뿐이다.
    `type`             VARCHAR(30) NOT NULL,
    -- 누적 확정 횟수. 1회 7일, 2회 30일, 3회 이상 영구 정지를 결정한다.
    `sequence_no`      INT         NOT NULL,
    -- 임시 정지 종료 시각. 영구 정지는 NULL.
    `suspended_until`  DATETIME(6) NULL,
    `created_at`       DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    -- 한 분쟁이 두 번 제재를 만들지 못하게 한다.
    UNIQUE KEY `ux_seller_violation_dispute` (`dispute_id`),
    UNIQUE KEY `ux_seller_violation_sequence` (`seller_id`, `sequence_no`),
    CONSTRAINT `fk_seller_violation_seller` FOREIGN KEY (`seller_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_seller_violation_dispute` FOREIGN KEY (`dispute_id`) REFERENCES `dispute` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.19 idempotency_record — HTTP 멱등 레코드
-- 기본키가 VARCHAR 계열인 유일한 엔터티다. payment.idempotency_key가 논리적으로만 참조한다.
-- `key`는 MySQL 예약어다. 재생은 version·상태 검사보다 앞선다(trade-api.md §1.5).
-- ---------------------------------------------------------------------------
CREATE TABLE `idempotency_record` (
    `id`                  CHAR(36)     NOT NULL,
    `owner_user_id`       BIGINT       NOT NULL,
    `operation`           VARCHAR(60)  NOT NULL,
    `resource_type`       VARCHAR(40)  NOT NULL,
    -- 생성 결과가 나오기 전에는 NULL이다.
    `resource_id`         BIGINT       NULL,
    -- 항상 non-null. 기존 리소스는 <TYPE>:<id>, 생성 명령은 CREATE:<정규 라우트 템플릿>.
    `resource_scope_key`  VARCHAR(120) NOT NULL,
    `method`              VARCHAR(10)  NOT NULL,
    -- 실제 파라미터가 박힌 경로 원문을 저장하지 않는다.
    `route_template`      VARCHAR(200) NOT NULL,
    `key`                 VARCHAR(200) NOT NULL,
    `request_fingerprint` CHAR(64)     NOT NULL,
    -- 2xx와 4xx만 저장한다. 처리 중이면 NULL이다.
    `response_status`     INT          NULL,
    `response_headers`    JSON         NULL,
    `response_body`       JSON         NULL,
    `created_at`          DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_idempotency_scope` (
        `owner_user_id`, `method`, `route_template`, `resource_scope_key`, `key`
    ),
    -- 보관 기간 경과분 정리에 사용한다. 이 정리 때문에 payment가 FK를 걸지 않는다(§4.4).
    KEY `ix_idempotency_created` (`created_at`),
    CONSTRAINT `fk_idempotency_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.20 phone_verification (계정 영역)
-- 6자리·3분 만료·5회 실패 후 폐기(ACC-PHONE-002). 코드 원문은 저장하지 않는다.
-- 수정 대상이 아니므로 version과 updated_at을 두지 않는다.
-- ---------------------------------------------------------------------------
CREATE TABLE `phone_verification` (
    `id`            BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`       BIGINT       NOT NULL,
    `phone_number`  VARCHAR(20)  NOT NULL,
    `code_hash`     VARCHAR(100) NOT NULL,
    `expires_at`    DATETIME(6)  NOT NULL,
    `attempt_count` INT          NOT NULL DEFAULT 0,
    `consumed_at`   DATETIME(6)  NULL,
    `created_at`    DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_phone_verification_user` (`user_id`, `created_at`),
    CONSTRAINT `fk_phone_verification_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.21 performance_sync_run (공연 카탈로그 영역) — KOPIS 주간 적재 1회의 통계
-- 수정·삭제가 없으므로 version과 updated_at을 두지 않는다(PERF-BATCH-006).
-- ---------------------------------------------------------------------------
CREATE TABLE `performance_sync_run` (
    `id`               BIGINT      NOT NULL AUTO_INCREMENT,
    `started_at`       DATETIME(6) NOT NULL,
    -- 진행 중이면 NULL.
    `finished_at`      DATETIME(6) NULL,
    `attempted_count`  INT         NOT NULL,
    `created_count`    INT         NOT NULL,
    `updated_count`    INT         NOT NULL,
    `skipped_count`    INT         NOT NULL,
    -- 일일 호출 한도 소진으로 정상 종료했는지.
    `budget_exhausted` BOOLEAN     NOT NULL,
    -- 원소는 { "kopisId": ..., "reason": ... }이며 KOPIS 응답 원문을 담지 않는다.
    `failures`         JSON        NOT NULL DEFAULT (JSON_ARRAY()),
    `created_at`       DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_sync_run_started` (`started_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.22 chat_room (채팅 영역)
-- 주문 생성 트랜잭션이 방을 만들면서 order_id를 함께 채운다. NULL 상태가 없다(OFFER-CHAT-001).
-- 판매자는 listing.seller_id로 결정되므로 컬럼을 두지 않는다.
-- 두 last_read_message_id는 논리 참조다 — 순환 FK를 만들지 않기 위해서다(§4.4).
-- ---------------------------------------------------------------------------
CREATE TABLE `chat_room` (
    `id`                          BIGINT      NOT NULL AUTO_INCREMENT,
    `listing_id`                  BIGINT      NOT NULL,
    `buyer_id`                    BIGINT      NOT NULL,
    `order_id`                    BIGINT      NOT NULL,
    `seller_last_read_message_id` BIGINT      NULL,
    `buyer_last_read_message_id`  BIGINT      NULL,
    `created_at`                  DATETIME(6) NOT NULL,
    `updated_at`                  DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    -- 매물 × 구매자 조합마다 방 하나.
    UNIQUE KEY `ux_chat_room_listing_buyer` (`listing_id`, `buyer_id`),
    KEY `ix_chat_room_buyer` (`buyer_id`, `updated_at`),
    CONSTRAINT `fk_chat_room_listing` FOREIGN KEY (`listing_id`) REFERENCES `listing` (`id`),
    CONSTRAINT `fk_chat_room_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_chat_room_order` FOREIGN KEY (`order_id`) REFERENCES `order` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.23 chat_message (채팅 영역)
-- 수정·삭제가 없어 version도 updated_at도 없다. 가격제안은 이 테이블에 행을 만들지 않는다.
-- ---------------------------------------------------------------------------
CREATE TABLE `chat_message` (
    `id`         BIGINT        NOT NULL AUTO_INCREMENT,
    `room_id`    BIGINT        NOT NULL,
    `sender_id`  BIGINT        NOT NULL,
    -- TEXT · IMAGE
    `type`       VARCHAR(20)   NOT NULL,
    -- type = TEXT일 때 필수이며 공백만으로 이루어진 값을 금지한다(애플리케이션 검증). IMAGE는 NULL.
    `text`       VARCHAR(2000) NULL,
    `created_at` DATETIME(6)   NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_chat_message_room` (`room_id`, `created_at`, `id`),
    CONSTRAINT `fk_chat_message_room` FOREIGN KEY (`room_id`) REFERENCES `chat_room` (`id`),
    CONSTRAINT `fk_chat_message_sender` FOREIGN KEY (`sender_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.24 chat_message_image (채팅 영역) — 메시지당 1~5장, 장당 5MB 이하
-- ---------------------------------------------------------------------------
CREATE TABLE `chat_message_image` (
    `id`            BIGINT       NOT NULL AUTO_INCREMENT,
    `message_id`    BIGINT       NOT NULL,
    -- 비노출. 사용자에게는 다운로드 경로로만 제공한다.
    `file_path`     VARCHAR(512) NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    -- image/jpeg · image/png만 허용. 확장자가 아니라 바이트 스니핑 결과로 판정한다.
    `mime_type`     VARCHAR(100) NOT NULL,
    `size`          INT          NOT NULL,
    `created_at`    DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_chat_message_image_message` (`message_id`),
    CONSTRAINT `fk_chat_message_image_message` FOREIGN KEY (`message_id`) REFERENCES `chat_message` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.25 review — 구매확정 주문에 대한 구매자의 판매자 평가 1건
-- user.review_score가 이 테이블 score 평균의 캐시다. 수정·삭제가 없다(ACC-REV-004).
-- ---------------------------------------------------------------------------
CREATE TABLE `review` (
    `id`          BIGINT        NOT NULL AUTO_INCREMENT,
    `order_id`    BIGINT        NOT NULL,
    `reviewer_id` BIGINT        NOT NULL,
    `seller_id`   BIGINT        NOT NULL,
    -- 1~5 정수. 애플리케이션이 검증한다.
    `score`       INT           NOT NULL,
    `comment`     VARCHAR(1000) NULL,
    `created_at`  DATETIME(6)   NOT NULL,
    PRIMARY KEY (`id`),
    -- 주문당 리뷰 하나.
    UNIQUE KEY `ux_review_order` (`order_id`),
    KEY `ix_review_seller` (`seller_id`, `created_at`, `id`),
    CONSTRAINT `fk_review_order` FOREIGN KEY (`order_id`) REFERENCES `order` (`id`),
    CONSTRAINT `fk_review_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `user` (`id`),
    CONSTRAINT `fk_review_seller` FOREIGN KEY (`seller_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.26 user_session (계정 영역) — 리프레시 토큰 해시
-- 토큰 원문은 저장하지 않는다. 어떤 API 응답에도 실리지 않는다(ACC-AUTH-006·007).
-- ---------------------------------------------------------------------------
CREATE TABLE `user_session` (
    `id`                 BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`            BIGINT       NOT NULL,
    `refresh_token_hash` VARCHAR(255) NOT NULL,
    `expires_at`         DATETIME(6)  NOT NULL,
    -- 회전(재사용 방지) 또는 로그아웃으로 폐기된 시각. 미폐기는 NULL.
    `revoked_at`         DATETIME(6)  NULL,
    `created_at`         DATETIME(6)  NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `ux_user_session_token` (`refresh_token_hash`),
    KEY `ix_user_session_user` (`user_id`, `revoked_at`),
    CONSTRAINT `fk_user_session_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.27 point_transaction (2026-09-01 신설) — 수정·삭제가 없는 순수 원장
-- user.point_balance가 이 테이블 amount 합계의 캐시다. 자동구매는 포인트를 쓰지 않는다.
-- ---------------------------------------------------------------------------
CREATE TABLE `point_transaction` (
    `id`         BIGINT      NOT NULL AUTO_INCREMENT,
    `user_id`    BIGINT      NOT NULL,
    -- 양수 = 적립, 음수 = 사용·취소. 0은 만들지 않는다.
    `amount`     INT         NOT NULL,
    -- PENALTY_COMPENSATION · PURCHASE_REDEMPTION · REDEMPTION_REVERSED
    `reason`     VARCHAR(30) NOT NULL,
    -- 논리 참조. PENALTY_COMPENSATION은 cancellation_penalty.id, 나머지는 `order`.id.
    `ref_id`     BIGINT      NOT NULL,
    `created_at` DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `ix_point_transaction_user` (`user_id`, `created_at`),
    CONSTRAINT `fk_point_transaction_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- §3.28 cancellation_penalty (2026-09-01 신설) — 판매자 취소 시 카드로 걷는 페널티
-- payment를 재사용하지 않는 이유: payment는 "구매자가 매물에 결제"라는 의미가 고정돼 있는데
-- 이 청구는 판매자가 플랫폼에 내는 돈이라 의미가 다르다(§3.28).
-- 청구 대상 billing_key는 payment_method에서 그 판매자의 ACTIVE 행을 그대로 쓴다.
-- ---------------------------------------------------------------------------
CREATE TABLE `cancellation_penalty` (
    `id`                       BIGINT      NOT NULL AUTO_INCREMENT,
    `order_id`                 BIGINT      NOT NULL,
    `seller_id`                BIGINT      NOT NULL,
    -- floor(order.total_amount × 0.1)
    `amount`                   INT         NOT NULL,
    `provider_idempotency_key` VARCHAR(80) NULL,
    `provider_payment_key`     VARCHAR(64) NULL,
    -- payment.status와 같은 어휘를 쓴다.
    `status`                   VARCHAR(30) NOT NULL DEFAULT 'REQUESTED',
    `created_at`               DATETIME(6) NOT NULL,
    `updated_at`               DATETIME(6) NOT NULL,
    PRIMARY KEY (`id`),
    -- 판매자 취소로 종결된 주문당 정확히 하나.
    UNIQUE KEY `ux_cancellation_penalty_order` (`order_id`),
    UNIQUE KEY `ux_cancellation_penalty_provider_idem` (`provider_idempotency_key`),
    KEY `ix_cancellation_penalty_seller` (`seller_id`, `status`),
    KEY `ix_cancellation_penalty_recovery` (`status`, `updated_at`),
    CONSTRAINT `fk_cancellation_penalty_order` FOREIGN KEY (`order_id`) REFERENCES `order` (`id`),
    CONSTRAINT `fk_cancellation_penalty_seller` FOREIGN KEY (`seller_id`) REFERENCES `user` (`id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
