package com.getit.listing.dto;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * {@code POST /api/listings} 요청. 정본은 listing-api.md §3의 요청 스키마다.
 *
 * <p><b>판매자 식별자를 싣지 않는다.</b> 생성 결과는 인증 사용자 소유로 고정한다.
 *
 * <p><b>배송비 필드가 없다.</b> 어떤 이름으로 실어도 400이다 — Jackson의
 * {@code fail-on-unknown-properties}가 그것을 보장한다. 조용히 무시하면 판매자가 자기 값이
 * 반영됐다고 믿고, 판매자가 배송비를 정할 수 있으면 정가 초과분을 배송비에 숨겨
 * {@code LIST-PRICE-002}의 상한이 통째로 무의미해진다.
 *
 * <p>{@code record}로 두는 이유는 등록에는 "생략"과 "명시적 null"을 구분할 필요가 없기
 * 때문이다. 둘 다 "그 값이 없다"로 같다. 구분이 필요한 것은 수정뿐이다
 * ({@link UpdateListingRequest}).
 *
 * @param faceValue 파싱 실패 공연에서만 필수다. 파싱 성공 공연에서는 실려 있어도 무시하며
 *                  400도 422도 아니다 — 스키마에 있는 필드이기 때문이다(§2.1)
 */
public record CreateListingRequest(
        Long performanceId,
        OffsetDateTime sessionStartsAt,
        Integer quantity,
        String seatType,
        String seatGrade,
        Integer floor,
        String zone,
        String rowNo,
        List<Integer> seatNumbers,
        List<Integer> entryNo,
        Boolean sellerAttestedAdjacent,
        List<String> delivery,
        String type,
        Integer price,
        Integer faceValue,
        Boolean negotiable,
        DutchPayload dutch,
        String description) {
}
