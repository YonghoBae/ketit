package com.getit.chat;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "chat_message")
public class ChatMessage extends BaseCreatedAtEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "room_id", nullable = false)
    private Long roomId;
    @Column(name = "sender_id", nullable = false)
    private Long senderId;
    @Column(nullable = false, length = 20)
    private String type;
    @Column(length = 2000)
    private String text;

    protected ChatMessage() { }

    static ChatMessage create(long roomId, long senderId, String type, String text) {
        ChatMessage message = new ChatMessage();
        message.roomId = roomId;
        message.senderId = senderId;
        message.type = type;
        message.text = text;
        return message;
    }

    public Long getId() { return id; }
    public Long getRoomId() { return roomId; }
    public Long getSenderId() { return senderId; }
    public String getType() { return type; }
    public String getText() { return text; }
}
