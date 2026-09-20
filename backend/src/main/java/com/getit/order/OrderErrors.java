package com.getit.order;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 주문 영역의 도메인 오류. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>상태 충돌을 두 코드로 나눈 것이 의도다. {@code ORDER_NOT_MUTABLE}은 "이 주문은 지금
 * 바꿀 수 없다"이고 {@code ORDER_NOT_CANCELLABLE}은 "취소는 {@code PAID}에서만 된다"이다.
 * 사용자가 할 수 있는 다음 행동이 다르므로 같은 코드로 묶지 않는다.
 */
public final class OrderErrors {

    private OrderErrors() {
    }

    public static ApiException orderNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "주문을 찾을 수 없습니다.");
    }

    public static ApiException orderNotMutable() {
        return ApiException.of(HttpStatus.CONFLICT, "ORDER_NOT_MUTABLE",
                "지금은 이 주문의 상태를 바꿀 수 없습니다.");
    }

    /** 티켓을 이미 보낸 뒤에는 판매자가 취소할 수 없다({@code AP-ORDER-005}). */
    public static ApiException orderNotCancellable() {
        return ApiException.of(HttpStatus.CONFLICT, "ORDER_NOT_CANCELLABLE",
                "티켓 전송 이후에는 취소할 수 없습니다.");
    }

    /** 분쟁은 자동확정과 정산을 중단한다. 구매확정도 막힌다. */
    public static ApiException orderDisputed() {
        return ApiException.of(HttpStatus.CONFLICT, "ORDER_DISPUTED",
                "분쟁이 진행 중인 주문입니다.");
    }

    /**
     * 판매자에게 인증 계좌가 없어 정산을 만들 수 없다.
     *
     * <p>정상 경로에서는 일어나지 않는다 — 매물 등록 자체가 인증 계좌를 전제한다
     * ({@code LIST-REG-007}). 일어났다면 그 전제가 깨진 것이므로 조용히 넘기지 않는다.
     */
    public static ApiException sellerAccountMissing() {
        return ApiException.of(HttpStatus.CONFLICT, "SELLER_ACCOUNT_NOT_VERIFIED",
                "판매자의 정산 계좌 정보를 확인할 수 없습니다.");
    }
}
