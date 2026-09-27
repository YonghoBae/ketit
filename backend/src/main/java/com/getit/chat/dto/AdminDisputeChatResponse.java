package com.getit.chat.dto;

import java.time.OffsetDateTime;
import java.util.List;

public record AdminDisputeChatResponse(
        long disputeId,
        long roomId,
        long orderId,
        Participant buyer,
        Participant seller,
        List<Message> items,
        String nextCursor,
        boolean hasNext) {

    public record Participant(long userId, String nickname) { }

    public record Message(
            long messageId,
            long senderId,
            String senderRole,
            String senderNickname,
            String type,
            String text,
            List<Image> images,
            OffsetDateTime createdAt) { }

    public record Image(long imageId, String imageUrl, String originalName, String mimeType, int size) { }
}
