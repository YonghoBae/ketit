package com.getit.listing;

import com.getit.common.time.Kst;
import com.getit.listing.dto.HomeDutchResponse;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 홈 "가격이 내려가는 티켓" 카드의 목록. 정본은 listing-api.md {@code GET /api/home/dutch-listings}와 {@code LIST-DUTCH-008}이다.
 *
 * <p>요청마다 서버 시각을 한 번 고정해 SQL 정렬과 응답의 가격 파생값에 같이 쓴다. 그래야 한 응답의 모든 행이
 * 같은 시각의 스냅샷이 되고 {@code pricedAt}이 그 시각을 그대로 말한다. 계산 결과는 어디에도 쓰지 않는다
 * ({@code LIST-DUTCH-002}).
 */
@Service
@Transactional(readOnly = true)
public class HomeDutchService {

    static final int DEFAULT_LIMIT = 3;
    static final int MAX_LIMIT = 12;

    private final HomeDutchRepository repository;

    public HomeDutchService(HomeDutchRepository repository) {
        this.repository = repository;
    }

    public HomeDutchResponse.Page sellable(int limit) {
        Instant pricedAt = Instant.now();
        List<HomeDutchResponse.Item> items = repository.findSellable(pricedAt, limit).stream()
                .map(row -> item(row, pricedAt))
                .toList();
        return new HomeDutchResponse.Page(items, Kst.at(pricedAt));
    }

    private static HomeDutchResponse.Item item(HomeDutchRepository.Row row, Instant pricedAt) {
        int currentUnitPrice = ListingPricing.unitPriceAt(row.dutch(), pricedAt);
        return new HomeDutchResponse.Item(
                row.listingId(), row.performanceId(), row.performanceTitle(), row.posterUrl(),
                row.sessionId(), Kst.at(row.sessionStartsAt()),
                Listing.TYPE_DUTCH, row.seatType(), row.seatGrade(), row.floor(), row.zone(), row.rowNo(), row.quantity(),
                row.faceValue(), currentUnitPrice, ListingPricing.discountRate(row.faceValue(), currentUnitPrice),
                row.status(),
                new HomeDutchResponse.Dutch(row.dutch().getFloorPrice(),
                        ListingPricing.nextUnitPrice(row.dutch(), pricedAt),
                        Kst.at(ListingPricing.nextDropAt(row.dutch(), pricedAt))));
    }
}
