package com.getit.contract;

/**
 * 채팅방 개설. <b>구현은 BE-3(채팅), 호출은 BE-2(주문 생성)다.</b>
 *
 * <p>채팅방을 만드는 공개 엔드포인트가 없다. 방은 <b>주문 생성 트랜잭션이 만들면서
 * {@code order_id}를 함께 채운다</b>. 방이 주문 없이 먼저 존재하는 순간이 없으므로
 * {@code chat_room.order_id}에 NULL 상태가 없다(2026-09-01 개정, {@code OFFER-CHAT-001}).
 *
 * <p>2026-09-01 개정으로 결제 전 협상 채널이 사라졌다. 결제 전 협상은 가격제안만으로 하며
 * 채팅방과 {@code price_offer}는 아무 연결이 없다.
 */
public interface ChatRoomService {

    /**
     * 주문에 딸린 채팅방을 연다.
     *
     * <p><b>호출자의 주문 생성 트랜잭션 안에서 실행된다.</b> 별도 트랜잭션을 열지 않는다 —
     * 주문이 롤백되면 방도 함께 사라져야 한다.
     *
     * <p>{@code (listing_id, buyer_id)}마다 방 하나이며 {@code ux_chat_room_listing_buyer}가
     * 강제한다. 판매자는 {@code listing.seller_id}로 결정되므로 넘기지 않는다.
     *
     * @param orderId   방금 만들어진 주문
     * @param listingId 그 주문의 매물
     * @param buyerId   그 주문의 구매자
     * @return 만들어진 {@code chat_room.id}
     */
    Long openForOrder(Long orderId, Long listingId, Long buyerId);
}
