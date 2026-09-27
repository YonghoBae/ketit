package com.getit.chat;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    boolean existsByIdAndRoomId(long id, long roomId);
    long countByRoomIdAndIdGreaterThan(long roomId, long id);
    /** 읽음 마커 다음의 첫 메시지. 그 방 채팅 알림을 어디까지 읽음으로 할지 자르는 기준이다. */
    Optional<ChatMessage> findFirstByRoomIdAndIdGreaterThanOrderByIdAsc(long roomId, long id);
}
