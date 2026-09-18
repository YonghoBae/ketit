package com.getit.purchase;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * 수동구매·제안가 결제의 도메인 오류. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>공통 {@code ErrorCode} enum에 넣지 않는다 — 세 영역이 각자의 코드를 거기 밀어넣으면
 * 그 파일이 상시 머지 충돌 지점이 된다({@code com.getit.agent.AgentErrors}와 같은 이유).
 */
public final class PurchaseErrors {

    private PurchaseErrors() {
    }

    public static ApiException listingNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "LISTING_NOT_FOUND", "매물을 찾을 수 없습니다.");
    }

    /**
     * {@code AVAILABLE}이 아니거나 행 잠금 경쟁에서 졌다.
     *
     * <p>둘을 같은 코드로 묶는 것이 맞다 — 구매자 입장에서 "다른 사람이 먼저 샀다"와 "그 사이
     * 자동 매칭이 가져갔다"는 구분할 이유가 없고, 구분해 알려 주면 다른 사용자의 행동이 노출된다.
     */
    public static ApiException listingNotAvailable() {
        return ApiException.of(HttpStatus.CONFLICT, "LISTING_NOT_AVAILABLE",
                "이미 판매되었거나 지금은 구매할 수 없는 매물입니다.");
    }

    public static ApiException selfPurchaseForbidden() {
        return ApiException.of(HttpStatus.CONFLICT, "SELF_PURCHASE_FORBIDDEN",
                "본인이 등록한 매물은 구매할 수 없습니다.");
    }

    /**
     * {@code expectedUnitPrice}가 체결 시각의 단가와 다르다.
     *
     * <p>더치 매물은 시간의 함수라 {@code version}이 그대로여도 값이 달라진다. 그래서 이 경로의
     * 가격 보호는 낙관적 잠금이 아니라 기대값 비교다(§4의 "version을 요구하지 않는다").
     */
    public static ApiException priceChanged(int actualUnitPrice) {
        return ApiException.of(HttpStatus.CONFLICT, "PRICE_CHANGED",
                "가격이 변경되었습니다. 현재 장당 가격은 " + actualUnitPrice + "원입니다.");
    }

    public static ApiException deliveryMethodNotAllowed() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "DELIVERY_METHOD_NOT_ALLOWED",
                "이 매물이 제공하지 않는 거래방식입니다.");
    }

    /** 위젯이 확정한 금액과 서버 계산이 다르다. 금액은 <b>서버 계산이 정본</b>이다. */
    public static ApiException amountMismatch(int expected) {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "AMOUNT_MISMATCH",
                "결제 금액이 맞지 않습니다. 결제할 금액은 " + expected + "원입니다.");
    }

    /**
     * 제공자의 <b>명확한</b> 거절. §4.3 분류표의 두 번째 행에만 해당한다.
     *
     * <p>그 밖의 응답은 전부 {@code UNKNOWN}이며 이 오류가 되지 않는다. 모르는 것을 거절로
     * 적으면 매물이 즉시 풀려 다른 사람에게 팔리고, 그건 되돌릴 수 없다.
     */
    public static ApiException paymentDeclined() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "PAYMENT_DECLINED",
                "결제가 승인되지 않았습니다. 카드 상태를 확인해 주세요.");
    }

    public static ApiException pointsInsufficient(int max) {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "POINTS_INSUFFICIENT",
                "사용할 수 있는 포인트를 초과했습니다. 최대 " + max + "P까지 사용할 수 있습니다.");
    }

    public static ApiException priceOfferNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "PRICE_OFFER_NOT_FOUND",
                "가격제안을 찾을 수 없습니다.");
    }

    public static ApiException priceOfferNotPayable() {
        return ApiException.of(HttpStatus.CONFLICT, "PRICE_OFFER_NOT_PAYABLE",
                "지금은 결제할 수 없는 가격제안입니다.");
    }

    /** 10분 예약 창이 지났다. 예약 만료 스케줄러가 매물을 되돌리고 매칭을 다시 건다. */
    public static ApiException reservationExpired() {
        return ApiException.of(HttpStatus.CONFLICT, "RESERVATION_EXPIRED",
                "예약 시간이 지났습니다. 매물이 다시 판매 중으로 돌아갑니다.");
    }

    /**
     * {@code Idempotency-Key}가 토스 {@code orderId} 제약을 벗어났다.
     *
     * <p>이 값이 곧 {@code provider_order_id}이므로 6–64자, 영문·숫자·{@code -}·{@code _}여야
     * 한다(§4). 여기서 막지 않으면 승인 호출까지 갔다가 제공자가 거절하고, 그때는 이미 매물이
     * {@code PAYMENT_PENDING}으로 잡혀 있다.
     */
    public static ApiException orderIdFormatInvalid() {
        return validation("Idempotency-Key", "ORDER_ID_FORMAT_INVALID",
                "요청 식별자는 6~64자의 영문·숫자·하이픈·밑줄이어야 합니다.");
    }

    /**
     * 카드 청구액이 0보다 큰데 {@code paymentKey}와 {@code paymentMethodId}가 둘 다 왔거나
     * 둘 다 없다.
     *
     * <p><b>400이 아니라 422다.</b> 두 필드 모두 스키마에 있으므로 모양이 틀린 것이 아니라 값의
     * 조합이 성립하지 않는 것이다(escrow-order-requirements.md §1.2 — 스키마에 없는 필드가
     * 400, 값 부적합이 422).
     *
     * <p>포인트로 총액을 다 내면 카드 청구액이 0이라 둘 다 없는 것이 정상이다. 그래서 이 판정은
     * Bean Validation이 아니라 청구액을 아는 선점 트랜잭션이 한다.
     *
     * <p>결제수단이 없다(404) · 남의 것이다(403) · 쓸 수 없다(409)는 여기 없다.
     * {@code PaymentMethodReader.requireUsable}이 자동구매와 같은 코드·상태로 이미 판정한다 —
     * 같은 규칙을 두 곳에 적으면 반드시 갈라진다. 특히 <b>남의 결제수단은 404가 아니라
     * 403</b>이다. 존재를 은닉하지 않는다(같은 문서 §1.2 (c)).
     */
    public static ApiException paymentSourceInvalid() {
        return validation("paymentMethodId", "PAYMENT_SOURCE_INVALID",
                "결제수단과 결제 키 중 정확히 하나만 보내야 합니다.");
    }

    public static ApiException validation(String field, String code, String message) {
        return ApiException.validation(List.of(new FieldErrorItem(field, code, message)));
    }
}
