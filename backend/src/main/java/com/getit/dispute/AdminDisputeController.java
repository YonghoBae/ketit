package com.getit.dispute;

import com.getit.common.idempotency.Idempotent;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import com.getit.dispute.dto.AdminDisputeItem;
import com.getit.dispute.dto.ResolveDisputeRequest;
import com.getit.dispute.dto.ResolveDisputeResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자 분쟁 심사. 계약의 정본은 trade-api.md §5와 order-api.md §4다.
 *
 * <p>{@code /api/admin/**}는 {@code SecurityConfig}가 {@code ADMIN} 역할로 막는다. 여기서
 * 역할을 다시 검사하지 않는 이유는, 두 곳에서 검사하면 한쪽만 고쳐질 때 조용히 열리기
 * 때문이다.
 *
 * <p>판정은 {@code version} 둘과 {@code Idempotency-Key}를 모두 요구한다. 분쟁과 주문 두 행이
 * 함께 전이하고, {@code refund} 또는 {@code settlement}를 만들기 때문이다(§1.6).
 */
@RestController
@RequestMapping("/api/admin/disputes")
public class AdminDisputeController {

    private final DisputeService disputeService;

    public AdminDisputeController(DisputeService disputeService) {
        this.disputeService = disputeService;
    }

    /**
     * 심사 큐. 기본은 {@code OPEN}만이다.
     *
     * <p>오래 기다린 것부터 준다. {@code OPEN} 분쟁은 기한이 지나도 저절로 사라지지 않고
     * 그동안 정산·환불이 묶여 있으므로, 이건 상시 처리해야 하는 작업 큐다
     * ({@code ESCROW-DISPUTE-006}).
     */
    @GetMapping
    public List<AdminDisputeItem> queue(
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "reason", required = false) DisputeReason reason,
            CursorPageRequest page,
            HttpServletRequest request) {

        QueryParameters.requireOnly(request, "status", "reason", "cursor", "limit");
        List<DisputeStatus> statuses = status == null
                ? List.of(DisputeStatus.OPEN)
                : List.of(parseStatus(status));

        return disputeService.queue(
                statuses, reason,
                page.cursor() == null ? null : page.cursor().createdAt(),
                page.cursor() == null ? null : page.cursor().id(),
                page.limit());
    }

    @PostMapping("/{disputeId}/resolve")
    @Idempotent(operation = "RESOLVE_DISPUTE", resourceType = "DISPUTE", idPathVariable = "disputeId")
    public ResolveDisputeResponse resolve(
            @PathVariable Long disputeId, @RequestBody ResolveDisputeRequest request) {
        return disputeService.resolve(disputeId, request);
    }

    /** 목록 밖 값은 400이 아니라 422다 — 이름은 스키마에 있고 값이 부적합한 것이다(§1.12). */
    private static DisputeStatus parseStatus(String raw) {
        try {
            return DisputeStatus.valueOf(raw.trim());
        } catch (IllegalArgumentException e) {
            throw DisputeErrors.validation("status", "STATUS_INVALID", "알 수 없는 분쟁 상태입니다.");
        }
    }
}
