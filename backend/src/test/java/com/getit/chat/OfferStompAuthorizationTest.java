package com.getit.chat;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.getit.common.security.JwtTokenService;
import com.getit.offer.OfferSubscriptionGuard;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;

/** offer-chat-api.md §5.1 — 매물 채널은 판매자만, 제안 채널은 구매자만 구독한다. */
class OfferStompAuthorizationTest {
    @SuppressWarnings("unchecked")
    private final ObjectProvider<OfferSubscriptionGuard> guards = mock(ObjectProvider.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<ChatService> chats = mock(ObjectProvider.class);
    private final OfferSubscriptionGuard guard = mock(OfferSubscriptionGuard.class);
    private final ChatStompInterceptor interceptor = new ChatStompInterceptor(mock(JwtTokenService.class), chats, guards);

    private Message<byte[]> subscribe(String destination, long userId) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setDestination(destination);
        accessor.setUser(new ChatStompInterceptor.SocketUser(userId));
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    @Test
    void sellerSubscribesListingChannelAndBuyerSubscribesOfferChannel() {
        when(guards.getObject()).thenReturn(guard);
        when(guard.isListingSeller(5133L, 7L)).thenReturn(true);
        when(guard.isOfferBuyer(2061L, 9L)).thenReturn(true);
        MessageChannel channel = mock(MessageChannel.class);

        assertThatCode(() -> interceptor.preSend(subscribe("/sub/listings/5133/price-offers", 7L), channel)).doesNotThrowAnyException();
        assertThatCode(() -> interceptor.preSend(subscribe("/sub/price-offers/2061", 9L), channel)).doesNotThrowAnyException();
        assertThatThrownBy(() -> interceptor.preSend(subscribe("/sub/listings/5133/price-offers", 9L), channel))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> interceptor.preSend(subscribe("/sub/price-offers/2061", 7L), channel))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> interceptor.preSend(subscribe("/sub/price-offers", 9L), channel))
                .isInstanceOf(AccessDeniedException.class);
    }
}
