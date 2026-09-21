package com.getit.listing;

import com.getit.common.time.Kst;
import com.getit.listing.dto.HomeDutchResponse;
import com.getit.listing.dto.RecentListingResponse;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 홈 최신 매물 목록. 정본은 listing-api.md {@code GET /api/home/recent-listings}와 {@code LIST-HOME-001}이다.
 *
 * <p>요청마다 서버 시각을 한 번 고정해 SQL 정렬과 응답의 가격 파생값에 같이 쓴다({@code LIST-DUTCH-008}과 같은 방식).
 */
@Service
@Transactional(readOnly = true)
public class RecentListingService {

    static final int DEFAULT_LIMIT = 5;
    static final int MAX_LIMIT = 12;

    private final RecentListingRepository repository;

    public RecentListingService(RecentListingRepository repository) {
        this.repository = repository;
    }

    public RecentListingResponse.Page recent(int limit) {
        Instant pricedAt = Instant.now();
        List<RecentListingResponse.Item> items = repository.findRecent(pricedAt, limit).stream()
                .map(row -> item(row, pricedAt))
                .toList();
        return new RecentListingResponse.Page(items, Kst.at(pricedAt));
    }

    private static RecentListingResponse.Item item(RecentListingRepository.Row row, Instant pricedAt) {
        boolean isDutch = row.dutch() != null;
        int currentUnitPrice = isDutch ? ListingPricing.unitPriceAt(row.dutch(), pricedAt) : row.price();
        HomeDutchResponse.Dutch dutch = isDutch
                ? new HomeDutchResponse.Dutch(row.dutch().getFloorPrice(),
                        ListingPricing.nextUnitPrice(row.dutch(), pricedAt),
                        Kst.at(ListingPricing.nextDropAt(row.dutch(), pricedAt)))
                : null;
        return new RecentListingResponse.Item(
                row.listingId(), row.performanceId(), row.performanceTitle(), row.posterUrl(),
                row.sessionId(), Kst.at(row.sessionStartsAt()),
                row.type(), row.seatType(), row.seatGrade(), row.floor(), row.zone(), row.rowNo(), row.quantity(),
                row.faceValue(), currentUnitPrice, ListingPricing.discountRate(row.faceValue(), currentUnitPrice),
                row.status(), Kst.at(row.createdAt()), dutch);
    }
}
