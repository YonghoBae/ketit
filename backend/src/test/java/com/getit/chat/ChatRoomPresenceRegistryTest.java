package com.getit.chat;

import static org.assertj.core.api.Assertions.assertThat;

import java.security.Principal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;
import org.springframework.web.socket.messaging.SessionUnsubscribeEvent;

/**
 * 접속 표. 정본은 {@code OFFER-CHAT-012}와 설계 §6.1이다.
 *
 * <p>여기서 확인하는 것은 표가 <b>닫히는</b> 경로다. 여는 경로(구독)는 한 줄이라 틀릴 여지가
 * 적지만, 닫는 경로는 셋이고(해지·끊김·다기기) 하나라도 새면 그 회원은 영영 "보고 있다"로
 * 남아 푸시가 조용히 멈춘다. 오류가 나지 않고 알림만 사라지는 고장이라 테스트로만 잡힌다.
 */
class ChatRoomPresenceRegistryTest {

    private static final long ROOM = 12L;
    private static final long USER = 5801L;

    private final ChatRoomPresenceRegistry registry = new ChatRoomPresenceRegistry();

    @Test
    @DisplayName("구독하면 보고 있고, 해지하면 보고 있지 않다")
    void subscribeThenUnsubscribe() {
        assertThat(registry.isViewing(ROOM, USER)).isFalse();

        registry.onSubscribe(subscribe("session-1", "sub-1", ROOM, USER));
        assertThat(registry.isViewing(ROOM, USER)).isTrue();

        registry.onUnsubscribe(unsubscribe("session-1", "sub-1"));
        assertThat(registry.isViewing(ROOM, USER)).isFalse();
    }

    @Test
    @DisplayName("연결이 끊기면 그 세션의 구독이 전부 사라진다")
    void disconnectClearsEverySubscriptionOfThatSession() {
        registry.onSubscribe(subscribe("session-1", "sub-1", ROOM, USER));
        registry.onSubscribe(subscribe("session-1", "sub-2", 99L, USER));
        registry.onSubscribe(subscribe("session-2", "sub-1", ROOM, USER));

        registry.onDisconnect(disconnect("session-1"));

        assertThat(registry.isViewing(99L, USER)).isFalse();
        // session-2가 같은 방을 아직 보고 있다. 세션 하나가 끊겼다고 다른 기기를 지우면 안 된다.
        assertThat(registry.isViewing(ROOM, USER)).isTrue();

        registry.onDisconnect(disconnect("session-2"));
        assertThat(registry.isViewing(ROOM, USER)).isFalse();
    }

    @Test
    @DisplayName("두 기기가 같은 방을 보면 하나가 나가도 보고 있는 상태가 유지된다")
    void twoDevicesOnTheSameRoom() {
        registry.onSubscribe(subscribe("phone", "sub-1", ROOM, USER));
        registry.onSubscribe(subscribe("desktop", "sub-1", ROOM, USER));

        registry.onUnsubscribe(unsubscribe("phone", "sub-1"));
        assertThat(registry.isViewing(ROOM, USER)).isTrue();

        registry.onUnsubscribe(unsubscribe("desktop", "sub-1"));
        assertThat(registry.isViewing(ROOM, USER)).isFalse();
    }

    @Test
    @DisplayName("상대가 같은 방을 보고 있어도 내가 보는 것은 아니다")
    void presenceIsPerUser() {
        registry.onSubscribe(subscribe("session-1", "sub-1", ROOM, 9999L));

        assertThat(registry.isViewing(ROOM, 9999L)).isTrue();
        assertThat(registry.isViewing(ROOM, USER)).isFalse();
    }

    @Test
    @DisplayName("채팅방이 아닌 목적지와 회원 없는 프레임은 표에 들어가지 않는다")
    void ignoresDestinationsThatAreNotChatRooms() {
        registry.onSubscribe(subscribeTo("session-1", "sub-1", "/sub/listings/7/price-offers", USER));
        registry.onSubscribe(subscribeTo("session-1", "sub-2", "/sub/chat-rooms/" + ROOM, null));

        assertThat(registry.isViewing(7L, USER)).isFalse();
        assertThat(registry.isViewing(ROOM, USER)).isFalse();

        // 표에 넣지 않은 구독의 해지·끊김도 조용히 넘어간다. 여기서 터지면 연결이 끊긴다.
        registry.onUnsubscribe(unsubscribe("session-1", "sub-1"));
        registry.onDisconnect(disconnect("session-1"));
    }

    // ---- 프레임 만들기 ---------------------------------------------------

    private static SessionSubscribeEvent subscribe(String sessionId, String subscriptionId, long roomId, long userId) {
        return subscribeTo(sessionId, subscriptionId, "/sub/chat-rooms/" + roomId, userId);
    }

    private static SessionSubscribeEvent subscribeTo(
            String sessionId, String subscriptionId, String destination, Long userId) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setSessionId(sessionId);
        accessor.setSubscriptionId(subscriptionId);
        accessor.setDestination(destination);
        Principal user = user(userId);
        accessor.setUser(user);
        return new SessionSubscribeEvent(ChatRoomPresenceRegistryTest.class, message(accessor), user);
    }

    private static SessionUnsubscribeEvent unsubscribe(String sessionId, String subscriptionId) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.UNSUBSCRIBE);
        accessor.setSessionId(sessionId);
        accessor.setSubscriptionId(subscriptionId);
        return new SessionUnsubscribeEvent(ChatRoomPresenceRegistryTest.class, message(accessor), null);
    }

    private static SessionDisconnectEvent disconnect(String sessionId) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.DISCONNECT);
        accessor.setSessionId(sessionId);
        return new SessionDisconnectEvent(ChatRoomPresenceRegistryTest.class, message(accessor), sessionId,
                org.springframework.web.socket.CloseStatus.NORMAL);
    }

    private static Message<byte[]> message(StompHeaderAccessor accessor) {
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    private static Principal user(Long userId) {
        return userId == null ? null : new ChatStompInterceptor.SocketUser(userId);
    }
}
