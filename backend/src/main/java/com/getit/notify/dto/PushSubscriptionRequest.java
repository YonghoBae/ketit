package com.getit.notify.dto;

/**
 * 브라우저의 {@code PushSubscription.toJSON()}에서 뽑은 값 셋.
 *
 * <p>필드 이름을 브라우저가 주는 그대로 쓴다 — 프론트에서 이름을 바꿔 담으면 그 매핑이 또 하나의
 * 계약이 된다.
 */
public record PushSubscriptionRequest(String endpoint, String p256dh, String auth,
        String installationId) {
}
