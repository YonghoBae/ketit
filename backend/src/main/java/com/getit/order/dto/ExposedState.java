package com.getit.order.dto;

/**
 * 내부 상태를 사용자에게 보여줄 어휘로 바꾼다. 정본은 docs/api/trade-api.md §1.13이다.
 *
 * <p>{@code payment}·{@code settlement}·{@code refund}·{@code cancellation_penalty}가 같은
 * 다섯 값을 쓴다 — {@code REQUESTED} · {@code AWAITING_RESULT} · {@code SUCCEEDED} ·
 * {@code FAILED} · {@code UNDER_REVIEW}.
 *
 * <p><b>{@code UNKNOWN}을 그대로 내보내지 않는 것</b>이 이 클래스의 이유다. 내부적으로는
 * "실패가 아니라 미확정"이라는 중요한 구분이지만, 사용자에게 "알 수 없음"은 실패로 읽힌다.
 * {@code AWAITING_RESULT}는 같은 사실을 말하면서 기다리면 된다는 것도 알려 준다.
 */
public final class ExposedState {

    private ExposedState() {
    }

    /** {@code settlement}·{@code refund}·{@code cancellation_penalty}의 노출 상태. */
    public static String of(String internalStatus) {
        return switch (internalStatus) {
            case "UNKNOWN" -> "AWAITING_RESULT";
            case "REVIEW_REQUIRED" -> "UNDER_REVIEW";
            default -> internalStatus;
        };
    }

    /**
     * {@code payment}만 매핑이 다르다(§1.13의 결제 상태 표).
     *
     * <p>{@code SUCCEEDED}가 {@code PAID}가 되고 {@code REQUESTED}까지 {@code AWAITING_RESULT}로
     * 합쳐진다. 사용자에게 "요청됨"과 "결과 미확정"은 같은 상황이고, 둘 다 기다리는 것 말고
     * 할 일이 없다.
     *
     * <p>{@code CANCELLED}는 "취소됨"이 아니라 {@code OFFSET_BY_REFUND}다 — 결제가 환불로
     * 상쇄됐다는 뜻이지 사용자가 취소한 것이 아니다.
     */
    public static String ofPayment(String internalStatus) {
        return switch (internalStatus) {
            case "REQUESTED", "UNKNOWN" -> "AWAITING_RESULT";
            case "SUCCEEDED" -> "PAID";
            case "REVIEW_REQUIRED" -> "UNDER_REVIEW";
            case "CANCELLED" -> "OFFSET_BY_REFUND";
            default -> internalStatus;
        };
    }
}
