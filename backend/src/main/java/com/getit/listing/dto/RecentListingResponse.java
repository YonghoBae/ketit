package com.getit.listing.dto;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * {@code GET /api/home/recent-listings} 응답. 정본은 listing-api.md의 같은 절과 {@code LIST-HOME-001}이다.
 *
 * <p>{@link HomeDutchResponse.Item}과 같은 모양에 {@code createdAt}이 더해지고 {@code dutch}는 일반 매물이면
 * {@code null}이다. 가격·{@code pricedAt}·할인율 계산은 {@code LIST-DUTCH-001}·{@code LIST-DUTCH-008}·
 * {@code LIST-PRICE-005}가 정본이며 여기서 다시 정하지 않는다.
 */
public final class RecentListingResponse {

    private RecentListingResponse() {
    }

    /**
     * @param nextCursor 다음 페이지의 불투명 커서. 마지막 페이지면 {@code null}
     * @param hasNext    {@code nextCursor != null}과 항상 같다
     */
    public record Page(List<Item> items, OffsetDateTime pricedAt, String nextCursor, boolean hasNext) {
    }

    /**
     * @param status  조회 시점의 {@code AVAILABLE}. 구매 가능성을 예약하거나 보장하는 값은 아니다
     * @param dutch   일반 매물이면 {@code null}. 더치 매물이면 최저가 도달 시 {@code nextUnitPrice}·{@code nextDropAt}은 {@code null}
     */
    public record Item(
            long listingId,
            long performanceId,
            String performanceTitle,
            String posterUrl,
            long sessionId,
            OffsetDateTime sessionStartsAt,
            String type,
            String seatType,
            String seatGrade,
            Integer floor,
            String zone,
            String rowNo,
            int quantity,
            int faceValue,
            int currentUnitPrice,
            int discountRate,
            String status,
            OffsetDateTime createdAt,
            HomeDutchResponse.Dutch dutch) {
    }
}
