package com.getit.chat;

import com.getit.common.security.JwtTokenService;
import com.getit.offer.OfferSubscriptionGuard;
import java.security.Principal;
import java.util.regex.Pattern;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.*;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

@Component
class ChatStompInterceptor implements ChannelInterceptor {
    /** 채팅방 구독 목적지. 접속 표가 같은 문법을 다시 쓰지 않도록 여기 하나만 둔다. */
    static final Pattern ROOM = Pattern.compile("/sub/chat-rooms/([1-9][0-9]*)");
    /** 가격제안 채널(offer-chat-api.md §5.1). 방이 없는 결제 전 협상은 매물·제안 단위로 구독한다. */
    private static final Pattern LISTING_OFFERS = Pattern.compile("/sub/listings/([1-9][0-9]*)/price-offers");
    private static final Pattern OFFER = Pattern.compile("/sub/price-offers/([1-9][0-9]*)");
    private final JwtTokenService tokens;
    private final ObjectProvider<ChatService> chats;
    private final ObjectProvider<OfferSubscriptionGuard> offers;

    ChatStompInterceptor(JwtTokenService tokens, ObjectProvider<ChatService> chats, ObjectProvider<OfferSubscriptionGuard> offers) {
        this.tokens = tokens;
        this.chats = chats;
        this.offers = offers;
    }

    record SocketUser(long userId) implements Principal {
        @Override public String getName() { return Long.toString(userId); }
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) { throw denied(); }
        StompCommand command = accessor.getCommand();
        if (command == StompCommand.CONNECT) {
            String header = accessor.getFirstNativeHeader("Authorization");
            if (header == null || !header.startsWith("Bearer ")) { throw denied(); }
            var principal = tokens.parseAccessToken(header.substring(7));
            if (principal == null) { throw denied(); }
            accessor.setUser(new SocketUser(principal.userId()));
            return message;
        }
        if (!(accessor.getUser() instanceof SocketUser user)) { throw denied(); }
        if (command == StompCommand.SUBSCRIBE) {
            String destination = accessor.getDestination() == null ? "" : accessor.getDestination();
            var room = ROOM.matcher(destination);
            var listingOffers = LISTING_OFFERS.matcher(destination);
            var offer = OFFER.matcher(destination);
            if (room.matches()) {
                chats.getObject().requireMember(id(room.group(1)), user.userId());
            } else if (listingOffers.matches()) {
                if (!offers.getObject().isListingSeller(id(listingOffers.group(1)), user.userId())) { throw denied(); }
            } else if (offer.matches()) {
                if (!offers.getObject().isOfferBuyer(id(offer.group(1)), user.userId())) { throw denied(); }
            } else {
                throw denied();
            }
        } else if (command != StompCommand.UNSUBSCRIBE && command != StompCommand.DISCONNECT
                && accessor.getMessageType() != org.springframework.messaging.simp.SimpMessageType.HEARTBEAT) {
            // SEND는 /app뿐 아니라 브로커 /sub로 직접 발행하는 것도 금지한다.
            throw denied();
        }
        return message;
    }

    private long id(String digits) {
        try { return Long.parseLong(digits); } catch (NumberFormatException e) { throw denied(); }
    }

    private AccessDeniedException denied() { return new AccessDeniedException("채팅 연결 또는 구독 권한이 없습니다."); }
}
