package com.getit.performance.sync;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.page.Cursor;
import com.getit.common.page.CursorCodec;
import com.getit.common.page.CursorPage;
import com.getit.performance.sync.dto.PerformanceSyncRunResponse;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PerformanceSyncRunQueryService {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    private final PerformanceSyncRunRepository repository;
    private final CursorCodec cursorCodec;

    public PerformanceSyncRunQueryService(
            PerformanceSyncRunRepository repository,
            CursorCodec cursorCodec) {
        this.repository = repository;
        this.cursorCodec = cursorCodec;
    }

    @Transactional(readOnly = true)
    public CursorPage<PerformanceSyncRunResponse> getRuns(String rawCursor, String rawLimit) {
        int limit = parseLimit(rawLimit);
        Cursor cursor = cursorCodec.decode(rawCursor);
        List<PerformanceSyncRun> fetched = repository.findRuns(
                cursor == null ? null : cursor.createdAt(),
                cursor == null ? null : cursor.id(),
                PageRequest.of(0, limit + 1));

        boolean hasNext = fetched.size() > limit;
        List<PerformanceSyncRun> items = hasNext ? fetched.subList(0, limit) : fetched;
        String nextCursor = hasNext
                ? cursorCodec.encode(new Cursor(
                        items.getLast().getStartedAt(), items.getLast().getId()))
                : null;
        return new CursorPage<>(
                items.stream().map(PerformanceSyncRunResponse::from).toList(),
                nextCursor,
                hasNext);
    }

    private int parseLimit(String raw) {
        if (raw == null) {
            return DEFAULT_LIMIT;
        }
        try {
            int value = Integer.parseInt(raw);
            if (value >= 1 && value <= MAX_LIMIT) {
                return value;
            }
        } catch (NumberFormatException ignored) {
            // 아래 공통 422 응답으로 통일한다.
        }
        throw ApiException.validation(List.of(new FieldErrorItem(
                "limit", "RANGE", "조회 개수는 1 이상 100 이하로 입력해 주세요.")));
    }
}
