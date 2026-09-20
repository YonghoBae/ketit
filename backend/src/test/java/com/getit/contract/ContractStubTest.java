package com.getit.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.TestcontainersConfiguration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/**
 * 접점 스텁이 제 역할을 하는지 본다.
 *
 * <p>확인하려는 것은 두 가지다. <b>미구현 상태에서도 애플리케이션이 뜨는가</b>(그래야 세 영역이
 * 서로를 기다리지 않는다), 그리고 <b>실제로 부르면 확실히 터지는가</b>(조용히 성공한 척하면
 * 미구현이 통합 테스트를 통과해 데모 당일에 발견된다).
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class ContractStubTest {

    @Autowired
    private ListingStateService listingStateService;

    @Autowired
    private ChatRoomService chatRoomService;

    @Autowired
    private PriceOfferService priceOfferService;

    @Autowired
    private CardPaymentGateway cardPaymentGateway;

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private SellerSanctionService sellerSanctionService;

    @Autowired
    private PointService pointService;

    @Autowired
    private CancellationPenaltyService cancellationPenaltyService;

    @Test
    @DisplayName("구현이 하나도 없어도 여덟 접점이 전부 주입된다")
    void allContractsResolve() {
        assertThat(listingStateService).isNotNull();
        assertThat(chatRoomService).isNotNull();
        assertThat(priceOfferService).isNotNull();
        assertThat(cardPaymentGateway).isNotNull();
        assertThat(notificationService).isNotNull();
        assertThat(sellerSanctionService).isNotNull();
        assertThat(pointService).isNotNull();
        assertThat(cancellationPenaltyService).isNotNull();
    }

    @Test
    @DisplayName("스텁을 호출하면 담당 영역을 알려주며 터진다")
    void stubsFailLoudly() {
        assertThatThrownBy(() -> chatRoomService.openForOrder(1L, 2L, 3L))
                .isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);

        assertThatThrownBy(() -> cardPaymentGateway.approve("key", "order", "billing", "customer", 10000))
                .isInstanceOf(UnsupportedOperationException.class)
                .hasMessageContaining("BE-1");

        // ListingStateService·PriceOfferService는 구현이 들어와 스텁이 물러났다. 아직 스텁인 접점으로 확인한다.
        assertThatThrownBy(() -> pointService.award(1L, 1, 1L))
                .isInstanceOf(UnsupportedOperationException.class)
                .hasMessageContaining("BE-1");
    }

    @Test
    @DisplayName("UNKNOWN은 재전송 금지를 뜻하는 별도 판정이다")
    void unknownIsDistinct() {
        // 성공/실패 둘로 끝나지 않는다는 것이 이 열거형의 존재 이유다(trade-api.md §1.7).
        assertThat(ProviderOutcome.values()).hasSize(3);
        assertThat(ProviderOutcome.valueOf("UNKNOWN")).isNotNull();
    }
}
