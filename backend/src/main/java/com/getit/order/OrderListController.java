package com.getit.order;

import com.getit.common.page.CursorPage;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import com.getit.order.dto.BuyerOrderItem;
import com.getit.order.dto.SellerOrderItem;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 주문 목록 두 개. 계약의 정본은 docs/api/order-api.md §3이다.
 *
 * <p>경로를 나눈 이유는 소유 조건이 서로 다른 테이블에 있기 때문이다. 구매자는
 * {@code order.buyer_id}로 바로 찾지만 판매자는 {@code listing.seller_id}를 조인해야 한다 —
 * {@code order}에 판매자 컬럼을 중복하지 않기로 한 결정(ERD §3.10)의 결과다. 한 경로에
 * {@code role} 파라미터로 합치면 그 파라미터를 위조해 남의 목록을 보려는 시도가 생긴다.
 *
 * <p>{@code OrderController}와 클래스를 나눈 것은 기준 경로가 다르기 때문이다
 * ({@code /api/orders}와 {@code /api/seller/orders}).
 */
@RestController
public class OrderListController {

    private static final String[] ALLOWED_PARAMS = {"status", "cursor", "limit"};

    private final OrderListService orderListService;

    public OrderListController(OrderListService orderListService) {
        this.orderListService = orderListService;
    }

    @GetMapping("/api/orders")
    public CursorPage<BuyerOrderItem> myOrders(
            @RequestParam(name = "status", required = false) List<String> statuses,
            CursorPageRequest page,
            HttpServletRequest request) {

        QueryParameters.requireOnly(request, ALLOWED_PARAMS);
        return orderListService.forBuyer(statuses, page);
    }

    @GetMapping("/api/seller/orders")
    public CursorPage<SellerOrderItem> sellerOrders(
            @RequestParam(name = "status", required = false) List<String> statuses,
            CursorPageRequest page,
            HttpServletRequest request) {

        QueryParameters.requireOnly(request, ALLOWED_PARAMS);
        return orderListService.forSeller(statuses, page);
    }
}
