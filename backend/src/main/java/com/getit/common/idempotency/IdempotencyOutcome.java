package com.getit.common.idempotency;

/**
 * {@link IdempotencyService#begin} 의 결과.
 *
 * <p>{@link Proceed}면 핸들러를 태우고, {@link Replay}면 저장된 원 응답을 그대로 돌려준다.
 * 재생은 version·상태 검사보다 앞선다(trade-api.md §1.5).
 */
public sealed interface IdempotencyOutcome {

    /** 새 요청. {@code recordId}로 시작 표시가 커밋됐다. */
    record Proceed(String recordId) implements IdempotencyOutcome {
    }

    /** 같은 키·같은 지문의 재요청. 저장된 응답을 재생한다. */
    record Replay(int status, String headersJson, String bodyJson) implements IdempotencyOutcome {
    }
}
