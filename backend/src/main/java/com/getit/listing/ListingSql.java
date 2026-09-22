package com.getit.listing;

/**
 * 매물 조회 SQL 조각. 여러 도메인이 같은 판정을 써야 하는 것만 여기 둔다.
 *
 * <p>구매 가능 판정이 한 곳에 있어야 하는 이유는 {@code PERF-LAST-005}와
 * {@code PERF-BROWSE-003}이 같은 말로 적고 있다 — 술어를 복사하면 같은 공연을 두고
 * 화면마다 다른 건수가 나오고, 어느 쪽이 맞는지 화면만 보고 알 수 없다.
 */
public final class ListingSql {

    /**
     * 구매 가능한 매물. 매물 테이블 별칭이 {@code l}이라고 전제한다.
     *
     * <p>소프트 삭제를 함께 보는 이유는 {@code deleted_at}이 있는 행의
     * {@code status}가 그대로 남기 때문이다 — 상태만 보면 지워진 매물이 건수에 들어온다.
     */
    public static final String AVAILABLE = "l.status = 'AVAILABLE' AND l.deleted_at IS NULL";

    private ListingSql() {
    }
}
