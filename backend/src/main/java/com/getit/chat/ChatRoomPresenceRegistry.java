package com.getit.chat;

import java.util.HashMap;
import java.util.Map;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;
import org.springframework.web.socket.messaging.SessionUnsubscribeEvent;

/**
 * 누가 지금 어느 방을 보고 있는가. 정본은 {@code OFFER-CHAT-012}와 설계 §6.1이다.
 *
 * <p><b>판정이 방 단위인 이유.</b> 회원 단위로 보면 앱을 켜 두고 다른 방을 보는 동안 새 메시지를
 * 알 수 없다. 그 방을 구독 중인 사람에게만 WebSocket이 즉시 전달하므로({@code OFFER-CHAT-009}),
 * 푸시를 건너뛸 수 있는 것도 딱 그 사람뿐이다.
 *
 * <p><b>해지 프레임에는 목적지가 없다.</b> 구독 식별자만 온다. 그래서 구독 시점에
 * {@code (세션, 구독 식별자) → 방·회원}을 적어 두고 해지 때 그것을 되짚는다. 이 맵이 표의
 * 유일한 출처이고 방별 집계는 그것을 세어 만든다 — 두 맵을 따로 갱신하면 어긋날 때 어느 쪽이
 * 참인지 정할 수 없다.
 *
 * <p>인증과 참여자 확인은 {@link ChatStompInterceptor}가 이미 끝냈다. 여기서는 기록만 한다.
 *
 * <p><b>한계: 서버 한 대 전제.</b> 두 대로 늘리면 표가 갈라져 다른 서버에 붙은 사람을 "보고 있지
 * 않다"고 판정한다. 틀리는 방향이 안전한 쪽이다 — 알림이 중복될 뿐 사라지지 않는다. 이 프로젝트는
 * 이미 분쟁 증빙과 채팅 이미지를 로컬 디스크에 두어 한 대를 전제한다. 두 대가 필요해지면 이 맵을
 * 공유 저장소(예: Redis)로 옮기고 세션 만료를 함께 둔다.
 */
@Component
class ChatRoomPresenceRegistry {

    private record Subscription(String sessionId, String subscriptionId) { }

    private record Viewer(long roomId, long userId) { }

    /** 구독 하나가 표의 한 줄이다. 한 회원이 폰과 PC로 같은 방을 보면 두 줄이 된다. */
    private final Map<Subscription, Viewer> viewers = new HashMap<>();

    /**
     * 이 회원이 지금 이 방을 보고 있는가.
     *
     * <p>메시지 전송 트랜잭션 안에서 불린다. 맵 조회뿐이라 트랜잭션을 붙잡고 있지 않는다.
     */
    synchronized boolean isViewing(long roomId, long userId) {
        return viewers.containsValue(new Viewer(roomId, userId));
    }

    @EventListener
    synchronized void onSubscribe(SessionSubscribeEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        String destination = accessor.getDestination();
        String sessionId = accessor.getSessionId();
        String subscriptionId = accessor.getSubscriptionId();
        if (destination == null || sessionId == null || subscriptionId == null) {
            return;
        }
        var room = ChatStompInterceptor.ROOM.matcher(destination);
        // 채팅방이 아닌 구독(가격제안 채널)은 표와 무관하다.
        if (!room.matches() || !(accessor.getUser() instanceof ChatStompInterceptor.SocketUser user)) {
            return;
        }
        viewers.put(new Subscription(sessionId, subscriptionId),
                new Viewer(Long.parseLong(room.group(1)), user.userId()));
    }

    @EventListener
    synchronized void onUnsubscribe(SessionUnsubscribeEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = accessor.getSessionId();
        String subscriptionId = accessor.getSubscriptionId();
        if (sessionId == null || subscriptionId == null) {
            return;
        }
        viewers.remove(new Subscription(sessionId, subscriptionId));
    }

    /**
     * 끊긴 세션의 구독을 <b>전부</b> 지운다. 해지 프레임 없이 끊기는 것이 정상 경로이고(앱 종료,
     * 화면 잠금, 지하철), 여기서 새면 그 회원은 영영 "보고 있다"로 남아 푸시가 조용히 멈춘다.
     */
    @EventListener
    synchronized void onDisconnect(SessionDisconnectEvent event) {
        viewers.keySet().removeIf(subscription -> subscription.sessionId().equals(event.getSessionId()));
    }
}
