package com.getit.agent;

import java.util.EnumSet;
import java.util.Set;

/**
 * 자동구매 에이전트 상태. <b>이 일곱 개가 전부다.</b>
 *
 * <p>정본은 docs/requirements/automatic-purchase-requirements.md §3이며 값 집합이 동결돼 있다.
 * 새 상태가 필요해 보이면 대개 설계가 틀린 것이다 — 예컨대 "일시정지"는 존재하지 않으며
 * 잠시 멈추려면 취소하고 다시 등록한다({@code AP-REG-006}).
 */
public enum AgentStatus {

    /** 매칭 대상. 사용자가 수정·연장·취소할 수 있는 유일한 상태다. */
    ACTIVE,

    /** 체결돼 카드 승인이 진행 중이거나 대사를 기다린다. 사용자 변경 경로가 전부 막힌다. */
    PAYMENT_PENDING,

    /** 체결과 승인이 끝나 주문이 만들어졌다. */
    DONE,

    /** 승인이 명확히 거절됐다. */
    PAYMENT_FAILED,

    /** 결제수단이 해지·무효화돼 진행할 수 없다. */
    PAYMENT_METHOD_INVALID,

    /** 사용자가 취소했다. */
    CANCELLED,

    /** 만료시각이 지났다. */
    EXPIRED;

    /** 사용자가 수정·연장·취소할 수 있는 상태. {@code ACTIVE} 하나뿐이다({@code AP-REG-005}). */
    public boolean isMutable() {
        return this == ACTIVE;
    }

    /**
     * 재생성이 허용되는 종결 상태(trade-api.md §3의 recreate 선행조건).
     *
     * <p>{@code DONE}은 포함되지 않는다 — 이미 샀는데 또 사는 것은 사용자의 의도가 아니다.
     */
    private static final Set<AgentStatus> RECREATABLE =
            EnumSet.of(PAYMENT_FAILED, PAYMENT_METHOD_INVALID, CANCELLED, EXPIRED);

    public boolean isRecreatable() {
        return RECREATABLE.contains(this);
    }

    /**
     * 아직 끝나지 않은 상태 — 한 공연에 한 회원이 하나만 둘 수 있다({@code AP-REG-010}).
     *
     * <p>{@code PAYMENT_PENDING}도 센다. 결제가 거절되면 다시 매칭 대상이 되지는 않지만,
     * 결과가 나오기 전에 새 에이전트를 받으면 같은 공연에 청구가 둘 걸릴 수 있다.
     */
    public static final Set<AgentStatus> IN_PROGRESS = EnumSet.of(ACTIVE, PAYMENT_PENDING);

    /**
     * 소유자가 목록에서 숨길 수 있는 상태 — {@link #IN_PROGRESS}가 아닌 다섯 종결 상태다({@code AP-REG-011}).
     *
     * <p>진행 중인 것을 숨기면 결제가 걸린 자동구매가 화면에서 사라진다. {@code DONE}은 재생성
     * 대상이 아니지만 숨길 수는 있다 — 주문은 주문 목록에 그대로 남는다.
     */
    public static final Set<AgentStatus> HIDEABLE = EnumSet.complementOf(EnumSet.of(ACTIVE, PAYMENT_PENDING));

    public boolean isHideable() {
        return HIDEABLE.contains(this);
    }
}
