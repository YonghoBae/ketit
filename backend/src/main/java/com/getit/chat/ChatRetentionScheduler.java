package com.getit.chat;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 사용자에게 삭제된 채팅을 즉시 노출하지 않으면서 분쟁 대응 기간 동안 보관한다.
 * 양쪽 참여자가 삭제한 방만 30일 뒤 정리한다. 한쪽이 아직 대화 중인 방의 원본은
 * 상대방의 정상적인 채팅 기록이므로 보존한다.
 */
@Component
public class ChatRetentionScheduler {
    private final JdbcClient jdbc;

    ChatRetentionScheduler(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.chat-retention-interval:PT1H}")
    @Transactional
    public void purgeExpiredDeletedRooms() {
        String eligible = """
                buyer_hidden_at < DATE_SUB(NOW(6), INTERVAL 30 DAY)
                AND seller_hidden_at < DATE_SUB(NOW(6), INTERVAL 30 DAY)
                AND NOT EXISTS (SELECT 1 FROM admin_dispute_chat_audit a WHERE a.room_id = chat_room.id)
                """;
        jdbc.sql("""
                DELETE i FROM chat_message_image i
                JOIN chat_message m ON m.id = i.message_id
                JOIN chat_room ON chat_room.id = m.room_id
                WHERE %s
                """.formatted(eligible)).update();
        jdbc.sql("""
                DELETE m FROM chat_message m
                JOIN chat_room ON chat_room.id = m.room_id
                WHERE %s
                """.formatted(eligible)).update();
        jdbc.sql("DELETE FROM chat_room WHERE %s".formatted(eligible)).update();
    }
}
