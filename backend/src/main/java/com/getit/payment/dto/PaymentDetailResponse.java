package com.getit.payment.dto;

import com.getit.common.time.Kst;
import com.getit.payment.Payment;
import com.getit.payment.PaymentStatus;
import java.time.OffsetDateTime;

/**
 * 결제 하나의 <b>사용자 안전 상태</b>. 정본은 docs/api/trade-api.md §4다.
 *
 * <h2>비노출 목록이 이 표현의 존재 이유다</h2>
 * {@code provider_idempotency_key}·{@code provider_order_id}·{@code provider_payment_key}·
 * {@code unknown_since}·{@code idempotency_key}·{@code request_fingerprint}·제공자 원문 응답을
 * <b>어떤 역할에도</b> 내보내지 않는다. 결제 행을 그대로 직렬화하면 그 전부가 새어 나간다.
 *
 * <p>실패 사유도 제공자 코드가 아니라 <b>사용자 행동 안내</b>로만 표현한다
 * ({@code AP-NOTIFY-003}) — "카드사 응답코드 51"은 사용자가 할 일을 알려 주지 않는다.
 *
 * @param listingVersion {@code ADMIN} 요청에만 포함한다. 승인 보상 환불은 소유 애그리게이트가
 *                       주문이 아니라 매물이라, 관리자가 대사 명령에 넣을 stale-read 가드를
 *                       읽을 경로가 필요하다
 */
public record PaymentDetailResponse(
        Long id,
        String state,
        int unitPrice,
        int quantity,
        int shippingFee,
        int totalAmount,
        Long listingId,
        Long agentId,
        Long orderId,
        Long refundId,
        String nextAction,
        OffsetDateTime createdAt,
        Integer listingVersion) {

    public static PaymentDetailResponse of(
            Payment payment, Long orderId, Long refundId, Integer listingVersion) {

        return new PaymentDetailResponse(
                payment.getId(),
                stateOf(payment.getStatus()),
                payment.getUnitPrice(),
                payment.getQuantity(),
                payment.getShippingFee(),
                payment.getTotalAmount(),
                payment.getListingId(),
                payment.getAgentId(),
                orderId,
                refundId,
                nextActionOf(payment.getStatus()),
                Kst.at(payment.getCreatedAt()),
                listingVersion);
    }

    /** §1.13의 사용자 노출 상태. {@code REQUESTED}와 {@code UNKNOWN}이 하나로 합쳐진다. */
    private static String stateOf(PaymentStatus status) {
        return switch (status) {
            case REQUESTED, UNKNOWN -> "AWAITING_RESULT";
            case SUCCEEDED -> "PAID";
            case FAILED -> "FAILED";
            case REVIEW_REQUIRED -> "UNDER_REVIEW";
            case CANCELLED -> "OFFSET_BY_REFUND";
        };
    }

    /** 상태마다 "지금 무엇을 하면 되는가" 한 문장. 제공자 코드는 절대 넣지 않는다. */
    private static String nextActionOf(PaymentStatus status) {
        return switch (status) {
            case REQUESTED, UNKNOWN -> "결제 결과를 확인하는 중입니다.";
            case SUCCEEDED -> "주문 상세에서 진행 상황을 확인하세요.";
            case FAILED -> "카드 승인이 거절되었습니다. 카드를 확인하고 같은 조건으로 다시 등록할 수 있습니다.";
            case REVIEW_REQUIRED -> "관리자 확인 중입니다.";
            case CANCELLED -> "환불이 완료되어 결제가 상쇄되었습니다.";
        };
    }
}
