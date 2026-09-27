package com.getit.chat.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public final class ChatResponses {
    private ChatResponses() { }

    public record Image(long imageId, String imageUrl, String originalName, String mimeType, int size) { }
    public record Message(long messageId, long roomId, long senderId, String type, String text,
                          List<Image> images, OffsetDateTime createdAt) { }
    public record LastMessage(long messageId, String type, String preview, OffsetDateTime createdAt) { }
    public record RoomItem(long roomId, long listingId, String performanceTitle, String listingTitleSummary,
                           String counterpartNickname, String counterpartImageUrl,
                           BigDecimal counterpartReviewScore, String myRole, long orderId, long unreadCount,
                           boolean canHide, LastMessage lastMessage) { }
    public record RoomDetail(long roomId, long listingId, String listingType, String listingStatus, int unitPrice,
                             int faceValue, int quantity, long buyerId, long sellerId, String counterpartNickname,
                             String counterpartImageUrl, String myRole, long orderId, long unreadCount,
                             Long myLastReadMessageId, OffsetDateTime createdAt) { }
    public record Read(long roomId, String myRole, long lastReadMessageId, long unreadCount) { }

    // 소켓 계약에는 중첩 message.roomId가 없다(offer-chat-api.md §5.4).
    public record Event(String eventType, long roomId, EventMessage message) {
        public static Event created(Message m) {
            return new Event("MESSAGE_CREATED", m.roomId(),
                    new EventMessage(m.messageId(), m.senderId(), m.type(), m.text(), m.images(), m.createdAt()));
        }
    }
    public record EventMessage(long messageId, long senderId, String type, String text,
                               List<Image> images, OffsetDateTime createdAt) { }
}
