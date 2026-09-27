-- 로컬 개발용 시드 데이터.
--
--   docker compose -f backend/docker-compose.yml up -d
--   docker exec -i getit-mysql mysql --default-character-set=utf8mb4 -ugetit -pgetit getit \
--     < deploy/dev-seed/seed.sql
--
-- `--default-character-set=utf8mb4`를 빼면 클라이언트가 latin1로 붙어 한글이 깨져 들어간다.
--
-- **빈 DB에만 넣는다.** 같은 `kopis_id`·이메일이 이미 있으면 유니크 제약에 걸린다.
-- 다시 넣으려면 아래 여섯 테이블을 비우고 실행한다(FK 때문에 이 순서다).
--
--   SET FOREIGN_KEY_CHECKS = 0;
--   TRUNCATE performance_view; TRUNCATE listing_dutch; TRUNCATE listing;
--   TRUNCATE performance_session; TRUNCATE performance; TRUNCATE user;
--   SET FOREIGN_KEY_CHECKS = 1;
--
-- 운영·개발 서버에는 넣지 않는다. 계정 다섯의 비밀번호가 공개돼 있고 공연도 지어낸 것이다.
--
-- 계정(비밀번호 전부 `getit-demo-2026`)
--   seller01@local.test 티켓요정 · seller02@local.test 공연덕후
--   buyer01@local.test  김구매   · buyer02@local.test  이관람
--   admin01@local.test  운영자로컬(ADMIN)
--
-- 조회 기록은 `@now` 기준 24시간 창(`PERF-VIEW-002`) 안에 들어가도록 상대 시각으로 넣는다.
-- 그래서 넣은 지 하루가 지나면 인기 순위가 비고, 그때는 위 TRUNCATE 후 다시 실행한다.
SET @pw = '$2a$10$mRewjOwFQ9.tDFZicSE5XOumPrYF2GGPUxu44iDwtbV3.C18xwyQ2'; -- getit-demo-2026
SET @now = UTC_TIMESTAMP(6);

INSERT INTO user (email, password_hash, nickname, phone_number, phone_verified_at, seller_status, role, point_balance, created_at, updated_at) VALUES
 ('seller01@local.test', @pw, '티켓요정',   '01011110001', @now, 'ACTIVE', 'USER',  5000, @now, @now),
 ('seller02@local.test', @pw, '공연덕후',   '01011110002', @now, 'ACTIVE', 'USER',     0, @now, @now),
 ('buyer01@local.test',  @pw, '김구매',     '01011110003', @now, 'ACTIVE', 'USER', 12000, @now, @now),
 ('buyer02@local.test',  @pw, '이관람',     '01011110004', @now, 'ACTIVE', 'USER',     0, @now, @now),
 ('admin01@local.test',  @pw, '운영자로컬', '01011110005', @now, 'ACTIVE', 'ADMIN',    0, @now, @now);

INSERT INTO performance (kopis_id, title, genre, venue_name, poster_url, starts_on, ends_on, seat_scale, created_at, updated_at) VALUES
 ('LOCAL0001', '레미제라블 [서울]',        '뮤지컬',              '블루스퀘어 신한카드홀', NULL, '2026-09-01', '2026-12-20', 1760, @now, @now),
 ('LOCAL0002', '오페라의 유령 [대학로]',   '뮤지컬',              '샤롯데씨어터',          NULL, '2026-09-10', '2026-11-30',  1240, @now, @now),
 ('LOCAL0003', '위키드',                   '뮤지컬',              '예술의전당 오페라극장', NULL, '2026-10-01', '2027-01-15',  2280, @now, @now),
 ('LOCAL0004', '2026 윈터 콘서트',         '대중음악',            'KSPO DOME',             NULL, '2026-09-20', '2026-12-25', 12000, @now, @now),
 ('LOCAL0005', '인디밴드 라이브 vol.12',   '대중음악',            '롤링홀',                NULL, '2026-09-15', '2026-10-31',   400, @now, @now),
 ('LOCAL0006', '라이어 1탄',               '연극',                '대학로 TOM 2관',        NULL, '2026-09-05', '2026-12-31',   280, @now, @now),
 ('LOCAL0007', '햄릿',                     '연극',                '국립극장 달오름',       NULL, '2026-10-05', '2026-11-20',   520, @now, @now),
 ('LOCAL0008', '신년 기획 클래식 음악회',  '서양음악(클래식)',    '롯데콘서트홀',          NULL, '2026-10-10', '2026-12-30',  2036, @now, @now),
 ('LOCAL0009', '호두까기인형',             '무용(서양/한국무용)', '세종문화회관 대극장',   NULL, '2026-11-01', '2026-12-28',  3022, @now, @now);

