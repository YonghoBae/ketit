package com.getit.chat;

import com.getit.common.security.JwtTokenService;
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
    private static final Pattern ROOM = Pattern.compile("/sub/chat-rooms/([1-9][0-9]*)");
    private final JwtTokenService tokens;
    private final ObjectProvider<ChatService> chats;

    ChatStompInterceptor(JwtTokenService tokens, ObjectProvider<ChatService> chats) {
        this.tokens = tokens;
        this.chats = chats;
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
            String destination = accessor.getDestination();
            var matcher = ROOM.matcher(destination == null ? "" : destination);
            if (!matcher.matches()) { throw denied(); }
            long roomId;
            try { roomId = Long.parseLong(matcher.group(1)); } catch (NumberFormatException e) { throw denied(); }
            chats.getObject().requireMember(roomId, user.userId());
        } else if (command != StompCommand.UNSUBSCRIBE && command != StompCommand.DISCONNECT
                && accessor.getMessageType() != org.springframework.messaging.simp.SimpMessageType.HEARTBEAT) {
            // SEND는 /app뿐 아니라 브로커 /sub로 직접 발행하는 것도 금지한다.
            throw denied();
        }
        return message;
    }

    private AccessDeniedException denied() { return new AccessDeniedException("채팅 연결 또는 구독 권한이 없습니다."); }
}
