package com.getit.agent.dto;

/**
 * {@code POST /api/automatic-purchases/hide-ended}의 응답(trade-api.md §3).
 *
 * @param hiddenCount 이번 요청으로 새로 숨긴 에이전트 수. 이미 숨긴 것과 진행 중인 것은 세지 않는다
 */
public record HiddenAgentsResponse(int hiddenCount) {
}
