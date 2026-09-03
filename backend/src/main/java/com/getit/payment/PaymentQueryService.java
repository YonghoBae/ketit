package com.getit.payment;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.security.CurrentUserProvider;
import com.getit.order.Order;
import com.getit.order.OrderRepository;
import com.getit.payment.dto.PaymentDetailResponse;
import com.getit.refund.Refund;
import com.getit.refund.RefundRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 결제 단건 조회. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>조회 전용이며 부수효과가 없다. 상태 전이도, 외부 호출도, 알림도 0건이다.
 */
@Service
public class PaymentQueryService {

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final RefundRepository refundRepository;
    private final CurrentUserProvider currentUserProvider;
    private final JdbcClient jdbcClient;

    public PaymentQueryService(
            PaymentRepository paymentRepository,
            OrderRepository orderRepository,
            RefundRepository refundRepository,
            CurrentUserProvider currentUserProvider,
            JdbcClient jdbcClient) {

        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.refundRepository = refundRepository;
        this.currentUserProvider = currentUserProvider;
        this.jdbcClient = jdbcClient;
    }

    /**
     * 결제 소유 구매자와 {@code ADMIN}만 볼 수 있다.
     *
     * <p>타인의 결제는 <b>403이며 존재를 숨기지 않는다</b>(escrow-order-requirements.md §1.2 (c)).
     * 없는 결제만 404다.
     */
    @Transactional(readOnly = true)
    public PaymentDetailResponse detail(Long paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> ApiException.of(
                        HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND", "결제를 찾을 수 없습니다."));

        boolean admin = currentUserProvider.require().isAdmin();
        if (!admin && !payment.getBuyerId().equals(currentUserProvider.requireUserId())) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }

        return PaymentDetailResponse.of(
                payment,
                orderRepository.findByPaymentId(paymentId).map(Order::getId).orElse(null),
                refundRepository.findByPaymentId(paymentId).map(Refund::getId).orElse(null),
                // 관리자에게만 준다. 보상 환불의 대사 명령이 요구하는 stale-read 가드다.
                admin ? findListingVersion(payment.getListingId()) : null);
    }

    /** {@code listing}은 BE-3 소유라 읽기만 한다. */
    private Integer findListingVersion(Long listingId) {
        return jdbcClient.sql("SELECT version FROM listing WHERE id = :id")
                .param("id", listingId)
                .query(Integer.class)
                .optional()
                .orElse(null);
    }
}
