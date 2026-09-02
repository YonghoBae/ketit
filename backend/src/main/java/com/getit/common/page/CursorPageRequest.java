package com.getit.common.page;

/**
 * 목록 엔드포인트의 공통 요청 파라미터(trade-api.md §1.3).
 *
 * <p>컨트롤러 메서드에 이 타입을 파라미터로 선언하면
 * {@link CursorPageRequestResolver}가 {@code cursor}·{@code limit}를 읽어 채운다.
 *
 * @param cursor 이전 응답의 {@code nextCursor}. 첫 페이지면 {@code null}
 * @param limit  1~100. 생략하면 20
 */
public record CursorPageRequest(Cursor cursor, int limit) {

    public static final int DEFAULT_LIMIT = 20;
    public static final int MAX_LIMIT = 100;

    /** 다음 페이지 존재 여부를 알아내기 위해 한 건 더 읽는다. */
    public int fetchSize() {
        return limit + 1;
    }

    public boolean hasCursor() {
        return cursor != null;
    }
}
