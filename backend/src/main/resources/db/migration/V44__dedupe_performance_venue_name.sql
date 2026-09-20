-- KOPIS fcltynm이 `시설명 (홀명)`인데 홀이 하나뿐인 공연장은 홀명에 시설명을 그대로 넣어,
-- `라온아트홀 (라온아트홀)`처럼 같은 말이 두 번 적힌 값이 들어왔다. 0fbda09에서 적재 시점에
-- 접도록 고쳤지만(KopisHttpClient.venueName) 이미 저장된 행은 그대로 남아 화면에 계속 찍힌다.
-- 갱신 패스는 주 1회에 호출 예산만큼만 다시 읽으므로(PERF-BATCH-011) 저절로 다 고쳐지지 않는다.
--
-- 적재 코드와 같은 판단만 한다 — **괄호 안이 앞부분과 같을 때만** 괄호를 뗀다. 홀명이 다른
-- `세종문화회관 (대극장)`은 건드리지 않는다. 값 안에 괄호가 중첩돼 있어(`정극장 (구. M시어터,
-- 구.하모니아트홀) (정극장 (구. M시어터, 구.하모니아트홀) )`) 첫 `(`를 잡으면 안 되는데,
-- SQL에서는 깊이를 셀 수 없으므로 길이로 짝을 찾는다: 중복이면 `머리 (머리` 꼴이라 몸통
-- 길이가 반드시 짝수이고 머리 길이는 `(몸통길이 - 2) / 2`다.
--
-- 공백 정규화에 `[[:space:]]`를 쓰지 않는다 — MySQL의 POSIX 문자 클래스는 멀티바이트에서
-- 깨진다(실측: `대학로예술극장` → `대학로예? 극장`). KOPIS 군더더기는 평범한 공백이라 ` +`로 충분하다.
UPDATE `performance` p
JOIN (
    SELECT id, head
    FROM (
        SELECT id, body, LEFT(body, (CHAR_LENGTH(body) - 2) DIV 2) AS head
        FROM (
            SELECT id, TRIM(LEFT(v, CHAR_LENGTH(v) - 1)) AS body
            FROM (
                SELECT id,
                       TRIM(REGEXP_REPLACE(REGEXP_REPLACE(REGEXP_REPLACE(REGEXP_REPLACE(
                           venue_name, ' +', ' '), '[(] *', '('), ' *[)]', ')'), ' *[(]', ' (')) AS v
                FROM `performance`
                WHERE venue_name LIKE '%)'
            ) normalized
            WHERE v LIKE '%)'
        ) stripped
        WHERE CHAR_LENGTH(body) >= 4 AND MOD(CHAR_LENGTH(body), 2) = 0
    ) split
    WHERE body = CONCAT(head, ' (', head)
) dup ON dup.id = p.id
SET p.venue_name = dup.head;
