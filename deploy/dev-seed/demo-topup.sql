-- 개발 서버 시연 데이터 덧붙이기 (2026-09-23)
--
-- 대상은 개발 컨테이너 getit-dev-mysql 하나뿐이다. 운영(getit-mysql)에 넣지 않는다.
-- INSERT만 한다. 예외는 두 가지이고 둘 다 "이 스크립트가 넣은 행에서 다시 계산한 캐시"다.
--   1) user.point_balance  — point_transaction 합계 캐시(ERD §3.27)
--   2) user.review_score   — review.score 평균 캐시(ERD §3.25)
--   3) 이 스크립트가 넣은 ACTIVE 자동구매의 expires_at 연장(재실행 시)
-- 기존 행은 건드리지 않는다. DELETE·TRUNCATE·DROP 없음.
--
-- 여러 번 돌려도 안전하다. 이 스크립트가 넣은 행은 created_at의 마이크로초가
-- 909000~909999 구간이라는 표식을 갖는다. 각 블록은 그 표식을 먼저 세고 0일 때만 INSERT한다.
--
-- 시각 규칙(README): DATETIME(6)은 전부 UTC 벽시계다. NOW()를 쓰지 않는다.
-- 아래 리터럴은 전부 UTC이고, 현재 시각이 필요한 곳은 UTC_TIMESTAMP(6)를 쓴다.

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------
-- 1. 주문 체인 넷. 포인트 원장·후기·채팅이 붙을 자리를 만든다.
--    point_transaction.ref_id는 논리 참조라 대상 행이 실제로 있어야 한다
--    (PENALTY_COMPENSATION → cancellation_penalty.id,
--     PURCHASE_REDEMPTION → `order`.id).
--    주요 계정 id 8·14는 주문이 하나도 없어서 원장을 붙일 곳이 없었다.
-- ---------------------------------------------------------------------------

-- 1-1. id 8 구매 → 판매자 취소로 종결된 주문 (보상 포인트의 근거)
SET @l1 := (SELECT id FROM listing WHERE created_at = '2026-09-11 01:20:00.909001');
INSERT INTO listing (seller_id, session_id, type, quantity, seat_type, seat_grade, floor, zone, row_no,
                     seat_numbers, seller_attested_adjacent, delivery, price, face_value, negotiable,
                     description, status, created_at, updated_at)
SELECT 1, 8, 'NORMAL', 1, 'RESERVED', 'S석', 2, 'B구역', '7', JSON_ARRAY(14), 0, JSON_ARRAY('PIN'),
       38000, 45000, 0, '개인 사정으로 못 가게 되어 양도합니다. 예매처 PIN 그대로 넘겨드려요.',
       'SOLD', '2026-09-11 01:20:00.909001', '2026-09-13 02:40:00.909001'
WHERE @l1 IS NULL;
SET @l1 := (SELECT id FROM listing WHERE created_at = '2026-09-11 01:20:00.909001');

SET @p1 := (SELECT id FROM payment WHERE created_at = '2026-09-12 05:02:11.909011');
INSERT INTO payment (listing_id, agent_id, buyer_id, payment_method_id, unit_price, quantity, shipping_fee,
                     total_amount, points_used, provider_order_id, provider_payment_key, status,
                     created_at, updated_at)
SELECT @l1, NULL, 8, 13, 38000, 1, 0, 38000, 0, 'devseed-20260923-b8-cancel',
       'devseed_pk_b8_cancel', 'CANCELLED', '2026-09-12 05:02:11.909011', '2026-09-13 02:40:00.909011'
WHERE @p1 IS NULL;
SET @p1 := (SELECT id FROM payment WHERE created_at = '2026-09-12 05:02:11.909011');

SET @o1 := (SELECT id FROM `order` WHERE created_at = '2026-09-12 05:02:12.909021');
INSERT INTO `order` (payment_id, listing_id, buyer_id, agent_id, price, quantity, shipping_fee,
                     total_amount, delivery_method, status, created_at, updated_at)
SELECT @p1, @l1, 8, NULL, 38000, 1, 0, 38000, 'PIN', 'CANCELLED',
       '2026-09-12 05:02:12.909021', '2026-09-13 02:40:00.909021'
