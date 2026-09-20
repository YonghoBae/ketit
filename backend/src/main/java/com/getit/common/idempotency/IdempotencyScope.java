package com.getit.common.idempotency;

/**
 * 멱등 범위. 정본은 docs/api/trade-api.md §1.5이고 저장 형태는 ERD §3.19다.
 *
 * <p>유니크 제약 {@code ux_idempotency_scope}가 이 다섯 값에 걸린다 —
 * {@code (owner_user_id, method, route_template, resource_scope_key, `key`)}.
 * 그래서 다른 사용자의 키와 절대 충돌하지 않는다.
 *
 * @param ownerUserId      인증 사용자
 * @param method           정규화된 HTTP 메서드
 * @param routeTemplate    정규 라우트 템플릿(예: {@code /api/orders/{orderId}/cancel})
 * @param resourceScopeKey {@code <TYPE>:<id>} 또는 {@code CREATE:<route>}. 항상 non-null
 * @param key              클라이언트가 보낸 {@code Idempotency-Key} 원문
 * @param operation        논리 명령명
 * @param resourceType     대상 리소스 종류
 */
public record IdempotencyScope(
        Long ownerUserId,
        String method,
        String routeTemplate,
        String resourceScopeKey,
        String key,
        String operation,
        String resourceType) {
}
