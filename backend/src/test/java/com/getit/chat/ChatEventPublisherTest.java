package com.getit.chat;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.getit.chat.dto.ChatResponses;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class ChatEventPublisherTest {
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final ChatEventPublisher publisher = new ChatEventPublisher(messaging);
    private final ChatResponses.Message message = new ChatResponses.Message(
            1, 2, 3, "TEXT", "알림", List.of(), OffsetDateTime.parse("2026-09-03T12:00:00+09:00"));

    @AfterEach
    void cleanup() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void onlyPublishesAfterCommit() {
        TransactionSynchronizationManager.initSynchronization();
        publisher.afterCommit(message);
        verifyNoInteractions(messaging);
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        verify(messaging).convertAndSend("/sub/chat-rooms/2", ChatResponses.Event.created(message));
    }

    @Test
    void rollbackNeverPublishes() {
        TransactionSynchronizationManager.initSynchronization();
        publisher.afterCommit(message);
        TransactionSynchronizationManager.getSynchronizations().forEach(
                callback -> callback.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verifyNoInteractions(messaging);
    }

    @Test
    void notificationFailureCannotFailCommittedRequest() {
        doThrow(new IllegalStateException("broker unavailable")).when(messaging)
                .convertAndSend("/sub/chat-rooms/2", ChatResponses.Event.created(message));
        TransactionSynchronizationManager.initSynchronization();
        publisher.afterCommit(message);
        assertThatCode(() -> TransactionSynchronizationManager.getSynchronizations()
                .forEach(TransactionSynchronization::afterCommit)).doesNotThrowAnyException();
    }
}