WHERE @o1 IS NULL;
SET @o1 := (SELECT id FROM `order` WHERE created_at = '2026-09-12 05:02:12.909021');

SET @cp1 := (SELECT id FROM cancellation_penalty WHERE created_at = '2026-09-13 02:40:00.909031');
INSERT INTO cancellation_penalty (order_id, seller_id, amount, provider_idempotency_key,
                                  provider_payment_key, status, created_at, updated_at)
SELECT @o1, 1, 3800, 'devseed-20260923-penalty-b8', 'devseed_pk_penalty_b8', 'SUCCEEDED',
       '2026-09-13 02:40:00.909031', '2026-09-13 02:40:01.909031'
WHERE @cp1 IS NULL;
SET @cp1 := (SELECT id FROM cancellation_penalty WHERE created_at = '2026-09-13 02:40:00.909031');

-- 1-2. id 8 구매 → 정상 종결(CONFIRMED). 포인트 사용·후기·채팅이 여기 붙는다
SET @l2 := (SELECT id FROM listing WHERE created_at = '2026-09-12 00:45:00.909002');
INSERT INTO listing (seller_id, session_id, type, quantity, seat_type, seat_grade, floor, zone, row_no,
                     seat_numbers, seller_attested_adjacent, delivery, price, face_value, negotiable,
                     description, status, created_at, updated_at)
SELECT 2, 74, 'NORMAL', 1, 'RESERVED', '전석', 2, 'A구역', '3', JSON_ARRAY(21), 0, JSON_ARRAY('ONSITE'),
       42000, 50000, 1, '2층이지만 정면이라 시야 깨끗합니다. 공연장 앞에서 직접 드릴게요.',
       'SOLD', '2026-09-12 00:45:00.909002', '2026-09-17 09:10:00.909002'
WHERE @l2 IS NULL;
SET @l2 := (SELECT id FROM listing WHERE created_at = '2026-09-12 00:45:00.909002');

SET @p2 := (SELECT id FROM payment WHERE created_at = '2026-09-13 06:10:00.909012');
INSERT INTO payment (listing_id, agent_id, buyer_id, payment_method_id, unit_price, quantity, shipping_fee,
                     total_amount, points_used, provider_order_id, provider_payment_key, status,
                     created_at, updated_at)
SELECT @l2, NULL, 8, 13, 42000, 1, 0, 42000, 3000, 'devseed-20260923-b8-confirm',
       'devseed_pk_b8_confirm', 'SUCCEEDED', '2026-09-13 06:10:00.909012', '2026-09-13 06:10:02.909012'
WHERE @p2 IS NULL;
SET @p2 := (SELECT id FROM payment WHERE created_at = '2026-09-13 06:10:00.909012');

SET @o2 := (SELECT id FROM `order` WHERE created_at = '2026-09-13 06:10:01.909022');
INSERT INTO `order` (payment_id, listing_id, buyer_id, agent_id, price, quantity, shipping_fee,
                     total_amount, delivery_method, status, created_at, updated_at)
SELECT @p2, @l2, 8, NULL, 42000, 1, 0, 42000, 'ONSITE', 'CONFIRMED',
       '2026-09-13 06:10:01.909022', '2026-09-17 09:10:00.909022'
WHERE @o2 IS NULL;
SET @o2 := (SELECT id FROM `order` WHERE created_at = '2026-09-13 06:10:01.909022');

-- 1-3. id 14 구매 → 판매자 취소로 종결
SET @l3 := (SELECT id FROM listing WHERE created_at = '2026-09-05 02:00:00.909003');
INSERT INTO listing (seller_id, session_id, type, quantity, seat_type, seat_grade, floor, zone, row_no,
                     seat_numbers, seller_attested_adjacent, delivery, price, face_value, negotiable,
                     description, status, created_at, updated_at)
