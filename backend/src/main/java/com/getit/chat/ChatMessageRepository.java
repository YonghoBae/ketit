package com.getit.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    boolean existsByIdAndRoomId(long id, long roomId);
    long countByRoomIdAndIdGreaterThan(long roomId, long id);
}
