package com.getit.account;

import com.getit.account.dto.PointTransactionListResponse;
import com.getit.account.dto.ViolationListResponse;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * 본인 이력 조회 둘. 계약의 정본은 docs/api/account-api.md §6·§8이다.
 *
 * <p><b>위반 기록은 공개 읽기가 아니다.</b> {@code /api/users/*}가 공개 목록에 있지만
 * {@link com.getit.common.security.SecurityConfig}가 {@code /api/users/*&#47;violations}를
 * 그보다 먼저 보호 경로로 선언한다 — 규칙은 먼저 선언한 쪽이 이긴다.
 */
@RestController
@Tag(name = "이력", description = "판매자 위반 기록과 포인트 원장")
public class AccountHistoryController {

    private final AccountHistoryService accountHistoryService;

    public AccountHistoryController(AccountHistoryService accountHistoryService) {
        this.accountHistoryService = accountHistoryService;
    }

    @GetMapping("/api/users/{userId}/violations")
    @Operation(summary = "판매자 위반 기록",
            description = "본인과 ADMIN만 읽습니다. 근거 분쟁과 판정 관리자를 함께 돌려줍니다.")
    public ViolationListResponse violations(
            @PathVariable Long userId, CursorPageRequest page, HttpServletRequest request) {
        QueryParameters.requireOnly(request, "cursor", "limit");
        return accountHistoryService.violationsOf(userId, page);
    }

    @GetMapping("/api/users/me/points")
    @Operation(summary = "포인트 내역",
            description = "본인 원장을 최신순으로 돌려줍니다. 잔액은 본인 프로필의 pointBalance가 줍니다.")
    public PointTransactionListResponse points(
            CursorPageRequest page, HttpServletRequest request) {
        QueryParameters.requireOnly(request, "cursor", "limit");
        return accountHistoryService.pointsOfMe(page);
    }
}
