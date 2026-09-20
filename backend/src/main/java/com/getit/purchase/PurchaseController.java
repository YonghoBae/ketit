package com.getit.purchase;

import com.getit.common.idempotency.Idempotent;
import com.getit.common.idempotency.IdempotencyInterceptor;
import com.getit.purchase.dto.PurchaseListingRequest;
import com.getit.purchase.dto.PurchaseOfferRequest;
import com.getit.purchase.dto.PurchaseResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * 사람이 직접 사는 두 경로. 계약의 정본은 docs/api/trade-api.md §4다.
 *
 * <p>자동구매에는 엔드포인트가 없다 — 매칭 서비스가 시작하기 때문이다. 승인 이후는 세 경로가
 * 같은 {@code payment}·{@code order} 흐름으로 합류한다({@code AP-PAY-010}).
 *
 * <p>응답 상태가 둘이다. 승인이 명확히 성공하면 <b>201</b>, 결과가 불명확하면 <b>202</b>다.
 * 202는 "주문을 만들지 않고 매물을 잡아 둔 채 관리자 대사를 기다린다"는 뜻이며, 실패가 아니다
 * ({@code ESCROW-BUY-005}). 명확한 거절만 422 {@code PAYMENT_DECLINED}로 나간다.
 *
 * <p><b>{@code Idempotency-Key}가 곧 토스 {@code orderId}다.</b> 프론트가 만든 UUID 하나를
 * 결제위젯의 {@code orderId}와 이 헤더에 똑같이 쓰고, 서버는 그 값을
 * {@code payment.provider_order_id}에 그대로 적는다(§4). 위젯이 승인 전에 {@code orderId}를
 * 받아야 하는데 선점 트랜잭션은 위젯 이후에 돌기 때문에, 서버가 채번하면 두 값이 영영 어긋난다.
 *
 * <p>부분 구매 경로({@code /purchase/partial} 등)는 만들지 않는다. 없는 기능이므로 404여야
 * 한다(§4.2).
 */
@RestController
public class PurchaseController {

    private final PurchaseService purchaseService;

    public PurchaseController(PurchaseService purchaseService) {
        this.purchaseService = purchaseService;
    }

    @PostMapping("/api/listings/{listingId}/purchase")
    @Idempotent(operation = "PURCHASE_LISTING", resourceType = "LISTING", idPathVariable = "listingId")
    public ResponseEntity<PurchaseResponse> purchaseListing(
            @PathVariable Long listingId,
            @RequestBody PurchaseListingRequest request,
            @RequestHeader(IdempotencyInterceptor.HEADER) String idempotencyKey) {

        return respond(purchaseService.purchaseListing(listingId, request, idempotencyKey));
    }

    @PostMapping("/api/price-offers/{priceOfferId}/purchase")
    @Idempotent(operation = "PURCHASE_PRICE_OFFER", resourceType = "PRICE_OFFER",
            idPathVariable = "priceOfferId")
    public ResponseEntity<PurchaseResponse> purchasePriceOffer(
            @PathVariable Long priceOfferId,
            @RequestBody PurchaseOfferRequest request,
            @RequestHeader(IdempotencyInterceptor.HEADER) String idempotencyKey) {

        return respond(purchaseService.purchasePriceOffer(priceOfferId, request, idempotencyKey));
    }

    /** 주문이 만들어졌으면 201, 아니면 202다. 이 분기가 두 응답 예시의 유일한 차이다. */
    private static ResponseEntity<PurchaseResponse> respond(PurchaseResponse response) {
        HttpStatus status = response.orderId() == null ? HttpStatus.ACCEPTED : HttpStatus.CREATED;
        return ResponseEntity.status(status).body(response);
    }
}
