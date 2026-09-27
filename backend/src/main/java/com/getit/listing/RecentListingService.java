package com.getit.listing;

import com.getit.common.page.Cursor;
import com.getit.common.page.CursorCodec;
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
    /** 다른 목록 API와 같은 값이다(trade-api.md §1.2). 홈은 여전히 {@code DEFAULT_LIMIT}만 쓴다. */
    static final int MAX_LIMIT = 100;

    private final RecentListingRepository repository;
    private final CursorCodec cursors;

    public RecentListingService(RecentListingRepository repository, CursorCodec cursors) {
        this.repository = repository;
        this.cursors = cursors;
    }

    /**
     * 정렬 축이 {@code created_at}이라 커서가 안정적이다 — 더치 유효단가와 달리 페이지를 넘기는
     * 동안 정렬 키가 변하지 않는다. 다만 페이지 사이에 등록된 매물은 이번 순회에서 보이지 않는다.
     * 커서가 과거 지점을 가리키기 때문이며, 등록 역순 목록의 정상 동작이라 보정하지 않는다.
     */
    public RecentListingResponse.Page recent(String rawCursor, int limit, Long viewerId) {
        Instant pricedAt = Instant.now();
        List<RecentListingRepository.Row> rows = repository.findRecent(pricedAt, cursors.decode(rawCursor), limit, viewerId);
        boolean hasNext = rows.size() > limit;
        List<RecentListingRepository.Row> page = hasNext ? rows.subList(0, limit) : rows;
        List<RecentListingResponse.Item> items = page.stream().map(row -> item(row, pricedAt)).toList();
        String nextCursor = null;
        if (hasNext) {
            RecentListingRepository.Row last = page.get(page.size() - 1);
            nextCursor = cursors.encode(new Cursor(last.createdAt(), last.listingId()));
        }
        return new RecentListingResponse.Page(items, Kst.at(pricedAt), nextCursor, hasNext);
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
