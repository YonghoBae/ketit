package com.getit.agent;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 자동구매 영역의 도메인 오류. 정본은 docs/api/trade-api.md §3이다.
 *
 * <p>공통 {@code ErrorCode} enum에 넣지 않는다 — 세 영역이 각자의 코드를 거기 밀어넣으면
 * 그 파일이 상시 머지 충돌 지점이 된다.
 */
public final class AgentErrors {

    private AgentErrors() {
    }

    /** 어느 사용자에게도 없는 에이전트. 타인 소유는 404가 아니라 403이다(escrow §1.2 (c)). */
    public static ApiException agentNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "AGENT_NOT_FOUND", "자동구매를 찾을 수 없습니다.");
    }

    /**
     * {@code ACTIVE}가 아닌 에이전트를 수정·연장·취소하려 했다.
     *
     * <p>{@code PAYMENT_PENDING}과 모든 종결 상태가 여기 해당하며 <b>어떤 상태도 바꾸지 않는다</b>
     * ({@code AP-REG-005}).
     */
    public static ApiException agentNotMutable() {
        return ApiException.of(HttpStatus.CONFLICT, "AGENT_NOT_MUTABLE",
                "지금은 이 자동구매를 변경할 수 없습니다.");
    }

    /** 재생성 허용 목록에 없는 상태. {@code ACTIVE}·{@code PAYMENT_PENDING}·{@code DONE}이 여기다. */
    public static ApiException agentNotRecreatable() {
        return ApiException.of(HttpStatus.CONFLICT, "AGENT_NOT_RECREATABLE",
                "이 자동구매는 다시 등록할 수 없습니다.");
    }

    /**
     * 원본 하나당 재생성은 한 번뿐이다({@code AP-REG-007}).
     *
     * <p>유니크 인덱스({@code ux_agent_source})가 동시 요청에 대한 최종 방어선이므로,
     * 그걸 우회한 {@code DataIntegrityViolationException}도 같은 오류로 변환한다 — 경합이든
     * 순차 재시도든 클라이언트가 보는 결과는 같아야 한다.
     */
    public static ApiException agentAlreadyRecreated() {
        return ApiException.of(HttpStatus.CONFLICT, "AGENT_ALREADY_RECREATED",
                "이미 다시 등록한 자동구매입니다. 같은 조건을 한 건 더 걸려면 새로 등록해 주세요.");
    }

    /**
     * 같은 공연에 이미 진행 중({@code ACTIVE}·{@code PAYMENT_PENDING})인 에이전트가 있다
     * ({@code AP-REG-010}).
     *
     * <p>값이 틀린 게 아니라 지금 상태와 부딪친 것이라 422가 아니라 409다. 기존 것을 고치거나
     * 취소하면 다시 등록할 수 있다.
     */
    public static ApiException agentAlreadyActiveForPerformance() {
        return ApiException.of(HttpStatus.CONFLICT, "AGENT_ALREADY_ACTIVE_FOR_PERFORMANCE",
                "이 공연엔 이미 자동구매가 걸려 있어요. 목록에서 조건을 바꾸거나 취소한 뒤 다시 등록해 주세요.");
    }

    /**
     * 진행 중({@code ACTIVE}·{@code PAYMENT_PENDING})인 에이전트는 목록에서 숨길 수 없다({@code AP-REG-011}).
     *
     * <p>값이 아니라 지금 상태와 부딪친 것이라 409다. 멈추려면 먼저 취소한다.
     */
    public static ApiException agentNotHideable() {
        return ApiException.of(HttpStatus.CONFLICT, "AGENT_NOT_HIDEABLE",
                "진행 중인 자동구매는 지울 수 없어요. 먼저 취소해 주세요.");
    }

    public static ApiException paymentMethodNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "PAYMENT_METHOD_NOT_FOUND",
                "결제수단을 찾을 수 없습니다.");
    }

    /**
     * 결제수단이 선택 가능 조건을 만족하지 않는다.
     *
     * <p>선택 가능한 것은 {@code status = ACTIVE AND billing_key IS NOT NULL AND
     * revocation_requested_at IS NULL}뿐이다(ERD §3.5). 마지막 조건은 지연 해지 중인 카드를
     * 새 에이전트가 고르지 못하게 막는다.
     *
     * <p>에이전트 전용이 아니다 — 수동구매·제안가 결제가 등록 카드를 지목할 때도 같은 판정을
     * 쓰므로 문구가 자동결제만 가리키면 안 된다.
     *
     * <p>값 검증이 아니라 상태 검증이므로 422가 아니라 409다.
     */
    public static ApiException paymentMethodInvalid() {
        return ApiException.of(HttpStatus.CONFLICT, "PAYMENT_METHOD_INVALID",
                "사용할 수 없는 결제수단입니다. 카드를 다시 확인해 주세요.");
    }
}
