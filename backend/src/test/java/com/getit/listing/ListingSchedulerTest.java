package com.getit.listing;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.getit.matching.ListingMatchingService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 틱의 순서와 격리만 본다. 대상 선별과 비활성 결과는 {@link ListingSchedulerIntegrationTest}가 본다. */
class ListingSchedulerTest {

    @Test
    void hidesExpiredBeforeMatchingAndIsolatesFailures() {
        var repository = mock(ListingScheduleRepository.class);
        var hider = mock(ExpiredListingHider.class);
        var matching = mock(ListingMatchingService.class);
        var now = Instant.parse("2026-09-07T00:00:00Z");
        when(repository.expired(now, 100)).thenReturn(List.of(1L, 2L));
        when(repository.recentlyDropped(now, 100)).thenReturn(List.of(3L, 4L));
        doThrow(new IllegalStateException()).when(hider).hide(1L, now);
        doThrow(new IllegalStateException()).when(matching).matchForListing(3L);

        new ListingScheduler(repository, hider, matching).tick(now);

        var order = inOrder(hider, matching);
        order.verify(hider).hide(1L, now);
        order.verify(hider).hide(2L, now);
        order.verify(matching).matchForListing(3L);
        order.verify(matching).matchForListing(4L);
    }
}
