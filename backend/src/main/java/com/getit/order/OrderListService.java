package com.getit.order;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.page.Cursor;
import com.getit.common.page.CursorCodec;
import com.getit.common.page.CursorPage;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.security.CurrentUserProvider;
import com.getit.order.dto.BuyerOrderItem;
import com.getit.order.dto.SellerOrderItem;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 주문 목록 조회. 정본은 docs/api/order-api.md §3이다.
 *
 * <p>두 목록이 같은 행을 서로 다른 소유 조건과 서로 다른 노출 필드로 본다. 자동구매·수동구매·
 * 제안가 결제 주문이 한 목록에 섞여 나오고 경로별 분기를 두지 않는다({@code ESCROW-FLOW-001}) —
 * 사용자에게 "이건 자동구매 주문"이라는 구분은 의미가 없다.
 *
 * <p>부수효과가 없다. DB 전이 0건, 알림 0건, 외부 호출 0건이다.
 */
@Service
public class OrderListService {

    private final OrderListReader reader;
    private final CurrentUserProvider currentUserProvider;
    private final CursorCodec cursorCodec;

    public OrderListService(
            OrderListReader reader, CurrentUserProvider currentUserProvider, CursorCodec cursorCodec) {
        this.reader = reader;
        this.currentUserProvider = currentUserProvider;
        this.cursorCodec = cursorCodec;
    }

    @Transactional(readOnly = true)
    public CursorPage<BuyerOrderItem> forBuyer(List<String> rawStatuses, CursorPageRequest page) {
        Long buyerId = currentUserProvider.requireUserId();
        Instant now = Instant.now();
        return toPage(
                reader.findForBuyer(buyerId, parseStatuses(rawStatuses), page.cursor(), page.fetchSize()),
                page,
                row -> BuyerOrderItem.of(row, now));
    }

    @Transactional(readOnly = true)
    public CursorPage<SellerOrderItem> forSeller(List<String> rawStatuses, CursorPageRequest page) {
        Long sellerId = currentUserProvider.requireUserId();
        return toPage(
                reader.findForSeller(sellerId, parseStatuses(rawStatuses), page.cursor(), page.fetchSize()),
                page,
                SellerOrderItem::of);
    }

    /**
     * 한 건 더 읽어 다음 페이지 존재 여부를 판단하고, 그 한 건은 응답에 싣지 않는다.
     *
     * <p>총 개수를 세지 않는 이유는 커서 페이지네이션의 요점이 그것이기 때문이다 —
     * {@code COUNT(*)}는 목록이 길어질수록 페이지마다 같은 비용을 다시 낸다.
     */
    private <T> CursorPage<T> toPage(
            List<OrderListReader.OrderListRow> rows,
            CursorPageRequest page,
            Function<OrderListReader.OrderListRow, T> mapper) {

        boolean hasNext = rows.size() > page.limit();
        List<OrderListReader.OrderListRow> items = hasNext ? rows.subList(0, page.limit()) : rows;
        List<T> mapped = items.stream().map(mapper).toList();

        if (!hasNext) {
            return CursorPage.last(mapped);
        }
        OrderListReader.OrderListRow last = items.get(items.size() - 1);
        return CursorPage.of(mapped, cursorCodec.encode(new Cursor(last.createdAt(), last.id())));
    }

    /**
     * {@code ?status=PAID,TICKET_SENT}를 푼다.
     *
     * <p>목록 밖 값은 <b>422</b>다 — 400이 아니다. 파라미터 이름은 스키마에 있으니 형식 오류가
     * 아니라 값 부적합이다(§1.12). 스프링 기본 enum 바인딩에 맡기면 400이 되므로 문자열로 받아
     * 직접 푼다.
     */
    private static List<OrderStatus> parseStatuses(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        List<OrderStatus> parsed = new ArrayList<>();
        for (String value : raw) {
            for (String token : value.split(",")) {
                String trimmed = token.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                try {
                    parsed.add(OrderStatus.valueOf(trimmed));
                } catch (IllegalArgumentException e) {
                    throw ApiException.validation(List.of(new FieldErrorItem(
                            "status", "STATUS_INVALID", "알 수 없는 주문 상태입니다.")));
                }
            }
        }
        return parsed;
    }
}
