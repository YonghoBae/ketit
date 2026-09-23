package com.getit.dispute.dto;

import com.getit.dispute.DisputeResolution;

/**
 * 관리자 판정 요청. 정본은 docs/api/trade-api.md §5다.
 *
 * <p><b>{@code version}을 둘 요구한다.</b> 분쟁과 주문 두 행이 함께 전이하므로, 관리자가 보던
 * 화면 이후에 둘 중 하나라도 바뀌었으면 판정을 받지 않는다.
 *
 * @param note 관리자에게만 다시 노출되는 선택 판정 메모. 공백 제외 최대 500자다.
 */
public record ResolveDisputeRequest(
        Integer version, Integer orderVersion, DisputeResolution resolution, String note) {
}
