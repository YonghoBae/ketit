package com.getit.chat;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "chat_room")
public class ChatRoom extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "listing_id", nullable = false)
    private Long listingId;
    @Column(name = "buyer_id", nullable = false)
    private Long buyerId;
    @Column(name = "order_id", nullable = false)
    private Long orderId;
    @Column(name = "seller_last_read_message_id")
    private Long sellerLastReadMessageId;
    @Column(name = "buyer_last_read_message_id")
    private Long buyerLastReadMessageId;

    protected ChatRoom() { }

    static ChatRoom forOrder(Long orderId, Long listingId, Long buyerId) {
        ChatRoom room = new ChatRoom();
        room.orderId = orderId;
        room.listingId = listingId;
        room.buyerId = buyerId;
        return room;
    }

    Long lastRead(boolean buyer) {
        return buyer ? buyerLastReadMessageId : sellerLastReadMessageId;
    }

    void advanceRead(boolean buyer, long messageId) {
        Long previous = lastRead(buyer);
        if (previous != null && previous >= messageId) {
            return;
        }
        if (buyer) {
            buyerLastReadMessageId = messageId;
        } else {
            sellerLastReadMessageId = messageId;
        }
    }

    public Long getId() { return id; }
    public Long getListingId() { return listingId; }
    public Long getBuyerId() { return buyerId; }
    public Long getOrderId() { return orderId; }
}
