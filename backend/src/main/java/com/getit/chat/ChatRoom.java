package com.getit.chat;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.*;
import java.time.Instant;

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
    @Column(name = "buyer_hidden_at")
    private Instant buyerHiddenAt;
    @Column(name = "seller_hidden_at")
    private Instant sellerHiddenAt;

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

    /** 이미 숨긴 방을 다시 숨겨도 처음 숨긴 시각을 유지한다 — 재전송이 상태를 바꾸지 않는다. */
    void hide(boolean buyer, Instant at) {
        if (buyer) {
            if (buyerHiddenAt == null) { buyerHiddenAt = at; }
        } else if (sellerHiddenAt == null) {
            sellerHiddenAt = at;
        }
    }

    void restore(boolean buyer) {
        if (buyer) {
            buyerHiddenAt = null;
        } else {
            sellerHiddenAt = null;
        }
    }

    /** 새 메시지는 다시 확인해야 하므로 두 참가자의 목록에 방을 되돌린다. */
    void restoreForNewMessage() {
        buyerHiddenAt = null;
        sellerHiddenAt = null;
    }

    public Long getId() { return id; }
    public Long getListingId() { return listingId; }
    public Long getBuyerId() { return buyerId; }
    public Long getOrderId() { return orderId; }
}
