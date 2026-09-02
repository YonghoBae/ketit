package com.getit.common.page;

import java.time.Instant;

/**
 * 커서가 가리키는 지점. 목록 정렬은 항상 {@code (created_at, id)}이며
 * 동일 {@code created_at}은 {@code id}로 결정한다(trade-api.md §1.3).
 *
 * @param createdAt 마지막 항목의 생성 시각
 * @param id        마지막 항목의 PK
 */
public record Cursor(Instant createdAt, long id) {
}