SELECT 3, 10, 'NORMAL', 1, 'RESERVED', 'R석', 1, '가구역', '5', JSON_ARRAY(8), 0, JSON_ARRAY('PIN'),
       45000, 55000, 0, '1층 앞쪽 통로석입니다. 결제 확인되면 바로 예매번호 보내드려요.',
       'SOLD', '2026-09-05 02:00:00.909003', '2026-09-07 04:15:00.909003'
WHERE @l3 IS NULL;
SET @l3 := (SELECT id FROM listing WHERE created_at = '2026-09-05 02:00:00.909003');

SET @p3 := (SELECT id FROM payment WHERE created_at = '2026-09-06 03:30:00.909013');
INSERT INTO payment (listing_id, agent_id, buyer_id, payment_method_id, unit_price, quantity, shipping_fee,
                     total_amount, points_used, provider_order_id, provider_payment_key, status,
                     created_at, updated_at)
SELECT @l3, NULL, 14, 16, 45000, 1, 0, 45000, 0, 'devseed-20260923-u14-cancel',
       'devseed_pk_u14_cancel', 'CANCELLED', '2026-09-06 03:30:00.909013', '2026-09-07 04:15:00.909013'
WHERE @p3 IS NULL;
SET @p3 := (SELECT id FROM payment WHERE created_at = '2026-09-06 03:30:00.909013');

SET @o3 := (SELECT id FROM `order` WHERE created_at = '2026-09-06 03:30:01.909023');
INSERT INTO `order` (payment_id, listing_id, buyer_id, agent_id, price, quantity, shipping_fee,
                     total_amount, delivery_method, status, created_at, updated_at)
SELECT @p3, @l3, 14, NULL, 45000, 1, 0, 45000, 'PIN', 'CANCELLED',
       '2026-09-06 03:30:01.909023', '2026-09-07 04:15:00.909023'
WHERE @o3 IS NULL;
SET @o3 := (SELECT id FROM `order` WHERE created_at = '2026-09-06 03:30:01.909023');

SET @cp2 := (SELECT id FROM cancellation_penalty WHERE created_at = '2026-09-07 04:15:00.909033');
INSERT INTO cancellation_penalty (order_id, seller_id, amount, provider_idempotency_key,
                                  provider_payment_key, status, created_at, updated_at)
SELECT @o3, 3, 4500, 'devseed-20260923-penalty-u14', 'devseed_pk_penalty_u14', 'SUCCEEDED',
       '2026-09-07 04:15:00.909033', '2026-09-07 04:15:01.909033'
WHERE @cp2 IS NULL;
SET @cp2 := (SELECT id FROM cancellation_penalty WHERE created_at = '2026-09-07 04:15:00.909033');

-- 1-4. id 14 구매 → 정상 종결(CONFIRMED), 배송 거래
SET @l4 := (SELECT id FROM listing WHERE created_at = '2026-09-10 01:05:00.909004');
INSERT INTO listing (seller_id, session_id, type, quantity, seat_type, seat_grade, floor, zone, row_no,
                     entry_no, seller_attested_adjacent, delivery, price, face_value, negotiable,
                     description, status, created_at, updated_at)
SELECT 4, 32, 'NORMAL', 1, 'STANDING', '전석', NULL, NULL, NULL, JSON_ARRAY(37), 0, JSON_ARRAY('SHIPPING'),
       33000, 40000, 0, '입장번호 37번입니다. 실물 티켓이라 등기로 보내드려요.',
       'SOLD', '2026-09-10 01:05:00.909004', '2026-09-16 07:20:00.909004'
WHERE @l4 IS NULL;
SET @l4 := (SELECT id FROM listing WHERE created_at = '2026-09-10 01:05:00.909004');

SET @p4 := (SELECT id FROM payment WHERE created_at = '2026-09-11 02:22:00.909014');
INSERT INTO payment (listing_id, agent_id, buyer_id, payment_method_id, unit_price, quantity, shipping_fee,
                     total_amount, points_used, provider_order_id, provider_payment_key, status,
                     created_at, updated_at)
SELECT @l4, NULL, 14, 16, 33000, 1, 3000, 36000, 2500, 'devseed-20260923-u14-confirm',
       'devseed_pk_u14_confirm', 'SUCCEEDED', '2026-09-11 02:22:00.909014', '2026-09-11 02:22:02.909014'
