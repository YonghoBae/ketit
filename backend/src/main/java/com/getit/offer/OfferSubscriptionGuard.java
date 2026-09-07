package com.getit.offer;

import org.springframework.stereotype.Component;

/**
 * WebSocket 구독 인가(offer-chat-api.md §5.1). {@code /sub/listings/{listingId}/price-offers}는 그 매물의
 * 판매자만, {@code /sub/price-offers/{priceOfferId}}는 그 제안의 구매자만 받는다.
 */
@Component
public class OfferSubscriptionGuard {
    private final OfferRepository offers;

    OfferSubscriptionGuard(OfferRepository offers) { this.offers = offers; }

    public boolean isListingSeller(long listingId, long userId) {
        return offers.listing(listingId).map(l -> l.sellerId() == userId).orElse(false);
    }

    public boolean isOfferBuyer(long priceOfferId, long userId) {
        return offers.find(priceOfferId).map(o -> o.buyerId() == userId).orElse(false);
    }
}
