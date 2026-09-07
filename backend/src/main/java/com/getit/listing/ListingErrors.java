package com.getit.listing;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 매물 영역의 도메인 오류. 정본은 docs/api/listing-api.md §1.4와 각 엔드포인트의 오류 표다.
 *
 * <p>공통 {@code ErrorCode} enum에 넣지 않는다 — 세 영역이 각자의 코드를 거기 밀어넣으면
 * 그 파일이 상시 머지 충돌 지점이 된다.
 *
 * <p>422 값 검증은 여기 없다. 필드마다 코드가 다르고 한 요청에서 여러 개가 함께 나므로
 * {@link ListingValidator}가 {@code fieldErrors}에 모아 담는다.
 */
public final class ListingErrors {

    private ListingErrors() {
    }

    /**
     * 매물이 없거나 숨겨졌다.
     *
     * <p>타인 소유 매물의 변경 시도는 이것이 아니라 403이다 — 매물은 검색·상세가 공개된
     * 리소스여서 존재를 숨길 이유가 없다(listing-api.md §1.3).
     */
    public static ApiException listingNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "LISTING_NOT_FOUND", "매물을 찾을 수 없습니다.");
    }

    /**
     * {@code AVAILABLE}이 아닌 매물에 {@code description} 외의 필드를 수정하려 했다.
     *
     * <p>{@code RESERVED}·{@code PAYMENT_PENDING}·{@code SOLD}·{@code SUSPENDED_BY_POLICY}와
     * 이미 숨겨진 매물이 여기 해당한다({@code LIST-STATE-002}).
     */
    public static ApiException listingNotAvailable() {
        return ApiException.of(HttpStatus.CONFLICT, "LISTING_NOT_AVAILABLE",
                "지금은 이 매물을 변경할 수 없습니다.");
    }

    /**
     * 이미 하락이 시작된 더치 매물의 기존 파라미터를 바꾸려 했다({@code LIST-DUTCH-007}).
     *
     * <p>{@code NORMAL → DUTCH} 전환은 새 {@code listing_dutch} 행을 만드는 것이므로 이
     * 게이트와 무관하다 — 그 요청 자체가 최초 시작이다.
     */
    public static ApiException dutchAuctionStarted() {
        return ApiException.of(HttpStatus.CONFLICT, "DUTCH_AUCTION_STARTED",
                "이미 시작된 더치옥션의 조건은 바꿀 수 없습니다.");
    }

    /**
     * 판매자에게 인증 완료 계좌가 없다({@code LIST-REG-007}).
     *
     * <p>값 검증이 아니라 선행조건 검증이므로 422가 아니라 409다. 다른 어떤 검증보다 먼저
     * 확인한다 — 정산받을 곳이 없는 판매는 시작조차 하지 않는다.
     */
    public static ApiException linkedAccountNotVerified() {
        return ApiException.of(HttpStatus.CONFLICT, "LINKED_ACCOUNT_NOT_VERIFIED",
                "정산받을 계좌를 먼저 인증해 주세요.");
    }

    /**
     * 판매자에게 활성 결제수단이 없다({@code LIST-REG-007}, 2026-09-01 개정).
     *
     * <p>결제수단은 판매자가 취소했을 때 페널티를 청구할 대상이다. 자동구매용으로 이미
     * 등록한 결제수단이 있으면 그대로 쓴다.
     */
    public static ApiException paymentMethodNotRegistered() {
        return ApiException.of(HttpStatus.CONFLICT, "PAYMENT_METHOD_NOT_REGISTERED",
                "결제수단을 먼저 등록해 주세요.");
    }

    /** 해당 {@code performance} 행이 없다. 소유 개념이 없는 공개 리소스라 404다. */
    public static ApiException performanceNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "PERFORMANCE_NOT_FOUND",
                "공연 정보를 찾을 수 없습니다.");
    }
}
