package com.getit.chat;

import com.getit.contract.ChatRoomService;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** OFFER-CHAT-001: 주문 없이 방을 만들지 않고 결제 확정 트랜잭션에 반드시 참여한다. */
@Service
public class OrderChatRoomService implements ChatRoomService {
    private final ChatRoomRepository rooms;
    private final ChatQueryRepository queries;
    private final EntityManager entityManager;

    public OrderChatRoomService(ChatRoomRepository rooms, ChatQueryRepository queries, EntityManager entityManager) {
        this.rooms = rooms;
        this.queries = queries;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Long openForOrder(Long orderId, Long listingId, Long buyerId) {
        entityManager.flush();
        queries.lockOrderListing(orderId, listingId, buyerId);
        return rooms.findByListingIdAndBuyerId(listingId, buyerId).map(existing -> {
            if (!existing.getOrderId().equals(orderId)) {
                throw new IllegalStateException("동일 매물·구매자의 채팅방은 기존 주문에 속합니다.");
            }
            return existing.getId();
        }).orElseGet(() -> rooms.saveAndFlush(ChatRoom.forOrder(orderId, listingId, buyerId)).getId());
    }
}
