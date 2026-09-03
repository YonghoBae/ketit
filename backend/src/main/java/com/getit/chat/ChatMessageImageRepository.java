package com.getit.chat;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatMessageImageRepository extends JpaRepository<ChatMessageImage, Long> {
    List<ChatMessageImage> findByMessageIdInOrderByIdAsc(Collection<Long> messageIds);
}
