package com.getit.contract;

/** OFFER-OFFER-010: 매물 비활성 TX에서 발행, 가격제안 소유자가 같은 TX에서 PENDING을 거절한다. */
public record ListingUnavailableEvent(Long listingId) { }
