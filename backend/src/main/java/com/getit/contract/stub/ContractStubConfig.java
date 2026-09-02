package com.getit.contract.stub;

import com.getit.contract.CancellationPenaltyService;
import com.getit.contract.CardPaymentGateway;
import com.getit.contract.ChatRoomService;
import com.getit.contract.ListingStateService;
import com.getit.contract.NotificationService;
import com.getit.contract.PointService;
import com.getit.contract.PriceOfferService;
import com.getit.contract.SellerSanctionService;
import java.time.Instant;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 아직 구현되지 않은 접점을 채우는 임시 빈.
 *
 * <p><b>이 파일을 지울 필요가 없다.</b> 각 빈이 {@code @ConditionalOnMissingBean}이라,
 * 해당 인터페이스를 구현한 {@code @Service}가 생기는 순간 그쪽이 이기고 스텁은 물러난다.
 * 여덟 개가 다 구현되면 이 설정은 아무 빈도 만들지 않는다.
 *
 * <p>이게 있어야 세 영역이 서로를 기다리지 않는다. BE-2가 {@code ChatRoomService}를 주입받는
 * 코드를 먼저 써도 애플리케이션이 뜨고, 실제로 그 경로를 타는 테스트만 실패한다 —
 * "빈이 없어서 부팅 실패"와 "구현이 아직 없어서 그 경로만 실패"는 다른 문제다.
 *
 * <p>스텁을 호출하면 {@link UnsupportedOperationException}이 난다. 조용히 성공한 척하지 않는
 * 이유는, 미구현이 통합 테스트를 통과해 버리면 데모 당일에야 발견되기 때문이다.
 */
@Configuration
public class ContractStubConfig {

    @Bean
    @ConditionalOnMissingBean(ListingStateService.class)
    public ListingStateService listingStateServiceStub() {
        return new ListingStateService() {
            @Override
            public void reserveForOffer(Long listingId, Long buyerId, Instant reservedUntil, int expectedVersion) {
                throw notImplemented("ListingStateService.reserveForOffer", "BE-2");
            }

            @Override
            public void releaseReservation(Long listingId) {
                throw notImplemented("ListingStateService.releaseReservation", "BE-2");
            }
        };
    }

    @Bean
    @ConditionalOnMissingBean(ChatRoomService.class)
    public ChatRoomService chatRoomServiceStub() {
        return (orderId, listingId, buyerId) -> {
            throw notImplemented("ChatRoomService.openForOrder", "BE-3");
        };
    }

    @Bean
    @ConditionalOnMissingBean(PriceOfferService.class)
    public PriceOfferService priceOfferServiceStub() {
        return new PriceOfferService() {
            @Override
            public PayableOffer requirePayable(Long priceOfferId, Long buyerId) {
                throw notImplemented("PriceOfferService.requirePayable", "BE-3");
            }

            @Override
            public void markPaid(Long priceOfferId) {
                throw notImplemented("PriceOfferService.markPaid", "BE-3");
            }
        };
    }

    @Bean
    @ConditionalOnMissingBean(CardPaymentGateway.class)
    public CardPaymentGateway cardPaymentGatewayStub() {
        return new CardPaymentGateway() {
            @Override
            public CardApproval approve(
                    String providerIdempotencyKey, String providerOrderId, String billingKey, int amount) {
                throw notImplemented("CardPaymentGateway.approve", "BE-1");
            }

            @Override
            public CardCancellation cancel(String providerIdempotencyKey, String providerPaymentKey) {
                throw notImplemented("CardPaymentGateway.cancel", "BE-1");
            }
        };
    }

    @Bean
    @ConditionalOnMissingBean(NotificationService.class)
    public NotificationService notificationServiceStub() {
        return (userId, type, refId, title, body) -> {
            throw notImplemented("NotificationService.notify", "BE-1");
        };
    }

    @Bean
    @ConditionalOnMissingBean(SellerSanctionService.class)
    public SellerSanctionService sellerSanctionServiceStub() {
        return (sellerId, disputeId, type) -> {
            throw notImplemented("SellerSanctionService.recordViolation", "BE-1");
        };
    }

    @Bean
    @ConditionalOnMissingBean(PointService.class)
    public PointService pointServiceStub() {
        return new PointService() {
            @Override
            public void award(Long userId, int amount, Long refId) {
                throw notImplemented("PointService.award", "BE-1");
            }

            @Override
            public void redeem(Long userId, int amount, Long orderId) {
                throw notImplemented("PointService.redeem", "BE-1");
            }

            @Override
            public void reverseRedemption(Long userId, int amount, Long orderId) {
                throw notImplemented("PointService.reverseRedemption", "BE-1");
            }
        };
    }

    @Bean
    @ConditionalOnMissingBean(CancellationPenaltyService.class)
    public CancellationPenaltyService cancellationPenaltyServiceStub() {
        return (orderId, sellerId, amount) -> {
            throw notImplemented("CancellationPenaltyService.charge", "BE-1");
        };
    }

    private static UnsupportedOperationException notImplemented(String method, String owner) {
        return new UnsupportedOperationException(
                method + " 는 아직 구현되지 않았습니다. 담당은 " + owner + "입니다. "
                        + "구현체를 @Service로 만들면 이 스텁은 자동으로 물러납니다.");
    }
}
