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

    public static String of(String internalStatus) {
        return switch (internalStatus) {
            case "UNKNOWN" -> "AWAITING_RESULT";
            case "REVIEW_REQUIRED" -> "UNDER_REVIEW";
            case "CANCELLED" -> "OFFSET_BY_REFUND";
            default -> internalStatus;
        };
    }
}
