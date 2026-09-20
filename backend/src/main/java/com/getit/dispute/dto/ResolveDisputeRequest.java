package com.getit.dispute.dto;

import com.getit.dispute.DisputeResolution;

/**
 * 관리자 판정 요청. 정본은 docs/api/trade-api.md §5다.
 *
 * <p><b>{@code version}을 둘 요구한다.</b> 분쟁과 주문 두 행이 함께 전이하므로, 관리자가 보던
 * 화면 이후에 둘 중 하나라도 바뀌었으면 판정을 받지 않는다.
 *
 * @param note 판정 메모. {@code dispute}에 컬럼이 없어 <b>저장하지 않으며</b> 어떤 응답에도
 *             넣지 않는다. 받기만 하는 것은 관리자 콘솔의 입력 흐름을 위한 것이다
 */
public record ResolveDisputeRequest(
        Integer version, Integer orderVersion, DisputeResolution resolution, String note) {
}