-- 회차. KST 벽시계 값을 UTC로 바꿔 저장한다.
INSERT INTO performance_session (performance_id, starts_at, created_at)
SELECT p.id, CONVERT_TZ(d.kst, '+09:00', '+00:00'), @now
FROM performance p
JOIN (
  SELECT 'LOCAL0001' k, '2026-09-26 19:30:00' kst UNION ALL SELECT 'LOCAL0001', '2026-10-03 14:00:00' UNION ALL
  SELECT 'LOCAL0002',   '2026-09-24 20:00:00'     UNION ALL SELECT 'LOCAL0002', '2026-10-08 19:00:00' UNION ALL
  SELECT 'LOCAL0003',   '2026-10-05 19:30:00'     UNION ALL SELECT 'LOCAL0003', '2026-10-17 15:00:00' UNION ALL
  SELECT 'LOCAL0004',   '2026-09-23 18:00:00'     UNION ALL SELECT 'LOCAL0004', '2026-10-11 18:00:00' UNION ALL
  SELECT 'LOCAL0005',   '2026-09-25 20:00:00'     UNION ALL
  SELECT 'LOCAL0006',   '2026-09-27 16:00:00'     UNION ALL SELECT 'LOCAL0006', '2026-10-09 20:00:00' UNION ALL
  SELECT 'LOCAL0007',   '2026-10-06 19:30:00'     UNION ALL
  SELECT 'LOCAL0008',   '2026-10-12 17:00:00'     UNION ALL
  SELECT 'LOCAL0009',   '2026-11-07 19:00:00'
) d ON d.k = p.kopis_id;

-- 매물. 전부 AVAILABLE이고 좌석은 지정석이다.
INSERT INTO listing (seller_id, session_id, type, quantity, seat_type, seat_grade, floor, zone, row_no,
                     seat_numbers, delivery, price, face_value, negotiable, description, status, created_at, updated_at)
SELECT
  CASE WHEN (s.id % 2) = 0 THEN u1.id ELSE u2.id END,
  s.id, 'NORMAL', n.q, 'RESERVED', n.grade, 1, n.zone, n.row_no,
  JSON_ARRAY(CONCAT(n.row_no, '-', n.seat)), JSON_ARRAY('PIN', 'ONSITE'),
  n.price, n.face, 0, NULL, 'AVAILABLE',
  DATE_SUB(@now, INTERVAL n.age_min MINUTE), DATE_SUB(@now, INTERVAL n.age_min MINUTE)
FROM performance_session s
JOIN performance p ON p.id = s.performance_id
JOIN user u1 ON u1.email = 'seller01@local.test'
JOIN user u2 ON u2.email = 'seller02@local.test'
JOIN (
  SELECT 'LOCAL0001' k, 2 q, 'VIP석' grade, 'A구역' zone, '3' row_no, 12 seat, 132000 price, 150000 face,  40 age_min UNION ALL
  SELECT 'LOCAL0001',   1,   'R석',        'B구역',      '7',         4,     88000,        110000,       180 UNION ALL
  SELECT 'LOCAL0002',   2,   'R석',        '1층',        '5',         21,    72000,         90000,        25 UNION ALL
  SELECT 'LOCAL0002',   1,   'S석',        '2층',        '11',        3,     49000,         70000,       300 UNION ALL
  SELECT 'LOCAL0003',   2,   'VIP석',      'A구역',      '2',         8,    155000,        180000,        10 UNION ALL
  SELECT 'LOCAL0003',   1,   'R석',        'C구역',      '14',        30,    96000,        140000,       420 UNION ALL
  SELECT 'LOCAL0004',   2,   '지정석',     '플로어',     'F2',        55,   121000,        143000,        55 UNION ALL
  SELECT 'LOCAL0004',   1,   '지정석',     '2층',        '9',         17,    77000,         99000,       600 UNION ALL
  SELECT 'LOCAL0005',   2,   '전석',       '스탠딩존',   '1',         6,     36000,         44000,        90 UNION ALL
  SELECT 'LOCAL0006',   2,   'R석',        '1층',        '4',         9,     35000,         50000,       150 UNION ALL
  SELECT 'LOCAL0007',   1,   'S석',        '1층',        '8',         14,    42000,         60000,       210 UNION ALL
  SELECT 'LOCAL0008',   2,   'R석',        '1층',        '6',         22,    58000,         80000,       330 UNION ALL
  SELECT 'LOCAL0009',   2,   'S석',        '2층',        '10',        5,     64000,         90000,       480
) n ON n.k = p.kopis_id AND s.id = (SELECT MIN(s2.id) FROM performance_session s2 WHERE s2.performance_id = p.id);