WHERE @p4 IS NULL;
SET @p4 := (SELECT id FROM payment WHERE created_at = '2026-09-11 02:22:00.909014');

SET @o4 := (SELECT id FROM `order` WHERE created_at = '2026-09-11 02:22:01.909024');
INSERT INTO `order` (payment_id, listing_id, buyer_id, agent_id, price, quantity, shipping_fee,
                     total_amount, delivery_method, status, created_at, updated_at)
SELECT @p4, @l4, 14, NULL, 33000, 1, 3000, 36000, 'SHIPPING', 'CONFIRMED',
       '2026-09-11 02:22:01.909024', '2026-09-16 07:20:00.909024'
WHERE @o4 IS NULL;
SET @o4 := (SELECT id FROM `order` WHERE created_at = '2026-09-11 02:22:01.909024');

-- ---------------------------------------------------------------------------
-- 2. 포인트 원장. 적립(양수)은 판매자 취소 보상, 사용(음수)은 결제 차감이다.
--    어휘는 PointTransaction.java·ERD §3.27이 정본이고 셋뿐이다.
--    적립이 사용보다 먼저 오도록 시각을 맞춰 잔액이 음수가 되지 않는다.
-- ---------------------------------------------------------------------------
SET @n := (SELECT COUNT(*) FROM point_transaction WHERE MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO point_transaction (user_id, amount, reason, ref_id, created_at)
SELECT * FROM (
             SELECT  8 AS user_id,  3800 AS amount, 'PENALTY_COMPENSATION' AS reason, @cp1 AS ref_id, '2026-09-13 02:40:02.909041' AS created_at
   UNION ALL SELECT  8,            -3000,           'PURCHASE_REDEMPTION',           @o2,             '2026-09-13 06:10:03.909042'
   UNION ALL SELECT 14,             4500,           'PENALTY_COMPENSATION',          @cp2,            '2026-09-07 04:15:02.909043'
   UNION ALL SELECT 14,            -2500,           'PURCHASE_REDEMPTION',           @o4,             '2026-09-11 02:22:03.909044'
) t WHERE @n = 0;

-- ---------------------------------------------------------------------------
-- 3. 후기. 주문당 하나(ux_review_order)이고 그 주문의 구매자만 쓴다.
--    기존 CONFIRMED 주문 1·2·3·557과 위에서 만든 두 건.
-- ---------------------------------------------------------------------------
SET @n := (SELECT COUNT(*) FROM review WHERE MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO review (order_id, reviewer_id, seller_id, score, comment, created_at)
SELECT * FROM (
   SELECT 1 AS order_id, 10 AS reviewer_id, 3 AS seller_id, 5 AS score,
          '공연 사흘 전에 급하게 구했는데 연락이 정말 빨랐어요. 예매처 이전까지 십 분도 안 걸렸고, 자리도 설명하신 그대로 시야 막힘 없는 자리였습니다. 공연 끝나고 잘 봤냐고 먼저 물어봐 주셔서 기분 좋았어요 🎉 다음에 같은 공연 티켓 나오면 또 거래하고 싶습니다 😊' AS comment,
          '2026-09-14 11:20:00.909051' AS created_at
   UNION ALL SELECT 2,  13, 2, 4, NULL, '2026-09-22 12:05:00.909052'
   UNION ALL SELECT 3,  13, 1, 3, '예매 내역 확인은 금방 됐는데 중간에 답장이 한참 없어서 조금 불안했습니다. 입장은 문제없었어요.', '2026-09-22 13:40:00.909053'
   UNION ALL SELECT 557, 12, 1, 5, '정가보다 싸게 넘겨주셔서 감사합니다. 좌석도 무대가 한눈에 들어오는 자리였어요.', '2026-09-23 01:10:00.909054'
   UNION ALL SELECT @o2, 8, 2, 4, '현장에서 만나 티켓 받았습니다. 약속 시간 정확하셨고 좌석도 말씀하신 그대로였어요. 다만 공연장 입구가 여러 개라 만나는 위치를 미리 정했으면 더 좋았을 것 같습니다.', '2026-09-17 10:30:00.909055'
   UNION ALL SELECT @o4, 14, 4, 5, NULL, '2026-09-16 08:00:00.909056'
) t WHERE @n = 0;

-- ---------------------------------------------------------------------------
-- 4. 진행 중 자동구매. 조건을 섞어 카드의 조건 칩과 +N 접힘이 보이게 한다.
--    ACTIVE 다섯 건은 전부 "지금 남아 있는 매물과는 매칭되지 않는" 조건이다
--    (매수 불일치 또는 최대가격 미달). 시연 중에 실제 카드 승인이 나가면 안 된다.
-- ---------------------------------------------------------------------------
SET @n := (SELECT COUNT(*) FROM agent WHERE MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO agent (user_id, payment_method_id, source_agent_id, performance_id, session_id,
                   max_unit_price, quantity, seat_type, seat_grades, floors, max_front_number,
                   adjacent_only, delivery_methods, min_seller_review_score, expires_at, status,
                   version, created_at, updated_at)
SELECT * FROM (
   -- id 8 · AKMU 전 회차, 조건 많음(칩 접힘 확인용)
   SELECT 8 AS user_id, 13 AS payment_method_id, CAST(NULL AS SIGNED) AS source_agent_id,
          2583 AS performance_id, CAST(NULL AS SIGNED) AS session_id,
          95000 AS max_unit_price, 2 AS quantity, 'RESERVED' AS seat_type,
          JSON_ARRAY('VIP석','R석') AS seat_grades, JSON_ARRAY(1,2) AS floors,
          20 AS max_front_number, 1 AS adjacent_only,
          JSON_ARRAY('PIN','ONSITE') AS delivery_methods, 4.00 AS min_seller_review_score,
          DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 23 HOUR) AS expires_at, 'ACTIVE' AS status,
          0 AS version, '2026-09-23 00:10:00.909061' AS created_at, '2026-09-23 00:10:00.909061' AS updated_at
   -- id 8 · 천로역정 특정 회차, 조건 단순
   UNION ALL SELECT 8, 13, NULL, 774, 22, 35000, 1, 'STANDING', JSON_ARRAY(), JSON_ARRAY(), NULL, 0,
          JSON_ARRAY('PIN'), NULL, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 23 HOUR), 'ACTIVE',
          0, '2026-09-23 00:20:00.909062', '2026-09-23 00:20:00.909062'
   -- id 8 · 결제 진행 중
   UNION ALL SELECT 8, 13, NULL, 772, 31, 30000, 1, 'STANDING', JSON_ARRAY('전석'), JSON_ARRAY(), NULL, 0,
          JSON_ARRAY('PIN','ONSITE'), NULL, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 18 HOUR), 'PAYMENT_PENDING',
          1, '2026-09-23 00:25:00.909063', '2026-09-23 00:26:00.909063'
   -- id 14 · 자취, 조건 없음에 가까움
   UNION ALL SELECT 14, 16, NULL, 785, 45, 30000, 1, NULL, JSON_ARRAY(), JSON_ARRAY(), NULL, 0,
          JSON_ARRAY(), NULL, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 23 HOUR), 'ACTIVE',
          0, '2026-09-23 00:30:00.909064', '2026-09-23 00:30:00.909064'
   -- id 14 · 뷰티풀라이프, 인접석 2매 + 조건 많음
   UNION ALL SELECT 14, 16, NULL, 787, 49, 25000, 2, 'RESERVED', JSON_ARRAY('전석'), JSON_ARRAY(1), 15, 1,
          JSON_ARRAY('PIN','ONSITE','SHIPPING'), 3.50, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 23 HOUR), 'ACTIVE',
          0, '2026-09-23 00:35:00.909065', '2026-09-23 00:35:00.909065'
) t WHERE @n = 0;

