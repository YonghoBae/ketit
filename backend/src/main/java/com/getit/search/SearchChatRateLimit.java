package com.getit.search;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * 챗봇 호출의 사용자별 제한. 정본은 search-api.md §7 "챗봇만 인증을 요구한다"다.
 *
 * <p>요청 한 번이 외부 유료 모델 호출 한 번이라 사용자 단위로 60초 이동 창을 둔다. 단일 앱
 * 인스턴스의 메모리 창이며 원문은 담지 않는다({@code SRCH-BOT-016}). 다중 인스턴스로 가면
 * 공유 제한 저장소가 필요하다.
 */
@Component
public class SearchChatRateLimit {

    static final int LIMIT_PER_MINUTE = 10;

    private final Map<Long, ArrayDeque<Instant>> calls = new HashMap<>();

    /** 사용자 수가 이만큼 쌓이면 한 번 전체를 훑어 빈 창을 버린다. 평소에는 요청한 사용자의 창만 정리한다. */
    static final int SWEEP_THRESHOLD = 1_000;

    synchronized void acquire(long userId, Instant now) {
        Instant boundary = now.minusSeconds(60);
        if (calls.size() >= SWEEP_THRESHOLD) {
            calls.values().forEach(queue -> trim(queue, boundary));
            calls.values().removeIf(ArrayDeque::isEmpty);
        }
        ArrayDeque<Instant> queue = calls.computeIfAbsent(userId, ignored -> new ArrayDeque<>());
        trim(queue, boundary);
        if (queue.size() >= LIMIT_PER_MINUTE) {
            throw ApiException.of(ErrorCode.RATE_LIMITED);
        }
        queue.addLast(now);
    }

    private static void trim(ArrayDeque<Instant> queue, Instant boundary) {
        while (!queue.isEmpty() && !queue.peekFirst().isAfter(boundary)) {
            queue.removeFirst();
        }
    }
}
