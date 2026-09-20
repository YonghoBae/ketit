package com.getit.offer;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import java.time.Instant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** offer-chat-api.md §5.2 커밋 순서 불변식. */
class OfferEventPublisherTest {
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final OfferEventPublisher publisher = new OfferEventPublisher(messaging);
    private final Instant now = Instant.parse("2026-09-07T03:00:00Z");

    @AfterEach
    void cleanup() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void publishesToBothChannelsOnlyAfterCommit() {
        TransactionSynchronizationManager.initSynchronization();
        publisher.afterCommit(5133L, 2061L, "ACCEPTED", 52000, OfferStatus.ACCEPTED, now.plusSeconds(600), now);
        verifyNoInteractions(messaging);

        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

        var expected = new OfferResponses.Event("PRICE_OFFER_EVENT", 5133L, 2061L, "ACCEPTED", 52000, OfferStatus.ACCEPTED,
                OfferResponses.seoul(now.plusSeconds(600)), OfferResponses.seoul(now));
        verify(messaging).convertAndSend("/sub/listings/5133/price-offers", expected);
        verify(messaging).convertAndSend("/sub/price-offers/2061", expected);
    }

    @Test
    void rollbackNeverPublishesAndExpiresAtIsOnlyForAccepted() {
        TransactionSynchronizationManager.initSynchronization();
        publisher.afterCommit(5133L, 2061L, "REJECTED", 52000, OfferStatus.REJECTED, now, now);
        TransactionSynchronizationManager.getSynchronizations()
                .forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verifyNoInteractions(messaging);

        TransactionSynchronizationManager.clearSynchronization();
        publisher.afterCommit(5133L, 2061L, "REJECTED", 52000, OfferStatus.REJECTED, now, now);
        verify(messaging).convertAndSend(eq("/sub/price-offers/2061"), eq(new OfferResponses.Event("PRICE_OFFER_EVENT",
                5133L, 2061L, "REJECTED", 52000, OfferStatus.REJECTED, null, OfferResponses.seoul(now))));
    }

    @Test
    void brokerFailureCannotFailTheCommittedRequest() {
        doThrow(new IllegalStateException("broker unavailable")).when(messaging).convertAndSend(any(String.class), any(Object.class));
        assertThatCode(() -> publisher.afterCommit(1L, 2L, "CREATED", 1000, OfferStatus.PENDING, null, now))
                .doesNotThrowAnyException();
    }
}
