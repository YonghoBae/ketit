package com.getit.chat;

import com.getit.chat.dto.ChatResponses;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
class ChatEventPublisher {
    private static final Logger log = LoggerFactory.getLogger(ChatEventPublisher.class);
    private final SimpMessagingTemplate messaging;
    ChatEventPublisher(SimpMessagingTemplate messaging) { this.messaging = messaging; }

    void afterCommit(ChatResponses.Message message) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    messaging.convertAndSend("/sub/chat-rooms/" + message.roomId(), ChatResponses.Event.created(message));
                } catch (RuntimeException e) {
                    // 메시지 본문·인증정보는 로그에 남기지 않는다. REST afterMessageId로 복구한다.
                    log.warn("채팅 알림 발행 실패: roomId={}, messageId={}", message.roomId(), message.messageId());
                }
            }
        });
    }
}
