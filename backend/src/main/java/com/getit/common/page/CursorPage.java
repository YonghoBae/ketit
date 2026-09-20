package com.getit.common.page;

import java.util.List;

/**
 * 커서 페이지네이션 응답. 형태의 정본은 docs/api/trade-api.md §1.3이다.
 *
 * <pre>
 * { "items": [], "nextCursor": "eyJ...", "hasNext": true }
 * </pre>
 *
 * <p>{@code nextCursor}는 마지막 항목의 {@code (created_at, id)}를 인코딩한 값이며
 * {@code hasNext = false}일 때 {@code null}이다.
 *
 * @param items      이 페이지의 항목
 * @param nextCursor 다음 페이지 커서. 마지막 페이지면 {@code null}
 * @param hasNext    다음 페이지 존재 여부
 */
public record CursorPage<T>(List<T> items, String nextCursor, boolean hasNext) {

    public static <T> CursorPage<T> last(List<T> items) {
        return new CursorPage<>(List.copyOf(items), null, false);
    }

    public static <T> CursorPage<T> of(List<T> items, String nextCursor) {
        return new CursorPage<>(List.copyOf(items), nextCursor, nextCursor != null);
    }

    public <R> CursorPage<R> map(java.util.function.Function<T, R> mapper) {
        return new CursorPage<>(items.stream().map(mapper).toList(), nextCursor, hasNext);
    }
}
