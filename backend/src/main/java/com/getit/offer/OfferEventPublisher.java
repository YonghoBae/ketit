package com.getit.offer;

import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * {@code PRICE_OFFER_EVENT}. 정본은 offer-chat-api.md §5.2다.
 *
 * <p>커밋 이후에만 발행한다. 커밋되지 않은 제안은 어떤 경우에도 알리지 않고, 발행 실패는 롤백을
 * 유발하지 않는다(OFFER-CHAT-009). 클라이언트는 이벤트를 받으면 {@code GET /api/price-offers}로
 * 최신 상태를 다시 읽으므로 페이로드는 신호에 가깝다.
 */
@Component
public class OfferEventPublisher {
    private static final Logger log = LoggerFactory.getLogger(OfferEventPublisher.class);
    private final SimpMessagingTemplate messaging;

    OfferEventPublisher(SimpMessagingTemplate messaging) { this.messaging = messaging; }

    /** 매물 채널(판매자)과 제안 채널(구매자) 양쪽에 발행한다. 구독 인가가 실제 수신자를 가른다(§5.1). */
    public void afterCommit(long listingId, long priceOfferId, String offerEvent, int offeredPrice,
            OfferStatus status, Instant expiresAt, Instant occurredAt) {
        var event = new OfferResponses.Event("PRICE_OFFER_EVENT", listingId, priceOfferId, offerEvent, offeredPrice,
                status, OfferResponses.seoul(status == OfferStatus.ACCEPTED ? expiresAt : null),
                OfferResponses.seoul(occurredAt));
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            publish(event);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() { publish(event); }
        });
    }

    private void publish(OfferResponses.Event event) {
        try {
            messaging.convertAndSend("/sub/listings/" + event.listingId() + "/price-offers", event);
            messaging.convertAndSend("/sub/price-offers/" + event.priceOfferId(), event);
        } catch (RuntimeException e) {
            // 인증정보는 로그에 남기지 않는다. 재연결 후 GET /api/price-offers로 복구한다(§5.3).
            log.warn("가격제안 알림 발행 실패: listing={}, priceOffer={}, event={}",
                    event.listingId(), event.priceOfferId(), event.offerEvent());
        }
    }
}
