package com.getit.listing.dto;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * {@code GET /api/home/dutch-listings} 응답. 정본은 listing-api.md의 같은 절과 {@code LIST-DUTCH-008}이다.
 *
 * <p>모든 항목의 가격은 루트 {@code pricedAt} 한 시각으로 계산한다. 카드가 상세 API를 다시 부르지 않도록
 * 매물·더치·공연·회차·판매자 평점을 한 번에 읽은 목록 projection이며, 카드가 쓰지 않는 포스터 외의 설명·버전·
 * 좌석번호 배열·더치 계수는 싣지 않는다.
 */
public final class HomeDutchResponse {

    private HomeDutchResponse() {
    }

    public record Page(List<Item> items, OffsetDateTime pricedAt) {
    }

    /**
     * @param status  조회 시점의 {@code AVAILABLE}. 구매 가능성을 예약하거나 보장하는 값은 아니다
     * @param dutch   최저가 도달 시 {@code nextUnitPrice}·{@code nextDropAt}은 {@code null}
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
            Dutch dutch) {
    }

    public record Dutch(int floorPrice, Integer nextUnitPrice, OffsetDateTime nextDropAt) {
    }
}