-- 자동인하 매물 셋. 시작가에서 단계적으로 내려간다.
INSERT INTO listing (seller_id, session_id, type, quantity, seat_type, seat_grade, floor, zone, row_no,
                     seat_numbers, delivery, price, face_value, negotiable, description, status, created_at, updated_at)
SELECT u.id, s.id, 'DUTCH', 1, 'RESERVED', d.grade, 1, d.zone, d.row_no,
       JSON_ARRAY(CONCAT(d.row_no, '-', d.seat)), JSON_ARRAY('PIN'), NULL, d.face, 0, NULL, 'AVAILABLE',
       DATE_SUB(@now, INTERVAL d.age_min MINUTE), DATE_SUB(@now, INTERVAL d.age_min MINUTE)
FROM performance_session s
JOIN performance p ON p.id = s.performance_id
JOIN user u ON u.email = 'seller02@local.test'
JOIN (
  SELECT 'LOCAL0001' k, 'R석' grade, 'C구역' zone, '9' row_no, 31 seat, 110000 face, 120000 start_price, 78000 floor_price, 3000 step_amount, 30 step_min, 120 age_min UNION ALL
  SELECT 'LOCAL0003',   'S석',       'D구역',      '18',        7,     120000,       132000,               85000,          4000,             45,          75 UNION ALL
  SELECT 'LOCAL0004',   '지정석',    '3층',        '21',        12,     99000,        94000,               55000,          2500,             20,         200
) d ON d.k = p.kopis_id AND s.id = (SELECT MIN(s2.id) FROM performance_session s2 WHERE s2.performance_id = p.id);

INSERT INTO listing_dutch (listing_id, start_price, floor_price, step_amount, step_interval_sec, started_at)
SELECT l.id, d.start_price, d.floor_price, d.step_amount, d.step_min * 60, DATE_SUB(@now, INTERVAL d.age_min MINUTE)
FROM listing l
JOIN performance_session s ON s.id = l.session_id
JOIN performance p ON p.id = s.performance_id
JOIN (
  SELECT 'LOCAL0001' k, 120000 start_price, 78000 floor_price, 3000 step_amount, 30 step_min, 120 age_min UNION ALL
  SELECT 'LOCAL0003',   132000,             85000,             4000,             45,           75 UNION ALL
  SELECT 'LOCAL0004',    94000,             55000,             2500,             20,          200
) d ON d.k = p.kopis_id
WHERE l.type = 'DUTCH';

-- 조회 기록. 최근 24시간 안에 공연마다 다른 건수를 심어 순위를 만든다(PERF-VIEW-002).
INSERT INTO performance_view (user_id, performance_id, viewed_at)
SELECT u.id, p.id, DATE_SUB(@now, INTERVAL (seq.n * 37) MINUTE)
FROM performance p
JOIN (
  SELECT 'LOCAL0001' k, 24 views UNION ALL SELECT 'LOCAL0002', 15 UNION ALL SELECT 'LOCAL0003', 31 UNION ALL
  SELECT 'LOCAL0004', 28 UNION ALL SELECT 'LOCAL0005',  9 UNION ALL SELECT 'LOCAL0006', 18 UNION ALL
  SELECT 'LOCAL0007',  6 UNION ALL SELECT 'LOCAL0008', 11 UNION ALL SELECT 'LOCAL0009',  4
) c ON c.k = p.kopis_id
JOIN (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL
      SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL
      SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14 UNION ALL SELECT 15 UNION ALL
      SELECT 16 UNION ALL SELECT 17 UNION ALL SELECT 18 UNION ALL SELECT 19 UNION ALL SELECT 20 UNION ALL
      SELECT 21 UNION ALL SELECT 22 UNION ALL SELECT 23 UNION ALL SELECT 24 UNION ALL SELECT 25 UNION ALL
      SELECT 26 UNION ALL SELECT 27 UNION ALL SELECT 28 UNION ALL SELECT 29 UNION ALL SELECT 30 UNION ALL
      SELECT 31) seq ON seq.n <= c.views
JOIN user u ON u.email = CASE WHEN seq.n % 2 = 0 THEN 'buyer01@local.test' ELSE 'buyer02@local.test' END;
