package com.getit.listing;

import com.getit.common.time.Kst;
import com.getit.listing.dto.HomeDutchResponse;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 홈 "자동인하 티켓" 카드의 목록. 정본은 listing-api.md {@code GET /api/home/dutch-listings}와 {@code LIST-DUTCH-008}이다.
 *
 * <p>요청마다 서버 시각을 한 번 고정해 SQL 정렬과 응답의 가격 파생값에 같이 쓴다. 그래야 한 응답의 모든 행이
 * 같은 시각의 스냅샷이 되고 {@code pricedAt}이 그 시각을 그대로 말한다. 계산 결과는 어디에도 쓰지 않는다
 * ({@code LIST-DUTCH-002}).
 */
@Service
@Transactional(readOnly = true)
public class HomeDutchService {

    static final int DEFAULT_LIMIT = 3;
    /** 다른 목록 API와 같은 값이다(trade-api.md §1.2). 홈은 여전히 {@code DEFAULT_LIMIT}만 쓴다. */
    static final int MAX_LIMIT = 100;

    private final HomeDutchRepository repository;
    private final HomeDutchCursorCodec cursors;

    public HomeDutchService(HomeDutchRepository repository, HomeDutchCursorCodec cursors) {
        this.repository = repository;
        this.cursors = cursors;
    }

    /**
     * {@code pricedAt}은 페이지마다 새로 고정한다. 한 응답 안의 모든 행이 같은 시각의 스냅샷이면
     * 충분하고, 페이지를 넘기는 동안 시각을 얼려 둘 방법도 없다(계산 가격을 저장하지 않으므로).
     *
     * <p>그래서 페이지를 넘기는 사이 가격이 내려간 매물이 이미 지나온 자리로 옮겨가 다음 페이지에서
     * 빠질 수 있다. {@code LIST-DUTCH-001}이 계산 가격을 저장하지 않기로 한 것의 직접적 귀결이며
     * 커서를 보정하지 않는다 — 검색이 같은 상황을 같은 방식으로 처리한다(search-api.md §2.3).
     */
    public HomeDutchResponse.Page sellable(String rawCursor, int limit, Long viewerId) {
        Instant pricedAt = Instant.now();
        List<HomeDutchRepository.Row> rows = repository.findSellable(pricedAt, cursors.decode(rawCursor), limit, viewerId);
        boolean hasNext = rows.size() > limit;
        List<HomeDutchRepository.Row> page = hasNext ? rows.subList(0, limit) : rows;
        List<HomeDutchResponse.Item> items = page.stream().map(row -> item(row, pricedAt)).toList();
        String nextCursor = null;
        if (hasNext) {
            HomeDutchRepository.Row last = page.get(page.size() - 1);
            nextCursor = cursors.encode(new HomeDutchCursorCodec.Cursor(last.atFloor(), last.unitPrice(), last.reviewScore(), last.listingId()));
        }
        return new HomeDutchResponse.Page(items, Kst.at(pricedAt), nextCursor, hasNext);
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
