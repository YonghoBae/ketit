package com.getit.account.dto;

import com.getit.account.SellerStatus;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 위반 기록 목록. 커서 세 필드에 현재 제재 상태 둘을 더한 형태다(account-api.md §6).
 *
 * <p>같은 기록은 공개 프로필 응답에 나가지 않는다({@code ACC-PROF-004}, {@code ACC-SANCT-005}).
 */
public record ViolationListResponse(
        List<ViolationItem> items,
        String nextCursor,
        boolean hasNext,
        SellerStatus sellerStatus,
        OffsetDateTime sellSuspendedUntil) {
}
