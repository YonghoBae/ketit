package com.getit.dispute.dto;

import com.getit.dispute.DisputeReason;

/**
 * 분쟁 접수의 {@code payload} 파트. 정본은 docs/api/trade-api.md §4다.
 *
 * <p>파일은 같은 요청의 {@code evidence} 파트로 온다. 업로드 전용 엔드포인트도 임시 첨부
 * 리소스도 만들지 않는 이유는 order-api.md §5에 있다 — 분쟁·증빙·주문 전이가 한 트랜잭션이라
 * 업로드를 분리하면 어느 분쟁에도 매달리지 않은 파일이 디스크에 남는다.
 *
 * @param description 1–1000자 필수
 */
public record OpenDisputePayload(Integer version, DisputeReason reason, String description) {
}
