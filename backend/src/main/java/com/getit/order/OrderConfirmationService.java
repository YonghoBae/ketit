package com.getit.order;

import com.getit.contract.NotificationService;
import com.getit.settlement.Settlement;
import com.getit.settlement.SettlementRepository;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 구매확정의 <b>공통 트랜잭션 모양</b>. 정본은 {@code AP-ORDER-002}다.
 *
 * <p>구매자가 직접 확정하는 경로({@code ESCROW-STATE-002})와 자동확정 스케줄러
 * ({@code ESCROW-STATE-003})가 이걸 함께 쓴다. <b>주문 측 효과가 완전히 같아야 하기</b>
 * 때문이다 — 두 곳에 따로 쓰면 한쪽만 고쳐질 때 "사람이 누른 확정"과 "자동으로 된 확정"이
 * 다른 결과를 내고, 그 차이는 정산 금액에서 드러난다.
 *
 * <p>두 경로가 다른 것은 앞단뿐이다. 사람 쪽은 소유·{@code version}·분쟁을 확인하고, 스케줄러
 * 쪽은 시한이 지났는지만 본다.
 *
 * <p><b>이체는 여기서 나가지 않는다.</b> {@code settlement}를 {@code REQUESTED}로 만들 뿐이고,
 * 실제 이체는 공연 시작 +24시간 뒤에 정산 실행 서비스가 집어 간다({@code ESCROW-STATE-009}).
 */
@Service
public class OrderConfirmationService {

    private final OrderRepository orderRepository;
    private final SettlementRepository settlementRepository;
    private final OrderContextReader contextReader;
    private final NotificationService notificationService;

    public OrderConfirmationService(
            OrderRepository orderRepository,
            SettlementRepository settlementRepository,
            OrderContextReader contextReader,
            NotificationService notificationService) {

        this.orderRepository = orderRepository;
        this.settlementRepository = settlementRepository;
        this.contextReader = contextReader;
        this.notificationService = notificationService;
    }

    /**
     * {@code order CONFIRMED}와 {@code settlement REQUESTED}를 한 트랜잭션에 적는다.
     *
     * <p>나뉘면 "확정됐는데 정산 대상이 아닌 주문"이 실재하게 된다.
     *
     * @param sellerId 매물의 판매자. 호출자가 이미 읽어 온 값을 넘겨 조회를 한 번 아낀다
     * @return 만들어진(또는 이미 있던) 정산
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public Settlement confirmAndRequestSettlement(Order order, Long sellerId) {
        Long linkedAccountId = contextReader.findVerifiedAccountId(sellerId)
                .orElseThrow(OrderErrors::sellerAccountMissing);

        order.confirm();
        Settlement settlement = settlementRepository.findByOrderId(order.getId())
                .orElseGet(() -> settlementRepository.save(Settlement.requested(
                        order.getId(),
                        sellerId,
                        linkedAccountId,
                        order.getTotalAmount(),
                        UUID.randomUUID().toString(),
                        newInstitutionTxId())));
        orderRepository.flush();

        notificationService.notify(sellerId, "ORDER_CONFIRMED", order.getId(),
                "구매가 확정되었습니다",
                "정산이 접수되었습니다. 공연 시작 24시간 이후에 순차적으로 입금됩니다.",
                "/trade/" + order.getId());
        notificationService.notify(order.getBuyerId(), "ORDER_CONFIRMED", order.getId(),
                "구매확정이 완료되었습니다",
                "거래가 마무리되었습니다. 이용해 주셔서 감사합니다.",
                "/trade/" + order.getId());
        return settlement;
    }

    /**
     * SSAFY 기관거래고유번호. 요청마다 새로 채번하는 20자리다(시퀀스 §0.2).
     *
     * <p>토스 멱등키와 정반대 성질이다 — 저쪽은 재시도마다 같은 값을 재사용하고 이쪽은 매번
     * 새 값을 쓴다. 섞으면 한쪽은 이중 결제, 다른 쪽은 중복 거절이 난다.
     */
    private static String newInstitutionTxId() {
        StringBuilder sb = new StringBuilder(20);
        for (int i = 0; i < 20; i++) {
            sb.append(ThreadLocalRandom.current().nextInt(10));
        }
        return sb.toString();
    }
}