-- 4-1. 재등록 쌍. 종결된 원본 하나와 그것을 원본으로 하는 ACTIVE 하나.
--      ux_agent_source가 유니크라 원본당 한 번뿐이고, 원본 카드에서
--      "같은 조건으로 다시 등록"이 사라지고 "이미 다시 등록했어요"가 떠야 한다.
SET @src := (SELECT id FROM agent WHERE created_at = '2026-09-22 08:00:00.909071');
INSERT INTO agent (user_id, payment_method_id, source_agent_id, performance_id, session_id,
                   max_unit_price, quantity, seat_type, seat_grades, floors, max_front_number,
                   adjacent_only, delivery_methods, min_seller_review_score, expires_at, status,
                   version, created_at, updated_at)
SELECT 8, 13, NULL, 2583, 4218, 60000, 1, 'RESERVED', JSON_ARRAY('R석'), JSON_ARRAY(), NULL, 0,
       JSON_ARRAY('PIN'), NULL, '2026-09-22 20:00:00.000000', 'EXPIRED',
       0, '2026-09-22 08:00:00.909071', '2026-09-22 20:00:00.909071'
WHERE @src IS NULL;
SET @src := (SELECT id FROM agent WHERE created_at = '2026-09-22 08:00:00.909071');

SET @dst := (SELECT id FROM agent WHERE created_at = '2026-09-23 00:40:00.909072');
INSERT INTO agent (user_id, payment_method_id, source_agent_id, performance_id, session_id,
                   max_unit_price, quantity, seat_type, seat_grades, floors, max_front_number,
                   adjacent_only, delivery_methods, min_seller_review_score, expires_at, status,
                   version, created_at, updated_at)
