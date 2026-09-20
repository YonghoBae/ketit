package com.getit.offer;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;

public final class OfferResponses {
    private OfferResponses() { }

    static OffsetDateTime seoul(Instant value) {
        return value == null ? null : value.atZone(ZoneId.of("Asia/Seoul")).toOffsetDateTime();
    }

    public record Offer(long priceOfferId, long listingId, long buyerId, String buyerNickname,
            BigDecimal buyerReviewScore, int offeredPrice, OfferStatus status, OffsetDateTime expiresAt,
            OffsetDateTime createdAt, OffsetDateTime updatedAt) { }

    public record Accepted(long priceOfferId, long listingId, long buyerId, int offeredPrice,
            OfferStatus status, OffsetDateTime expiresAt, String listingStatus, OffsetDateTime reservedUntil,
            List<Long> rejectedPriceOfferIds, int listingVersion, OffsetDateTime updatedAt) { }

    public record Rejected(long priceOfferId, long listingId, long buyerId, int offeredPrice,
            OfferStatus status, OffsetDateTime expiresAt, OffsetDateTime updatedAt) { }

    public record Withdrawn(long priceOfferId, long listingId, int offeredPrice,
            OfferStatus status, OffsetDateTime expiresAt, int remainingOfferCount, OffsetDateTime updatedAt) { }

    public record Event(String eventType, long listingId, long priceOfferId, String offerEvent,
            int offeredPrice, OfferStatus status, OffsetDateTime expiresAt, OffsetDateTime occurredAt) { }

    public record Page(List<Offer> items, String nextCursor, boolean hasNext) { }
}
