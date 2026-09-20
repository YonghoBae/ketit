package com.getit.listing.ocr;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** LIST-OCR-001: 단일 앱 인스턴스의 사용자별 60초 이동 창. 원문/이미지는 보관하지 않는다. */
@Component
public class OcrRateLimit {
    private final Map<Long, ArrayDeque<Instant>> calls = new HashMap<>();

    synchronized void acquire(long userId, Instant now) {
        Instant boundary = now.minusSeconds(60);
        calls.values().forEach(queue -> { while (!queue.isEmpty() && !queue.peekFirst().isAfter(boundary)) queue.removeFirst(); });
        calls.values().removeIf(ArrayDeque::isEmpty);
        var queue = calls.computeIfAbsent(userId, ignored -> new ArrayDeque<>());
        if (queue.size() >= 5) throw ApiException.of(ErrorCode.RATE_LIMITED);
        queue.addLast(now);
    }
}