SELECT 8, 13, @src, 2583, 4218, 60000, 1, 'RESERVED', JSON_ARRAY('R석'), JSON_ARRAY(), NULL, 0,
       JSON_ARRAY('PIN'), NULL, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 23 HOUR), 'ACTIVE',
       0, '2026-09-23 00:40:00.909072', '2026-09-23 00:40:00.909072'
WHERE @dst IS NULL;
SET @dst := (SELECT id FROM agent WHERE created_at = '2026-09-23 00:40:00.909072');

-- 재실행하면 이 스크립트가 넣은 ACTIVE·PAYMENT_PENDING 자동구매의 만료를 다시 미래로 민다.
UPDATE agent SET expires_at = DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 23 HOUR), updated_at = UTC_TIMESTAMP(6)
WHERE MICROSECOND(created_at) BETWEEN 909000 AND 909999
  AND status IN ('ACTIVE', 'PAYMENT_PENDING');

-- ---------------------------------------------------------------------------
-- 5. 채팅. 주문 뒤 티켓 전달을 주고받는 대화다. 양쪽이 번갈아 말하고
--    created_at을 몇 분씩 벌려 시간순으로 읽힌다.
-- ---------------------------------------------------------------------------

-- 5-1. 위에서 만든 두 주문의 방
SET @r1 := (SELECT id FROM chat_room WHERE created_at = '2026-09-13 06:11:00.909081');
INSERT INTO chat_room (listing_id, buyer_id, order_id, created_at, updated_at)
SELECT @l2, 8, @o2, '2026-09-13 06:11:00.909081', '2026-09-16 09:40:00.909081'
WHERE @r1 IS NULL;
SET @r1 := (SELECT id FROM chat_room WHERE created_at = '2026-09-13 06:11:00.909081');

SET @r2 := (SELECT id FROM chat_room WHERE created_at = '2026-09-11 02:23:00.909082');
INSERT INTO chat_room (listing_id, buyer_id, order_id, created_at, updated_at)
SELECT @l4, 14, @o4, '2026-09-11 02:23:00.909082', '2026-09-14 05:30:00.909082'
WHERE @r2 IS NULL;
SET @r2 := (SELECT id FROM chat_room WHERE created_at = '2026-09-11 02:23:00.909082');

