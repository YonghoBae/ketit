package com.getit.chat;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "chat_message_image")
public class ChatMessageImage extends BaseCreatedAtEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "message_id", nullable = false)
    private Long messageId;
    @Column(name = "file_path", nullable = false, length = 512)
    private String filePath;
    @Column(name = "original_name", nullable = false, length = 255)
    private String originalName;
    @Column(name = "mime_type", nullable = false, length = 100)
    private String mimeType;
    @Column(nullable = false)
    private int size;

    protected ChatMessageImage() { }

    static ChatMessageImage create(long messageId, String path, ChatImageStorage.ValidatedImage file) {
        ChatMessageImage image = new ChatMessageImage();
        image.messageId = messageId;
        image.filePath = path;
        image.originalName = file.originalName();
        image.mimeType = file.mimeType();
        image.size = file.bytes().length;
        return image;
    }

    public Long getId() { return id; }
    public Long getMessageId() { return messageId; }
    public String getFilePath() { return filePath; }
    public String getOriginalName() { return originalName; }
    public String getMimeType() { return mimeType; }
    public int getSize() { return size; }
}