-- 5-2. 메시지. 방마다 한 번만 넣는다.
SET @n := (SELECT COUNT(*) FROM chat_message WHERE room_id = @r1 AND MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO chat_message (room_id, sender_id, type, text, created_at)
SELECT * FROM (
             SELECT @r1 AS room_id,  8 AS sender_id, 'TEXT' AS type, '안녕하세요, 방금 결제했습니다. 2층 A구역 3열 21번 맞을까요?' AS text, '2026-09-13 06:12:10.909101' AS created_at
   UNION ALL SELECT @r1,  2, 'TEXT', '네 맞습니다. 결제 확인했어요.', '2026-09-13 06:15:40.909102'
   UNION ALL SELECT @r1,  8, 'TEXT', '현장 수령으로 해두셨던데 몇 시쯤 뵈면 될까요?', '2026-09-13 06:17:02.909103'
   UNION ALL SELECT @r1,  2, 'TEXT', '공연 시작 40분 전쯤 매표소 옆에서 드릴게요. 저는 검정 코트 입고 있을 거예요.', '2026-09-13 06:21:15.909104'
   UNION ALL SELECT @r1,  8, 'TEXT', '좋습니다. 혹시 늦어지면 여기로 남겨주세요.', '2026-09-13 06:22:50.909105'
   UNION ALL SELECT @r1,  2, 'TEXT', '그럴게요. 당일에 다시 한 번 연락드리겠습니다.', '2026-09-13 06:24:30.909106'
   UNION ALL SELECT @r1,  2, 'TEXT', '오늘 공연날이네요. 매표소 옆에서 기다리고 있겠습니다.', '2026-09-16 08:05:00.909107'
   UNION ALL SELECT @r1,  8, 'TEXT', '방금 도착했어요. 티켓 잘 받았습니다. 감사합니다!', '2026-09-16 09:38:20.909108'
) t WHERE @n = 0;

SET @n := (SELECT COUNT(*) FROM chat_message WHERE room_id = @r2 AND MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO chat_message (room_id, sender_id, type, text, created_at)
SELECT * FROM (
             SELECT @r2 AS room_id, 14 AS sender_id, 'TEXT' AS type, '결제 완료했습니다. 배송지는 주문할 때 적은 주소로 부탁드려요.' AS text, '2026-09-11 02:24:00.909111' AS created_at
   UNION ALL SELECT @r2,  4, 'TEXT', '확인했습니다. 오늘 오후에 등기로 보내드릴게요.', '2026-09-11 02:31:20.909112'
   UNION ALL SELECT @r2, 14, 'TEXT', '감사합니다. 입장번호가 37번이라고 하셨죠?', '2026-09-11 02:33:05.909113'
   UNION ALL SELECT @r2,  4, 'TEXT', '네, 실물 티켓 우측 하단에 37 찍혀 있습니다.', '2026-09-11 02:35:44.909114'
   UNION ALL SELECT @r2,  4, 'TEXT', '방금 발송했어요. 등기번호는 우체국 앱에서 조회되실 거예요.', '2026-09-11 08:02:10.909115'
   UNION ALL SELECT @r2, 14, 'TEXT', '네 확인했습니다. 도착하면 알려드릴게요.', '2026-09-11 08:40:00.909116'
   UNION ALL SELECT @r2, 14, 'TEXT', '오늘 티켓 받았습니다. 상태 깨끗하네요, 감사합니다.', '2026-09-13 07:15:30.909117'
   UNION ALL SELECT @r2,  4, 'TEXT', '잘 받으셨다니 다행이에요. 공연 즐겁게 보고 오세요.', '2026-09-14 05:28:00.909118'
) t WHERE @n = 0;

-- 5-3. 기존 방 셋. room 6은 id 8이 판매자인 방이다.
SET @n := (SELECT COUNT(*) FROM chat_message WHERE room_id = 6 AND MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO chat_message (room_id, sender_id, type, text, created_at)
SELECT * FROM (
             SELECT 6 AS room_id,  8 AS sender_id, 'TEXT' AS type, '네 맞습니다. 결제 확인했어요.' AS text, '2026-09-22 12:04:10.909121' AS created_at
   UNION ALL SELECT 6, 10, 'TEXT', '다행이네요. 2층 5구역 1열 1번 한 장 맞죠?', '2026-09-22 12:06:30.909122'
   UNION ALL SELECT 6,  8, 'TEXT', '맞습니다. 예매처 양도로 넘겨드릴 건데 아이디만 알려주시면 바로 진행할게요.', '2026-09-22 12:09:55.909123'
   UNION ALL SELECT 6, 10, 'TEXT', '아이디는 주문서에 적어둔 것과 같습니다. 확인 부탁드려요.', '2026-09-22 12:14:02.909124'
   UNION ALL SELECT 6,  8, 'TEXT', '양도 신청 넣었습니다. 예매처에서 수락 알림 오면 눌러주세요.', '2026-09-22 12:26:41.909125'
   UNION ALL SELECT 6, 10, 'TEXT', '방금 수락했어요. 내 티켓에 뜨는 것 확인했습니다.', '2026-09-22 12:33:18.909126'
   UNION ALL SELECT 6,  8, 'TEXT', '확인 감사합니다. 공연 재밌게 보세요.', '2026-09-22 12:35:00.909127'
) t WHERE @n = 0;

SET @n := (SELECT COUNT(*) FROM chat_message WHERE room_id = 3 AND MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO chat_message (room_id, sender_id, type, text, created_at)
SELECT * FROM (
             SELECT 3 AS room_id, 13 AS sender_id, 'TEXT' AS type, '안녕하세요, 방금 결제했습니다. 예매번호 부탁드려요.' AS text, '2026-09-21 05:32:00.909131' AS created_at
   UNION ALL SELECT 3,  1, 'TEXT', '네 확인했습니다. 잠시만요, 예매 내역 캡처해서 같이 보내드릴게요.', '2026-09-21 05:36:20.909132'
   UNION ALL SELECT 3,  1, 'TEXT', '예매번호 보내드렸습니다. 예매처에서 조회해보시고 이상 있으면 말씀해주세요.', '2026-09-21 05:44:10.909133'
   UNION ALL SELECT 3, 13, 'TEXT', '조회했습니다. 1층 맞네요, 감사합니다.', '2026-09-21 06:02:45.909134'
   UNION ALL SELECT 3, 13, 'TEXT', '혹시 공연 당일에 신분증 확인도 하나요?', '2026-09-21 06:03:30.909135'
   UNION ALL SELECT 3,  1, 'TEXT', '이 공연장은 따로 안 봅니다. 예매번호만 있으면 발권돼요.', '2026-09-21 06:11:00.909136'
) t WHERE @n = 0;

SET @n := (SELECT COUNT(*) FROM chat_message WHERE room_id = 4 AND MICROSECOND(created_at) BETWEEN 909000 AND 909999);
INSERT INTO chat_message (room_id, sender_id, type, text, created_at)
SELECT * FROM (
             SELECT 4 AS room_id, 13 AS sender_id, 'TEXT' AS type, '결제했습니다. 11월 26일 낮 공연 맞죠?' AS text, '2026-09-21 05:33:10.909141' AS created_at
   UNION ALL SELECT 4,  3, 'TEXT', '네 맞습니다. 아직 공연까지 시간이 남아서 다음 주에 양도 처리할게요.', '2026-09-21 05:41:00.909142'
   UNION ALL SELECT 4, 13, 'TEXT', '알겠습니다. 혹시 그 전에 처리되면 알려주세요.', '2026-09-21 05:43:25.909143'
   UNION ALL SELECT 4,  3, 'TEXT', '그럴게요. 연락 늦어지면 여기로 다시 남겨주셔도 됩니다.', '2026-09-21 05:50:40.909144'
) t WHERE @n = 0;

-- ---------------------------------------------------------------------------
-- 6. 캐시 재계산. 위에서 넣은 원장·후기에서 다시 센다.
-- ---------------------------------------------------------------------------
UPDATE user u
   SET u.point_balance = (SELECT COALESCE(SUM(p.amount), 0) FROM point_transaction p WHERE p.user_id = u.id),
       u.updated_at = UTC_TIMESTAMP(6)
 WHERE u.id IN (8, 14);

UPDATE user u
   SET u.review_score = (SELECT ROUND(AVG(r.score), 2) FROM review r WHERE r.seller_id = u.id),
       u.updated_at = UTC_TIMESTAMP(6)
 WHERE u.id IN (1, 2, 3, 4);
